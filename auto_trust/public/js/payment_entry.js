frappe.ui.form.on("Payment Entry", {
	refresh(frm) {
		at_connections_by_type(frm);
		at_header_above_tabs(frm);
		at_party_labels(frm);
		// an entry made from an invoice gets its party on the server, without the party event
		if (frm.doc.docstatus === 0 && frm.doc.party && !frm.doc.customer_no) at_set_customer_no(frm);
		auto_trust.align_label_column(frm);
		// a new entry (e.g. made from a Sales Invoice) comes with the Company's default bank account even
		// though no Mode of Payment is picked yet: leave the bank / cash account to the Mode of Payment
		if (frm.is_new() && !frm.doc.mode_of_payment) at_clear_payment_account(frm);
		at_render_invoice_summary(frm);
	},
	// party is a Dynamic Link, so No. Customer can't use fetch_from (also set on save, see payment_entry.py)
	party(frm) {
		at_set_customer_no(frm);
	},
	party_type(frm) {
		at_party_labels(frm);
	},
	// set once ERPNext has re-allocated the payment to the invoices after Paid Amount changed
	total_allocated_amount(frm) {
		at_render_invoice_summary(frm);
	},
	unallocated_amount(frm) {
		at_render_invoice_summary(frm);
	},
	mode_of_payment(frm) {
		// ERPNext sets the account when a Mode of Payment is picked, but leaves it when it is cleared
		if (!frm.doc.mode_of_payment) at_clear_payment_account(frm);
		// Cheque No / Date are only asked for a cheque: drop a cheque's number left behind (hidden) when
		// switching to another mode; the server fills the reference of a bank transfer on save
		if (frm.doc.mode_of_payment !== "Cheque" && frm.doc.docstatus === 0) {
			frm.set_value({ reference_no: null, reference_date: null });
		}
	},
});

// The company-side account the Mode of Payment decides: where a receipt goes, where a payment comes from.
function at_clear_payment_account(frm) {
	const field = { Receive: "paid_to", Pay: "paid_from" }[frm.doc.payment_type];
	if (field && frm.doc.docstatus === 0 && frm.doc[field]) frm.set_value(field, null);
}

// Invoice block: the invoices this entry pays (the Reference table itself is hidden), read only - total,
// outstanding before this payment, what this payment allocates and what remains (see get_invoice_summary in payment_entry.py).
function at_render_invoice_summary(frm) {
	const field = frm.get_field("invoice_summary_html");
	if (!field) return;
	const references = (frm.doc.references || []).filter(
		(r) => ["Sales Invoice", "Purchase Invoice"].includes(r.reference_doctype) && r.reference_name
	);
	const invoices = references.map((r) => [r.reference_doctype, r.reference_name]);
	const key = JSON.stringify([
		references.map((r) => [r.reference_name, r.allocated_amount]),
		frm.doc.unallocated_amount,
	]);
	if (frm._at_invoice_summary_key === key) return;
	frm._at_invoice_summary_key = key;
	if (!invoices.length) return field.$wrapper.empty();

	frappe.call("auto_trust.payment_entry.get_invoice_summary", { invoices }).then(({ message = [] }) => {
		if (frm._at_invoice_summary_key !== key) return;
		const date = (value) => frappe.datetime.str_to_user(value);
		const allocated = (name) =>
			references.filter((r) => r.reference_name === name).reduce((sum, r) => sum + flt(r.allocated_amount), 0);
		// outstanding before this payment: the invoice's, plus this payment once submitted (booked, ERPNext has
		// taken it off the invoice and off the reference row too)
		const before = (inv) => flt(inv.outstanding_amount) + (frm.doc.docstatus === 1 ? allocated(inv.name) : 0);
		// what is left to pay on the invoice once this payment is booked (underpaid when > 0)
		const remaining = (inv) => before(inv) - allocated(inv.name);
		const rows = message
			.map((inv) => {
				const money = (value) => format_currency(value, inv.currency);
				return `<tr>
					<td><a href="${frappe.utils.get_form_link(inv.doctype, inv.name)}">${frappe.utils.escape_html(inv.name)}</a></td>
					<td>${date(inv.posting_date)}</td>
					<td class="text-right">${money(inv.rounded_total || inv.grand_total)}</td>
					<td class="text-right">${money(before(inv))}</td>
					<td class="text-right"><b>${money(allocated(inv.name))}</b></td>
					<td class="text-right ${remaining(inv) > 0 ? "at-underpaid" : ""}">${money(remaining(inv))}</td>
				</tr>`;
			})
			.join("");
		// paid more than the invoices' outstanding: the excess stays with the customer as an advance
		const excess = flt(frm.doc.unallocated_amount);
		const excess_note =
			excess > 0
				? `<div class="at-overpaid">${__("Overpaid by {0}: kept as the customer's advance (unallocated), usable for a later invoice.", [
						format_currency(excess, message[0]?.currency),
				  ])}</div>`
				: "";
		field.$wrapper.html(`<div class="at-invoice-summary table-responsive">
			<table class="table table-bordered">
				<thead><tr>
					<th>${__("Invoice")}</th>
					<th>${__("Date")}</th>
					<th class="text-right">${__("Grand Total")}</th>
					<th class="text-right">${__("Outstanding")}</th>
					<th class="text-right">${__("This Payment")}</th>
					<th class="text-right">${__("Remaining")}</th>
				</tr></thead>
				<tbody>${rows}</tbody>
			</table>
			${excess_note}
		</div>`);
	});
}

