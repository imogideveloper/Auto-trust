// Imogi Finance's Customer Receipt at Auto Trust: its Total (and, issued, Paid / Outstanding) under the invoices in
// line with their To Collect column, labels on the left, each value in a tinted box, as the Administrative Payment Voucher's
frappe.ui.form.on("Customer Receipt", {
	refresh(frm) {
		auto_trust.align_totals_under_column(frm, [
			{ grid: "items", column: "amount", sections: ["totals_section"], raise_beside_footer: true },
		]);
	},
});
