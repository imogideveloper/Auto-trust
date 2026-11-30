// Imogi Finance's Administrative Payment Voucher at Auto Trust, as the Expense Request: a new line's cost center
// is the one of the user's branch (their Employee's branch, Branch.cost_center) unless the line above has one;
// one label column for the form; the total under the lines in line with their Amount column, in a tinted box (as the Purchase Order's)
frappe.ui.form.on("Administrative Payment Voucher", {
	refresh(frm) {
		auto_trust.align_label_column(frm);
		auto_trust.align_totals_under_column(frm, [
			{ grid: "items", column: "amount", sections: ["summary_section"], raise_beside_footer: true },
		]);
	},
	async onload(frm) {
		if (frm.doc.docstatus === 1 || frm._default_cost_center !== undefined) return;
		frm._default_cost_center = null;
		const branch = await frappe.xcall("auto_trust.request_for_quotation.get_user_branch");
		if (!branch) return;
		const { message } = await frappe.db.get_value("Branch", branch, "cost_center");
		frm._default_cost_center = message?.cost_center || null;
		for (const row of frm.doc.items || []) {
			if (!row.cost_center && frm._default_cost_center) frappe.model.set_value(row.doctype, row.name, "cost_center", frm._default_cost_center);
		}
	},
});