// Odoo-like layout (field order set in the doctype's property setters): the header block - payment type,
// party, mode of payment | date, reference - sits above the Invoices / Other Info tabs and stays in view
// on both. Frappe puts every field in a tab, so its section is moved out of the first one here.
function at_header_above_tabs(frm) {
	const $layout = frm.layout?.wrapper;
	const $tabs = $layout?.find(".form-tabs-list").first();
	const $header = $layout?.find('.form-section[data-fieldname="type_of_payment"]').first();
	if (!$tabs?.length || !$header?.length || $header.next().is($tabs)) return;
	$header.addClass("at-form-head-section").insertBefore($tabs);
}

async function at_set_customer_no(frm) {
	let customer_no = null;
	if (frm.doc.party_type === "Customer" && frm.doc.party) {
		const { message } = await frappe.db.get_value("Customer", frm.doc.party, "customer_no");
		customer_no = message?.customer_no || null;
	}
	if ((frm.doc.customer_no || null) !== customer_no) frm.set_value("customer_no", customer_no);
}

// Party is a Dynamic Link (Customer, Supplier, Employee, ...), hence ERPNext's generic "Party" label: name it
// after the party type instead, like the Customer field of the Sales Order / Sales Invoice.
function at_party_labels(frm) {
	const party_type = frm.doc.party_type;
	frm.set_df_property("party", "label", party_type ? __(party_type) : __("Party"));
	auto_trust.align_label_column(frm);
}

// Connections tab: the invoices / orders paid come from the References (internal links, see
// get_dashboard_data in payment_entry.py), which Frappe counts without their type (a Purchase Invoice paid
// counted under Sales Invoice / Purchase Order / Sales Order too): each type its own rows only, in the counts
// themselves (the badges and the smart buttons on the tab bar read them).
const AT_REFERENCE_TYPES = ["Purchase Invoice", "Sales Invoice", "Purchase Order", "Sales Order"];
function at_connections_by_type(frm) {
	const dashboard = frm.dashboard;
	if (!dashboard || dashboard._at_by_type) return;
	dashboard._at_by_type = true;
	const update_badges = dashboard.update_badges.bind(dashboard);
	dashboard.update_badges = (count) => {
		for (const link of count?.internal_links_found || []) {
			if (!AT_REFERENCE_TYPES.includes(link.doctype)) continue;
			link.names = [
				...new Set(
					(frm.doc.references || []).filter((row) => row.reference_doctype === link.doctype).map((row) => row.reference_name)
				),
			];
			link.count = link.names.length;
		}
		return update_badges(count);
	};
}
