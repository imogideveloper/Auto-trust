frappe.ui.form.on("Sales Order", {
	...auto_trust.selling.operating_unit_events,
	// Create menu entries ERPNext adds that Auto Trust doesn't use from a Sales Order (purchases are made
	// from Buying, not from the order: no Purchase Order / Material Request; no manufacturing or projects). ERPNext adds its buttons on refresh,
	// some after a server call, so they are skipped as they are added.
	setup(frm) {
		auto_trust.sales_grid_formatters(frm, "Sales Order Item");
		frm.set_query("sales_channel", () => ({ filters: { disabled: 0 } }));
		// [label, group] as given to add_custom_button
		const hidden_buttons = [
			["Purchase Order", "Create"],
			["Work Order", "Create"],
			["Production Plan", "Create"],
			["Request for Raw Materials", "Create"],
			// (a second way into buying beside Purchase Request (RFQ) → PO, outside its approval: user, 2026-10-28)
			["Material Request", "Create"],
			["Project", "Create"],
		];
		const add_custom_button = frm.add_custom_button.bind(frm);
		frm.add_custom_button = function (label, click, group) {
			const hidden = hidden_buttons.some(([l, g]) => label === __(l) && group === __(g));
			return hidden ? null : add_custom_button(label, click, group);
		};
	},
	refresh(frm) {
		// Series and the customer's section on one label column (their inputs in line)
		auto_trust.align_label_column(frm, { sections: ["series_status_section", "customer_section"] });
		auto_trust.show_when_empty(frm, [
			// No. Customer (read-only, from the customer): shown before one is chosen too
			"customer_no",
			// Address & Contact: the customer's billing and shipping addresses side by side, also when not set
			"address_display",
			"shipping_address",
			...auto_trust.selling.MORE_INFO_FIELDS,
			...auto_trust.selling.COMMISSION_FIELDS,
			...auto_trust.selling.OTHER_SETTINGS_FIELDS,
			...auto_trust.selling.SAM_FIELDS,
			...auto_trust.selling.TAX_FIELDS,
		]);
	},
});

// Items' Delivery Date is hidden and filled on save (see sales_order.py), so ERPNext
// must stop marking it mandatory in the items grid.
if (erpnext.selling?.SalesOrderController) {
	erpnext.selling.SalesOrderController.prototype.toggle_delivery_date = function () {
		this.frm.fields_dict.items.grid.toggle_reqd("delivery_date", false);
	};
	auto_trust.selling.keep_series_visible(erpnext.selling.SalesOrderController);
}
