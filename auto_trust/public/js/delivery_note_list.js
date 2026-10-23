Object.assign((frappe.listview_settings["Delivery Note"] ||= {}), {
	after_subject: ["customer_no", "customer_name"],
	// set by the Sales Order's "Delivery Note" smart button: only for that visit (see list_transient_filters.js)
	transient_filters: ["against_sales_order"],
});
