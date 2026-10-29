// Company: one label column per tab (its widest label), so the inputs of every section on a tab, and of both its
// columns, start at the same x (user, 2026-10-29: "field2nya banyak yg gak simetris"); per tab, so the Accounts
// tab's long labels ("Default Cost of Goods Sold Account") don't widen the Details tab's column.
frappe.ui.form.on("Company", {
	refresh(frm) {
		auto_trust.align_label_column(frm, { per_tab: true, skip_checks: true });
	},
});
