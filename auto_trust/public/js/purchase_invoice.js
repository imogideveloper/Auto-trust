// Purchase Invoice: the header, Taxes section, items and totals as the Expense Request's (Company, Supplier, Supplier NPWP, Supplier Invoice No /
// Date | Status, Posting / Due Date, Cost Center; order in the field_order property setter, widths in the CSS),
// each row kept also empty; a label column (one per tab: the Terms / Address tabs' long labels would narrow the
// header's inputs), the items' total in line with their Amount column and the taxes' totals (and Grand Total,
// Outstanding) in line with the taxes' Total column, each value in a tinted box.
const AT_PI_HEADER = [
	"company", "supplier", "tax_id", "bill_no", "bill_date", "status", "posting_date", "due_date", "cost_center",
	"taxes_and_charges", "tax_invoice", "pph_category",
	// the totals too, as the Expense Request's (PPh Rp 0 shown, not dropped once submitted)
	"total", "ppn_amount", "taxes_and_charges_deducted", "grand_total",
];

frappe.ui.form.on("Purchase Invoice", {
	onload(frm) {
		auto_trust.keep_empty_fields(frm, AT_PI_HEADER);
		// as on the Expense Request: Company shown (ERPNext hides it on a one-company site), Supplier Name not
		// (ERPNext shows it when it differs from the supplier's ID)
		auto_trust.force_display(frm, {
			company: true,
			// the PPh row always, as the Expense Request's (ERPNext hides it without a deduction)
			taxes_and_charges_deducted: true,
			supplier_name: false,
			// the totals ERPNext shows again (the taxes' own totals, company-currency copies, rounding): the PPN /
			// PPh / Grand Total rows say it
			taxes_and_charges_added: false,
			total_taxes_and_charges: false,
			base_taxes_and_charges_added: false,
			base_taxes_and_charges_deducted: false,
			base_total_taxes_and_charges: false,
			use_company_roundoff_cost_center: false,
			disable_rounded_total: false,
			rounding_adjustment: false,
			rounded_total: false,
			total_advance: false,
			base_totals_section: false,
			base_grand_total: false,
			base_in_words: false,
			base_rounding_adjustment: false,
			base_rounded_total: false,
			base_total: false,
			base_net_total: false,
			net_total: false,
			in_words: false,
		});
	},
	// the Due Date follows the payment schedule at once (ERPNext sets it, the schedule's last due date, only on
	// save): the schedule is filled again (by a server call) when one of these changes, its rows' dates edited
	// a line without an item (an expense) has no unit: the default one (Stock Settings), and its stock quantity,
	// both required; before Frappe checks the mandatory fields
	async validate(frm) {
		const lines = (frm.doc.items || []).filter((row) => !row.item_code && (!row.uom || !row.stock_qty));
		if (!lines.length) return;
		const uom = (await frappe.db.get_single_value("Stock Settings", "stock_uom")) || "Nos";
		for (const row of lines) {
			row.uom ||= uom;
			row.stock_uom ||= row.uom;
			row.conversion_factor ||= 1;
			row.stock_qty ||= flt(row.qty) * flt(row.conversion_factor);
		}
		frm.refresh_field("items");
	},
	payment_terms_template: (frm) => auto_trust.due_date_after_schedule(frm),
	bill_date: (frm) => auto_trust.due_date_after_schedule(frm),
	posting_date: (frm) => auto_trust.due_date_after_schedule(frm),
	refresh(frm) {
		auto_trust.align_label_column(frm, { per_tab: true });
		// the totals (Total (DPP), PPN, PPh, PPN Rounding, Grand Total, Outstanding) under the items' Amount, one block
		auto_trust.align_totals_under_column(frm, [
			{
				grid: "items",
				column: "amount",
				sections: ["section_break_26", "totals", "totals_section", "section_break_ttrv"],
				raise_beside_footer: true,
				block: true,
			},
		]);
	},
});

frappe.ui.form.on("Payment Schedule", {
	due_date: (frm) => auto_trust.due_date_from_schedule(frm),
	payment_schedule_remove: (frm) => auto_trust.due_date_from_schedule(frm),
});

// once ERPNext has filled the schedule again (asked every 200 ms, up to 6 s)
auto_trust.due_date_after_schedule = function (frm) {
	const snapshot = () => JSON.stringify((frm.doc.payment_schedule || []).map((row) => row.due_date));
	const before = snapshot();
	let tries = 0;
	clearInterval(frm._at_due_poll);
	frm._at_due_poll = setInterval(() => {
		if (snapshot() !== before || ++tries > 30) {
			clearInterval(frm._at_due_poll);
			auto_trust.due_date_from_schedule(frm);
		}
	}, 200);
};

auto_trust.due_date_from_schedule = function (frm) {
	if (frm.doctype !== "Purchase Invoice" || frm.doc.docstatus !== 0) return;
	const dates = (frm.doc.payment_schedule || []).map((row) => row.due_date).filter(Boolean).sort();
	const last = dates[dates.length - 1];
	if (last && last !== frm.doc.due_date) frm.set_value("due_date", last);
};
