Object.assign((frappe.listview_settings["Quotation"] ||= {}), {
	subject_field: "name",
	after_subject: ["customer_name", "sales_type", "transaction_date", "valid_till"],
});
