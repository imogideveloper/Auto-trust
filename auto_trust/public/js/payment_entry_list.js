// extends ERPNext's frappe.listview_settings["Payment Entry"] (payment_entry_list.js), loaded before this file
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Payment Entry"] ||= {});

	// a submitted entry's status by its direction: money out, money in, between own accounts (Draft / Cancelled
	// are Frappe's)
	const TYPES = {
		Pay: ["Pay", "orange"],
		Receive: ["Receive", "green"],
		"Internal Transfer": ["Transfer", "blue"],
	};

	Object.assign(settings, {
		// ID first, then who, the request it pays, how, how much and when, the status last (the columns are set
		// by property setters, sized in auto_trust.bundle.css)
		subject_field: "name",
		after_subject: ["party_name", "customer_no", "expense_request"],
		column_order: ["mode_of_payment", "paid_amount", "posting_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "paid_from_account_currency", "payment_type"])],

		get_indicator(doc) {
			const [label, color] = TYPES[doc.payment_type] || [doc.payment_type, "gray"];
			return [__(label), color, `payment_type,=,${doc.payment_type}`];
		},

		// the invoice an entry pays is in its References table: a standard filter on that child table (also
		// where the Sales Invoice's "Payment" smart button puts its filter, so it shows and is cleared here)
		custom_filter_configs: [
			{
				fieldtype: "Link",
				fieldname: "reference_name",
				doctype: "Payment Entry Reference",
				options: "Sales Invoice",
				label: __("Sales Invoice"),
			},
		],
		// set by the Sales Invoice's smart button / the Expense Request's Connections tab: only for that visit
		transient_filters: ["reference_name", "expense_request"],
	});
})();
