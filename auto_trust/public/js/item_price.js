frappe.ui.form.on("Item Price", {
	// UOM = the item's Stock UOM when the item came pre-filled (made from the Item): ERPNext only fetches it
	// when Item Code is picked
	async onload(frm) {
		if (!frm.doc.item_code || frm.doc.uom) return;
		const { message } = await frappe.db.get_value("Item", frm.doc.item_code, "stock_uom");
		if (message?.stock_uom && !frm.doc.uom) frm.set_value("uom", message.stock_uom);
	},
	refresh(frm) {
		// one label column for the whole form, so every section's inputs start at the same x
		auto_trust.align_label_column(frm);
	},
});
