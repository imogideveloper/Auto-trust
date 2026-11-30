// Salary Component: its switches (Depends on Payment Days .. Disabled) as two columns of five (user, 2026-11-16),
// see auto_trust.switch_columns
frappe.ui.form.on("Salary Component", {
	refresh(frm) {
		auto_trust.switch_columns(frm, "depends_on_payment_days");
	},
});
