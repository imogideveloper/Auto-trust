// extends ERPNext's frappe.listview_settings["Purchase Invoice"] (purchase_invoice_list.js), loaded before this
// file (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Purchase Invoice"] ||= {});

	Object.assign(settings, {
		// set by the Expense Request's Connections tab: only for that visit (see list_transient_filters.js)
		transient_filters: ["expense_request"],

		// ID first, whose invoice and the request it came from, the dates, the amounts and the status (last);
		// the columns are set by property setters (supplier_name is the title, kept after the ID by
		// list_view_columns.js) and sized in auto_trust.bundle.css
		subject_field: "name",
		column_order: ["supplier_name", "expense_request", "posting_date", "due_date", "grand_total", "outstanding_amount"],
	});
})();
