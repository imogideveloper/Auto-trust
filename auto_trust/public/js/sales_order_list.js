Object.assign((frappe.listview_settings["Sales Order"] ||= {}), {
	subject_field: "name",
	after_subject: ["customer_no", "customer_name", "license_plate", "sales_type", "item_description", "salesperson_name", "operating_unit"],
	column_order: ["delivery_date", "grand_total"],
	add_fields: [...new Set([...(frappe.listview_settings["Sales Order"].add_fields || []), "license_plate"])],
	formatters: {
		...(frappe.listview_settings["Sales Order"].formatters || {}),
		// the car's name without its plate (its own column)
		item_description: auto_trust.item_description_formatter,
	},
	group_by_levels: {
		fields: [
			"operating_unit",
			"salesperson_name",
			"sales_type",
			"status",
			"delivery_status",
			"billing_status",
			"customer_name",
			"customer_no",
			"delivery_date",
			"transaction_date",
			"company",
		],
		sum_field: "grand_total",
	},
});
