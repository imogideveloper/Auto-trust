// Imogi Finance's Tax Invoice OCR Upload at Auto Trust: one label column for the whole form, so every
// section's inputs start at the same x
frappe.ui.form.on("Tax Invoice OCR Upload", {
	refresh(frm) {
		auto_trust.align_label_column(frm);
	},
});
