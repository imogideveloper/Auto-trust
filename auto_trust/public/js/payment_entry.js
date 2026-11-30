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
		at_watch_paid_amount(frm);
		at_toggle_receipt_column(frm);
		at_render_pay_label(frm);
		at_difference_button(frm);
	},
	// Paid Amount emptied by the user: back to following the references. ERPNext has just allocated the empty amount
	// (every row 0): once that is done, the rows' outstanding total, which ERPNext allocates in full
	paid_amount(frm) {
		at_render_pay_label(frm);
		if (flt(frm.doc.paid_amount) || frm._at_paid_manual || frm.doc.docstatus !== 0) return;
		frappe.after_ajax(() => {
			// (less what the deductions settle: all of it, the payment brings no money and stays 0)
			const total = flt(
				(frm.doc.references || []).reduce((sum, row) => sum + flt(row.outstanding_amount), 0) - at_deductions_total(frm),
				precision("paid_amount")
			);
			if (total > 0 && !flt(frm.doc.paid_amount) && !frm._at_paid_manual) frm.set_value("paid_amount", total);
		});
	},
	// party is a Dynamic Link, so No. Customer can't use fetch_from (also set on save, see payment_entry.py)
	party(frm) {
		at_set_customer_no(frm);
	},
	party_type(frm) {
		at_party_labels(frm);
		at_toggle_receipt_column(frm);
	},
	payment_type(frm) {
		at_toggle_receipt_column(frm);
		at_difference_button(frm);
	},
	// set once ERPNext has re-allocated the payment to the invoices after Paid Amount changed
	total_allocated_amount(frm) {
		at_render_invoice_summary(frm);
		at_render_pay_label(frm);
	},
	unallocated_amount(frm) {
		at_render_invoice_summary(frm);
		at_render_pay_label(frm);
	},
	// ERPNext's Get Outstanding Invoices / Orders buttons call frm.events.get_outstanding_invoices_or_orders: this
	// one (registered last, so it is frm.events') opens auto-trust's picker instead of ERPNext's Filters prompt
	get_outstanding_invoices_or_orders(frm, invoices, orders) {
		at_outstanding_dialog(frm, invoices, orders);
	},
	// ERPNext shows Received Amount when the two accounts' currencies differ, which they "do" for a moment while
	// one account is set and the other not yet (picking the party: the receivable's IDR against nothing): the
	// field flashed under Paid Amount. Shown only when both currencies are known and differ (or a transfer).
	// ERPNext's own handler is the first registered; this one (last) is frm.events'.
	hide_unhide_fields(frm) {
		frappe.ui.form.handlers["Payment Entry"].hide_unhide_fields[0](frm);
		const from = frm.doc.paid_from_account_currency;
		const to = frm.doc.paid_to_account_currency;
		frm.toggle_display(
			"received_amount",
			frm.doc.payment_type == "Internal Transfer" || (!!from && !!to && from != to)
		);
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

// Get Outstanding Invoices / Orders picker (replaces ERPNext's "Filters" prompt, user 2026-11-10: "langsung aja
// menampilkan table invoice yg outstanding"): the party's outstanding documents (ERPNext's own
// get_outstanding_reference_documents, no date / amount limit) straight away in a table, oldest first; the ones
// this payment covers ticked (oldest first, up to the Paid Amount), the rest a tick away. Add puts the ticked ones
// in Payment References as ERPNext does and lets ERPNext allocate the payment over them, oldest first; no Paid
// Amount yet: it becomes the ticked ones' total.
function at_outstanding_dialog(frm, invoices, orders) {
	frm.events.check_mandatory_to_fetch(frm);
	const esc = frappe.utils.escape_html;
	const supplier = frm.doc.party_type === "Supplier";
	const party = frm.doc.party_name || frm.doc.party || "";
	const receive = frm.doc.payment_type === "Receive";
	const company_currency = frappe.get_doc(":Company", frm.doc.company)?.default_currency;
	const party_currency = receive ? frm.doc.paid_from_account_currency : frm.doc.paid_to_account_currency;
	// the Paid Amount as the user typed it (real money): kept, spread oldest first. Otherwise it follows the
	// references (at_sync_paid_amount): the ticked total.
	const typed = flt(frm.doc.paid_amount);
	const auto_amount = typed && !frm._at_paid_manual;
	const amount = auto_amount ? 0 : typed;
	const referenced = new Set((frm.doc.references || []).map((row) => `${row.reference_doctype}|${row.reference_name}`));
	const money = (value) => format_currency(value, party_currency || company_currency);
	const noun = invoices
		? [__("invoice"), __("invoices")]
		: [supplier ? __("purchase order") : __("sales order"), supplier ? __("purchase orders") : __("sales orders")];
	const nouns = (n) => noun[n === 1 ? 0 : 1];

	const d = new frappe.ui.Dialog({
		title: invoices ? __("Outstanding Invoices") : __("Outstanding Orders"),
		fields: [{ fieldtype: "HTML", fieldname: "picker" }],
		size: "large",
		primary_action_label: __("Add"),
		primary_action: () => add(),
	});
	d.$wrapper.addClass("at-outstanding-dialog");
	const $picker = d.fields_dict.picker.$wrapper;
	$picker.html(`<p class="at-ofd-intro">${__("Loading…")}</p>`);
	d.show();

	let docs = [];
	at_fetch_outstanding(frm, invoices, orders)
		.then((found) => {
			docs = found;
			render();
		})
		.catch(() => {
			d.hide();
			frappe.msgprint(__("The outstanding documents could not be loaded. Check the party and its account."));
		});

	function render() {
		if (!docs.length) {
			$picker.html(
				`<p class="at-ofd-intro">${__("{0} has no outstanding {1}.", [`<b>${esc(party)}</b>`, nouns(0)])}</p>`
			);
			d.get_primary_btn().addClass("hide");
			return;
		}
		// ticked at first: the documents this payment covers, oldest first; with the amount the picker set, the ones
		// already in the table; with no amount yet, none
		let left = amount;
		docs.forEach((doc) => {
			if (auto_amount) doc._tick = referenced.has(`${doc.voucher_type}|${doc.voucher_no}`);
			else doc._tick = flt(doc.outstanding_amount) > 0 && left > 0;
			if (doc._tick) left -= flt(doc.outstanding_amount);
		});
		const total = docs.reduce((sum, doc) => sum + flt(doc.outstanding_amount), 0);
		const today = frappe.datetime.get_today();
		// each document's open receipt in its own column (user 2026-11-10): documents of several receipts, and of
		// none, paid together, each line its receipt's (imogi_finance customer_receipt.validate_payment)
		const has_receipts = docs.some((doc) => doc._receipt);
		const row = (doc, i) => {
				const overdue = invoices && doc.due_date && doc.due_date < today && flt(doc.outstanding_amount) > 0;
				const term = doc.payment_term ? `<div class="at-ofd-sub">${esc(doc.payment_term)}</div>` : "";
				const type = doc.voucher_type === "Journal Entry" ? `<div class="at-ofd-sub">${__("Journal Entry")}</div>` : "";
				return `<tr data-i="${i}" class="${doc._tick ? "at-ofd-on" : ""}">
					<td class="at-ofd-check"><input type="checkbox" ${doc._tick ? "checked" : ""} aria-label="${esc(doc.voucher_no)}"></td>
					<td><a href="/app/${frappe.router.slug(doc.voucher_type)}/${encodeURIComponent(doc.voucher_no)}" target="_blank">${esc(doc.voucher_no)}</a>${type}${term}<div class="at-ofd-sub at-ofd-date-sub">${frappe.datetime.str_to_user(doc.posting_date) || ""}</div></td>
					<td class="at-ofd-date">${frappe.datetime.str_to_user(doc.posting_date) || ""}</td>
					${invoices ? `<td class="at-ofd-due ${overdue ? "at-ofd-overdue" : ""}">${frappe.datetime.str_to_user(doc.due_date) || ""}</td>` : ""}
					${has_receipts ? `<td class="at-ofd-receipt">${doc._receipt ? `<a href="/app/customer-receipt/${encodeURIComponent(doc._receipt)}" target="_blank">${esc(doc._receipt)}</a>` : ""}</td>` : ""}
					<td class="at-ofd-num at-ofd-total">${money(doc.invoice_amount)}</td>
					<td class="at-ofd-num"><b>${money(doc.outstanding_amount)}</b></td>
				</tr>`;
		};
		const rows = docs.map(row).join("");
		$picker.html(`
			<p class="at-ofd-intro">${__("{0} {1} of {2}, {3} outstanding. Tick the ones this payment pays.", [
				`<b>${docs.length}</b>`,
				nouns(docs.length),
				`<b>${esc(party)}</b>`,
				`<b>${money(total)}</b>`,
			])}</p>
			<div class="at-ofd-table-wrap"><table class="at-ofd-table">
				<thead><tr>
					<th class="at-ofd-check"><input type="checkbox" class="at-ofd-all" aria-label="${__("Select all")}"></th>
					<th>${invoices ? __("Invoice") : __("Order")}</th>
					<th class="at-ofd-date">${__("Date")}</th>
					${invoices ? `<th class="at-ofd-due">${__("Due Date")}</th>` : ""}
					${has_receipts ? `<th class="at-ofd-receipt">${__("Customer Receipt")}</th>` : ""}
					<th class="at-ofd-num at-ofd-total">${__("Grand Total")}</th>
					<th class="at-ofd-num">${__("Outstanding")}</th>
				</tr></thead>
				<tbody>${rows}</tbody>
			</table></div>
			<p class="at-ofd-selected"></p>`);
		// a click anywhere on a row ticks it (not on its link)
		$picker.on("click", "tbody tr[data-i]", function (e) {
			if ($(e.target).closest("a").length) return;
			const doc = docs[this.dataset.i];
			doc._tick = e.target.type === "checkbox" ? e.target.checked : !doc._tick;
			update();
		});
		$picker.on("change", ".at-ofd-all", function () {
			docs.forEach((doc) => (doc._tick = this.checked));
			update();
		});
		update();
	}

	function update() {
		const ticked = docs.filter((doc) => doc._tick);
		$picker.find("tbody tr[data-i]").each(function () {
			const on = !!docs[this.dataset.i]._tick;
			this.classList.toggle("at-ofd-on", on);
			$(this).find("input")[0].checked = on;
		});
		const all = $picker.find(".at-ofd-all")[0];
		all.checked = ticked.length === docs.length;
		all.indeterminate = ticked.length > 0 && ticked.length < docs.length;
		const sum = ticked.reduce((s, doc) => s + flt(doc.outstanding_amount), 0);
		$picker.find(".at-ofd-selected").html(
			ticked.length
				? __("{0} {1} ticked, {2} outstanding.", [`<b>${ticked.length}</b>`, nouns(ticked.length), `<b>${money(sum)}</b>`]) +
						" " +
						(!amount
							? __("The Paid Amount becomes {0}.", [`<b>${money(sum)}</b>`])
							: amount < sum
							? `<span class="at-ofd-warn">${__(
									"This payment, {0}, goes to the oldest first: {1} of the ticked stays unpaid. Raise the Paid Amount to pay them all.",
									[`<b>${money(amount)}</b>`, `<b>${money(sum - amount)}</b>`]
							  )}</span>`
							: __("This payment, {0}, goes to the oldest first.", [`<b>${money(amount)}</b>`]))
				: __("Tick at least one.")
		);
		d.get_primary_btn()
			.prop("disabled", !ticked.length)
			.text(ticked.length ? __("Add {0} {1}", [ticked.length, nouns(ticked.length)]) : __("Add"));
	}

	function add() {
		const ticked = docs.filter((doc) => doc._tick);
		if (!ticked.length) return;
		d.hide();
		at_put_references(frm, ticked, amount);
		at_relink_receipt(frm);
	}
}

// The party's outstanding invoices (or orders), oldest first, from ERPNext's get_outstanding_reference_documents (no
// date / amount limit; silent: its "No outstanding ... which qualify the filters" message left out, the callers
// say it). A Customer Receipt chosen: only the invoices / orders it bills (a payment through it pays those only,
// imogi_finance customer_receipt.validate_payment).
async function at_fetch_outstanding(frm, invoices, orders) {
	const receive = frm.doc.payment_type === "Receive";
	const r = await frappe.call({
		method: "erpnext.accounts.doctype.payment_entry.payment_entry.get_outstanding_reference_documents",
		silent: true,
		args: {
			args: {
				posting_date: frm.doc.posting_date,
				company: frm.doc.company,
				party_type: frm.doc.party_type,
				payment_type: frm.doc.payment_type,
				party: frm.doc.party,
				party_account: receive ? frm.doc.paid_from : frm.doc.paid_to,
				get_outstanding_invoices: invoices || undefined,
				get_orders_to_be_billed: orders || undefined,
				book_advance_payments_in_separate_party_account:
					frm.doc.book_advance_payments_in_separate_party_account || undefined,
			},
		},
	});
	let docs = (r.message || []).slice().sort((a, b) => (a.posting_date || "").localeCompare(b.posting_date || ""));
	// each document's open receipt, if it is on one (the picker's Receipt column; its line goes to it)
	frm._at_open_receipts = null;
	const on = {};
	for (const r of await at_open_receipts(frm)) {
		for (const doc of r.documents) on[`${doc.reference_doctype}|${doc.reference_name}`] = r.name;
	}
	docs.forEach((doc) => (doc._receipt = on[`${doc.voucher_type}|${doc.voucher_no}`] || null));
	return docs;
}

// The customer's open receipts (imogi_finance; none where it is not installed), cached per customer
async function at_open_receipts(frm) {
	if (frm.doc.party_type !== "Customer" || !frm.doc.party) return [];
	const key = `${frm.doc.company}|${frm.doc.party}`;
	if (frm._at_open_receipts?.key === key) return frm._at_open_receipts.list;
	let list = [];
	try {
		list = (await frappe.xcall("imogi_finance.customer_receipt.open_receipts", { customer: frm.doc.party, company: frm.doc.company })) || [];
	} catch (e) {
		list = [];
	}
	frm._at_open_receipts = { key, list };
	return list;
}

// One door (user 2026-11-10: "kayak ada 2 pintu"): a payment is made by its invoices; each line's receipt follows from
// the invoice it pays (Payment Entry Reference.customer_receipt, read only), never chosen; one payment can pay
// several receipts. The header's Customer Receipt (read only): the one receipt of all lines, if one. imogi_finance
// sets them again on save.
async function at_relink_receipt(frm) {
	if (frm.doc.docstatus !== 0 || frm.doc.payment_type !== "Receive" || frm.doc.party_type !== "Customer") return;
	const on = {};
	for (const r of await at_open_receipts(frm)) {
		for (const doc of r.documents) on[`${doc.reference_doctype}|${doc.reference_name}`] = r.name;
	}
	let changed = false;
	for (const row of frm.doc.references || []) {
		const receipt = on[`${row.reference_doctype}|${row.reference_name}`] || null;
		if ((row.customer_receipt || null) !== receipt) {
			row.customer_receipt = receipt;
			changed = true;
		}
	}
	if (changed) frm.refresh_field("references");
	const receipts = at_line_receipts(frm);
	const receipt = receipts.length === 1 ? receipts[0] : "";
	if ((frm.doc.customer_receipt || "") !== receipt) frm.set_value("customer_receipt", receipt);
}

// the references' Receipt column only on a customer's receipt (Receive): empty on any other payment
function at_toggle_receipt_column(frm) {
	const grid = frm.fields_dict.references?.grid;
	if (!grid || !frappe.meta.get_docfield("Payment Entry Reference", "customer_receipt")) return;
	const show = frm.doc.payment_type === "Receive" && frm.doc.party_type === "Customer" ? 1 : 0;
	if (grid._at_receipt_column === show) return;
	grid._at_receipt_column = show;
	grid.update_docfield_property("customer_receipt", "in_list_view", show);
	grid.reset_grid?.();
	frm.refresh_field("references");
}

function at_line_receipts(frm) {
	const receipts = new Set((frm.doc.references || []).map((row) => row.customer_receipt).filter(Boolean));
	if (frm.doc.customer_receipt) receipts.add(frm.doc.customer_receipt);
	return [...receipts].sort();
}

// The documents into Payment References, as ERPNext's get_outstanding_documents callback does; ERPNext then
// allocates the payment over them, oldest first. amount: the user's own Paid Amount (kept); none, the documents'
// outstanding total becomes the Paid Amount.
function at_put_references(frm, docs, amount) {
	const receive = frm.doc.payment_type === "Receive";
	const company_currency = frappe.get_doc(":Company", frm.doc.company)?.default_currency;
	const party_currency = receive ? frm.doc.paid_from_account_currency : frm.doc.paid_to_account_currency;
	frm.clear_table("references");
	for (const doc of docs) {
		Object.assign(frm.add_child("references"), {
			reference_doctype: doc.voucher_type,
			reference_name: doc.voucher_no,
			due_date: doc.due_date,
			total_amount: doc.invoice_amount,
			outstanding_amount: doc.outstanding_amount,
			bill_no: doc.bill_no,
			payment_term: doc.payment_term,
			payment_term_outstanding: doc.payment_term_outstanding,
			allocated_amount: doc.allocated_amount,
			account: doc.account,
			exchange_rate: party_currency && party_currency !== company_currency ? doc.exchange_rate : 1,
			customer_receipt: doc._receipt || null,
		});
	}
	frm.refresh_field("references");
	const sum = docs.reduce((s, doc) => s + flt(doc.outstanding_amount), 0);
	frappe.flags.allocate_payment_amount = true;
	const allocate = () =>
		frm.events.allocate_party_amount_against_ref_docs(
			frm,
			receive ? frm.doc.paid_amount : frm.doc.received_amount,
			false
		);
	if (!amount && sum > 0) frm.set_value("paid_amount", sum).then(allocate);
	else allocate();
}

// Paid Amount follows the Payment References' Allocated total (user 2026-11-10: "selalu mengikuti nilai total yg
// ada di table Payment References kolom allocated, kecuali dirubah sendiri"): a row removed or its Allocated
// changed, the Paid Amount becomes the new total. Typed into by the user, it is theirs and stays (the difference
// shows as Unallocated); emptied, it follows again. An entry opened with a Paid Amount other than its total was
// typed. Set without ERPNext's paid_amount handler, which would re-allocate the rows oldest first over the
// user's own Allocated amounts (accounts in another currency: through it all the same).
frappe.ui.form.on("Payment Entry Reference", {
	allocated_amount(frm) {
		at_sync_paid_amount(frm);
		at_render_pay_label(frm);
	},
	references_remove(frm) {
		at_sync_paid_amount(frm);
		at_relink_receipt(frm);
		at_render_pay_label(frm);
	},
});

// Paid Amount against what the references owe (user 2026-11-10: "gw butuh label aja ... Lebih Bayar, Kurang Bayar"):
// a label under Paid Amount with the difference, kept while the entry is a draft (gone once submitted); none when
// they match or there are no references
function at_render_pay_label(frm) {
	const field = frm.fields_dict.paid_amount;
	if (!field?.$wrapper) return;
	// (put back whenever the control is redrawn: ERPNext refreshes it as it allocates, saves and reloads)
	if (!field._at_pay_label) {
		field._at_pay_label = true;
		const refresh = field.refresh.bind(field);
		field.refresh = (...args) => {
			const out = refresh(...args);
			at_render_pay_label(frm);
			return out;
		};
	}
	field.$wrapper.find(".at-pay-label").remove();
	// (a draft only: submitted, the payment is what it is)
	if (frm.doc.docstatus !== 0) return;
	if (!["Receive", "Pay"].includes(frm.doc.payment_type) || !(frm.doc.references || []).length) return;
	// against what the chosen documents still owe (ERPNext spreads a typed Paid Amount over them, so their Allocated
	// total follows it): paid more than they owe, Lebih Bayar (the rest the customer's advance); less, Kurang Bayar
	// (part stays unpaid on them); Allocated typed above the payment counts as owed too
	const paid = flt(frm.doc.paid_amount);
	const owed = Math.max(
		(frm.doc.references || []).reduce((sum, row) => sum + flt(row.outstanding_amount), 0),
		at_references_total(frm)
	);
	const diff = flt(paid + at_deductions_total(frm) - owed, precision("paid_amount"));
	if (Math.abs(diff) < 0.01) return;
	const currency = frm.doc.payment_type === "Receive" ? frm.doc.paid_from_account_currency : frm.doc.paid_to_account_currency;
	const over = diff > 0;
	$(`<div class="at-pay-label ${over ? "at-pay-over" : "at-pay-under"}">${over ? __("Lebih Bayar") : __("Kurang Bayar")} ${format_currency(Math.abs(diff), currency)}</div>`)
		.appendTo(field.$wrapper);
}

// the Deductions or Loss rows (PPh 23 withheld by the customer, bank charges...): with the payment they settle the
// invoices, so Allocated = Paid + deductions (ERPNext allocates Paid less them). A row added, changed or removed: the
// documents allocated again over both, oldest first; the Paid Amount, unless the user typed it, the rest in money
function at_deductions_total(frm) {
	return flt(
		(frm.doc.deductions || []).filter((row) => !row.is_exchange_gain_loss).reduce((sum, row) => sum + flt(row.amount), 0),
		precision("paid_amount")
	);
}

async function at_allocate_with_deductions(frm) {
	if (frm.doc.docstatus !== 0 || frm.doc.payment_type !== "Receive" || !(frm.doc.references || []).length) return;
	const owed = (frm.doc.references || []).reduce((sum, row) => sum + flt(row.outstanding_amount), 0);
	const deductions = at_deductions_total(frm);
	if (!frm._at_paid_manual) {
		const paid = flt(Math.max(0, owed - deductions), precision("paid_amount"));
		if (Math.abs(flt(frm.doc.paid_amount) - paid) >= 0.01) {
			await frm.set_value("paid_amount", paid);
			await new Promise((resolve) => frappe.after_ajax(resolve));
		}
	}
	// (ERPNext's allocate_amount_to_references takes the deductions off what it allocates: here the party is
	// credited with the money and the deductions both, oldest first, each up to what it owes)
	let left = flt(frm.doc.paid_amount) + deductions;
	for (const row of frm.doc.references || []) {
		const share = flt(Math.max(0, Math.min(flt(row.outstanding_amount), left)), precision("allocated_amount", row));
		row.allocated_amount = share;
		left -= share;
	}
	frm.refresh_field("references");
	frm.events.set_total_allocated_amount(frm);
	at_render_pay_label(frm);
}

frappe.ui.form.on("Payment Entry Deduction", {
	// a new row's cost center (required by ERPNext, meaningless on a balance sheet account like PPh 23 Dibayar di
	// Muka): the invoices', else the company's, so the user only picks the account and the amount
	async deductions_add(frm, cdt, cdn) {
		if (locals[cdt][cdn].cost_center) return;
		const basis = await at_difference_basis(frm);
		if (basis.cost_center && !locals[cdt]?.[cdn]?.cost_center) frappe.model.set_value(cdt, cdn, "cost_center", basis.cost_center);
	},
	amount(frm) {
		at_allocate_with_deductions(frm);
	},
	deductions_remove(frm) {
		at_allocate_with_deductions(frm);
	},
});

// "Selisih Pembayaran" (user 2026-11-10, as Odoo's write-off on the payment; PPh 23 is one of many): on a customer's
// draft payment, a button over Deductions: a dialog with the difference left (Kurang / Lebih Bayar) and the company's
// Payment Difference Types (PPh 23, Biaya Admin Bank, Pembulatan...): the type's account, the invoices' cost center
// and its proposed amount (the remaining difference, or a rate on the invoices' DPP), within its limits (a maximum;
// negative, an overpayment, only where it allows it), its Bukti Potong where it asks for one (in the row's
// description). Add puts one deduction row, replacing an earlier one of the same type; the payment is then
// allocated again over money and deductions (at_allocate_with_deductions). The server checks the rows again
// (payment_entry.py validate_differences), so a bad debt or any other account is not written off here.
function at_difference_basis(frm) {
	const invoices = (frm.doc.references || []).filter((row) => row.reference_doctype === "Sales Invoice").map((row) => row.reference_name);
	return frappe.xcall("auto_trust.payment_entry.pph23_basis", { company: frm.doc.company, invoices });
}

async function at_difference_types(frm) {
	if (frm._at_diff_types?.company !== frm.doc.company) {
		frm._at_diff_types = {
			company: frm.doc.company,
			list: await frappe.xcall("auto_trust.payment_entry.difference_types", { company: frm.doc.company }),
		};
	}
	return frm._at_diff_types.list;
}

function at_difference_button(frm) {
	const grid = frm.fields_dict.deductions?.grid;
	if (!grid) return;
	const show = frm.doc.docstatus === 0 && frm.doc.payment_type === "Receive" && frm.doc.party_type === "Customer";
	if (!grid._at_diff_btn) {
		grid._at_diff_btn = grid.add_custom_button(__("Selisih Pembayaran"), () => at_difference_dialog(frm), "top");
		grid._at_diff_btn.addClass("btn-secondary at-diff-btn");
		// (a row's account: only the types' accounts, as the server allows)
		frm.set_query("account", "deductions", () => ({
			filters: { name: ["in", (frm._at_diff_types?.list || []).map((t) => t.account)] },
		}));
		at_difference_types(frm);
	}
	grid._at_diff_btn.toggle(show);
}

async function at_difference_dialog(frm) {
	if (!(frm.doc.references || []).length) {
		frappe.msgprint(__("Pilih dulu invoice yang dibayar (Get Outstanding Invoices)."));
		return;
	}
	const [types, basis] = await Promise.all([at_difference_types(frm), at_difference_basis(frm)]);
	if (!types.length) {
		frappe.msgprint(__("Belum ada Payment Difference Type untuk {0}.", [frm.doc.company]));
		return;
	}
	const currency = frm.doc.paid_from_account_currency;
	const money = (v) => format_currency(v, currency);
	const owed = (frm.doc.references || []).reduce((sum, row) => sum + flt(row.outstanding_amount), 0);
	// what is left once the money and the other types' rows are counted (the chosen type's own row is replaced)
	const left_for = (type) =>
		flt(
			owed -
				flt(frm.doc.paid_amount) -
				(frm.doc.deductions || [])
					.filter((row) => !row.is_exchange_gain_loss && row.account !== type?.account)
					.reduce((sum, row) => sum + flt(row.amount), 0),
			precision("paid_amount")
		);
	const status = (left) =>
		Math.abs(left) < 0.01
			? __("Pembayaran sudah pas.")
			: left > 0
			? `<span class="at-diff-under">${__("Kurang Bayar {0}", [money(left)])}</span>`
			: `<span class="at-diff-over">${__("Lebih Bayar {0}", [money(-left)])}</span>`;

	const d = new frappe.ui.Dialog({
		title: __("Selisih Pembayaran"),
		fields: [
			{ fieldtype: "HTML", fieldname: "status" },
			{ fieldtype: "Select", fieldname: "type", label: __("Jenis"), reqd: 1, options: types.map((t) => t.name).join("\n"), default: types[0].name },
			{ fieldtype: "Currency", fieldname: "dpp", label: __("DPP (Net Total)"), default: basis.dpp, options: "Company:company:default_currency" },
			{ fieldtype: "Percent", fieldname: "rate", label: __("Tarif") },
			{ fieldtype: "Currency", fieldname: "amount", label: __("Nominal"), reqd: 1, options: "Company:company:default_currency" },
			{ fieldtype: "Column Break" },
			{ fieldtype: "Data", fieldname: "bupot_no", label: __("No. Bukti Potong") },
			{ fieldtype: "Date", fieldname: "bupot_date", label: __("Tanggal Bukti Potong"), default: frappe.datetime.get_today() },
			{ fieldtype: "HTML", fieldname: "hint" },
		],
		primary_action_label: __("Tambah"),
		primary_action(values) {
			const type = types.find((t) => t.name === values.type);
			const amount = flt(values.amount);
			if (!amount) return frappe.msgprint(__("Nominal tidak boleh 0."));
			if (amount < 0 && !type.allow_negative) return frappe.msgprint(__("{0} tidak bisa negatif (untuk lebih bayar).", [type.name]));
			if (flt(type.max_amount) && Math.abs(amount) - flt(type.max_amount) > 0.005)
				return frappe.msgprint(__("{0} maksimal {1}.", [type.name, money(type.max_amount)]));
			if (type.requires_bupot && !values.bupot_no) return frappe.msgprint(__("Isi No. Bukti Potong."));
			const description = [
				type.name,
				type.requires_bupot && values.bupot_no ? __("Bupot {0}", [values.bupot_no]) : "",
				type.requires_bupot && values.bupot_date ? frappe.datetime.str_to_user(values.bupot_date) : "",
			].filter(Boolean).join(", ");
			const existing = (frm.doc.deductions || []).find((row) => row.account === type.account);
			const row = existing || frm.add_child("deductions");
			Object.assign(row, {
				account: type.account,
				cost_center: row.cost_center || basis.cost_center,
				description,
				// (the Bukti Potong, for imogi_finance's register: payment_entry.py sync_bupot)
				at_bupot_no: type.requires_bupot ? values.bupot_no : null,
				at_bupot_date: type.requires_bupot ? values.bupot_date : null,
			});
			frm.refresh_field("deductions");
			frappe.model.set_value(row.doctype, row.name, "amount", amount).then(() => at_allocate_with_deductions(frm));
			d.hide();
		},
	});
	const apply = () => {
		const type = types.find((t) => t.name === d.get_value("type"));
		if (!type) return;
		const percent = type.calculation === "Percent of DPP";
		["dpp", "rate"].forEach((f) => d.set_df_property(f, "hidden", !percent));
		["bupot_no", "bupot_date"].forEach((f) => d.set_df_property(f, "hidden", !type.requires_bupot));
		const left = left_for(type);
		d.fields_dict.status.$wrapper.html(`<p class="at-diff-status">${status(left)}</p>`);
		let amount;
		if (percent) {
			if (!d._at_rate_for || d._at_rate_for !== type.name) {
				d._at_rate_for = type.name;
				d.set_value("rate", flt(type.rate));
			}
			amount = flt((flt(d.get_value("dpp")) * flt(d.get_value("rate"))) / 100, 2);
		} else {
			amount = left;
			if (left < 0 && !type.allow_negative) amount = 0;
			if (flt(type.max_amount) && Math.abs(amount) > flt(type.max_amount)) amount = 0;
		}
		d.set_value("amount", amount);
		const hints = [];
		if (!percent && Math.abs(left) < 0.01 && !frm._at_paid_manual)
			hints.push(__("Ketik dulu Paid Amount sesuai uang yang benar-benar masuk; selisihnya baru terlihat."));
		if (flt(type.max_amount)) hints.push(__("Maksimal {0}.", [money(type.max_amount)]));
		if (!percent && left < 0 && !type.allow_negative) hints.push(__("Lebih bayar tidak bisa ditutup dengan {0}: biarkan jadi uang muka customer.", [type.name]));
		if (!percent && flt(type.max_amount) && Math.abs(left) > flt(type.max_amount))
			hints.push(__("Selisih {0} melebihi batas {1}: pakai jenis lain, atau biarkan sebagai {2}.", [money(Math.abs(left)), type.name, left > 0 ? __("kurang bayar") : __("uang muka")]));
		d.fields_dict.hint.$wrapper.html(hints.length ? `<p class="at-diff-hint">${hints.join("<br>")}</p>` : "");
	};
	d.fields_dict.type.df.onchange = apply;
	d.fields_dict.dpp.df.onchange = apply;
	d.fields_dict.rate.df.onchange = apply;
	d.show();
	apply();
}

function at_references_total(frm) {
	return flt(
		(frm.doc.references || []).reduce((sum, row) => sum + flt(row.allocated_amount), 0),
		precision("paid_amount")
	);
}

function at_watch_paid_amount(frm) {
	if (frm._at_paid_for !== frm.doc.name) {
		frm._at_paid_for = frm.doc.name;
		frm._at_paid_manual =
			!!flt(frm.doc.paid_amount) &&
			!!(frm.doc.references || []).length &&
			Math.abs(flt(frm.doc.paid_amount) - at_references_total(frm)) >= 0.01;
	}
	// the user's own typing (a DOM event: never fired by set_value)
	const $input = frm.fields_dict.paid_amount?.$input;
	if ($input && !$input.data("at-paid-watch")) {
		$input.data("at-paid-watch", 1);
		$input.on("input", () => (frm._at_paid_manual = String($input.val() || "").trim() !== ""));
	}
}

function at_sync_paid_amount(frm) {
	if (frm.doc.docstatus !== 0 || frm._at_paid_manual) return;
	if (!["Receive", "Pay"].includes(frm.doc.payment_type) || !(frm.doc.references || []).length) return;
	// (what the deductions settle, e.g. PPh 23, is not paid in money)
	const total = flt(at_references_total(frm) - at_deductions_total(frm), precision("paid_amount"));
	if (Math.abs(flt(frm.doc.paid_amount) - total) < 0.01) return;
	if (frm.doc.paid_from_account_currency !== frm.doc.paid_to_account_currency) {
		frm.set_value("paid_amount", total);
		return;
	}
	Object.assign(frm.doc, {
		paid_amount: total,
		received_amount: total,
		base_paid_amount: flt(total * flt(frm.doc.source_exchange_rate || 1), precision("base_paid_amount")),
		base_received_amount: flt(total * flt(frm.doc.target_exchange_rate || 1), precision("base_received_amount")),
	});
	frm.refresh_fields(["paid_amount", "received_amount", "base_paid_amount", "base_received_amount"]);
	frm.events.set_total_allocated_amount(frm);
	frm.dirty();
}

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
					<th class="at-ofd-date">${__("Date")}</th>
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
