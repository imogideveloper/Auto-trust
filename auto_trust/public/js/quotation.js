// Shown on the Details tab even when empty (a submitted quotation; No. Customer, read-only, before a customer is chosen).
const ALWAYS_SHOWN_FIELDS = ["customer_no", "sales_type", "shipping_address_name", "payment_option", "salesperson"];

frappe.ui.form.on("Quotation", {
	...auto_trust.selling.operating_unit_events,
	// ERPNext relabels the address as "<Quotation To> Address"; keep the Sales Order wording.
	set_label(frm) {
		frm.fields_dict.customer_address.set_label(__("Invoice Address"));
	},
	setup(frm) {
		auto_trust.sales_grid_formatters(frm, "Quotation Item");
		frm.set_query("sales_channel", () => ({ filters: { disabled: 0 } }));
	},
	refresh(frm) {
		// Series and the customer's section on one label column (their inputs in line)
		auto_trust.align_label_column(frm, { sections: ["series_status_section", "customer_section"] });
		auto_trust.show_when_empty(frm, [
			...ALWAYS_SHOWN_FIELDS,
			...auto_trust.selling.MORE_INFO_FIELDS,
			...auto_trust.selling.COMMISSION_FIELDS,
			...auto_trust.selling.OTHER_SETTINGS_FIELDS,
			...auto_trust.selling.SAM_FIELDS,
			...auto_trust.selling.TAX_FIELDS,
		]);
	},
	// party_name is a Dynamic Link, so Customer No. can't use fetch_from (also set on save, see quotation.py)
	async party_name(frm) {
		let customer_no = null;
		if (frm.doc.quotation_to === "Customer" && frm.doc.party_name) {
			const { message } = await frappe.db.get_value("Customer", frm.doc.party_name, "customer_no");
			customer_no = message?.customer_no || null;
		}
		frm.set_value("customer_no", customer_no);
	},
});

if (erpnext.selling?.QuotationController) {
	auto_trust.selling.keep_series_visible(erpnext.selling.QuotationController);
}
