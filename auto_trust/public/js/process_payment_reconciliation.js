// Process Payment Reconciliation at Auto Trust: one label column for the form
frappe.ui.form.on("Process Payment Reconciliation", {
	refresh(frm) {
		auto_trust.align_label_column(frm);
	},
});
