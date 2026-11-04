// as the Sales Order list (sales_order_list.js; one look, user 2026-11-04): its Validity where the order has its
// Delivery Date; the columns sized in auto_trust.bundle.css
Object.assign((frappe.listview_settings["Quotation"] ||= {}), {
	subject_field: "name",
	after_subject: ["customer_no", "customer_name", "license_plate", "sales_type", "item_description", "salesperson_name", "operating_unit"],
	column_order: ["valid_till", "grand_total"],
	add_fields: [...new Set([...(frappe.listview_settings["Quotation"].add_fields || []), "license_plate"])],
	formatters: {
		...(frappe.listview_settings["Quotation"].formatters || {}),
		// the car's name without its plate (its own column)
		item_description: auto_trust.item_description_formatter,
	},
	group_by_levels: {
		fields: [
			"operating_unit",
			"salesperson_name",
			"sales_type",
			"status",
			"customer_name",
			"customer_no",
			"valid_till",
			"transaction_date",
			"company",
		],
		sum_field: "grand_total",
	},
});
