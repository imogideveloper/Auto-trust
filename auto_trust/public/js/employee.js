frappe.ui.form.on("Employee", {
	refresh(frm) {
		// one label column for the whole form, so every section's (and tab's) inputs start at the same x
		auto_trust.align_label_column(frm);
	},
});
