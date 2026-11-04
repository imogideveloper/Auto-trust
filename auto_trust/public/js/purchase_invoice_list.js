// extends ERPNext's frappe.listview_settings["Purchase Invoice"] (purchase_invoice_list.js), loaded before this
// file (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Purchase Invoice"] ||= {});

	Object.assign(settings, {
		// set by the Expense Request's Connections tab: only for that visit (see list_transient_filters.js)
		transient_filters: ["expense_request"],

		// ID first, whose invoice, its Purchase Type, where it came from, the dates, the amounts and the status (last);
		// the columns are set by property setters (supplier_name is the title, kept after the ID by
		// list_view_columns.js) and sized in auto_trust.bundle.css
		subject_field: "name",
		column_order: ["supplier_name", "purchase_type", "expense_request", "posting_date", "due_date", "grand_total", "outstanding_amount"],
		// the Expense Request column says where any invoice came from: its request, its order(s) or none
		column_labels: { expense_request: __("Sumber") },
		add_fields: [...new Set([...(settings.add_fields || []), "purchase_orders"])],

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			purchase_type: (value) => auto_trust.purchase_type_formatter(value),
			// its Expense Request, else its Purchase Order(s) (the first, +N, all on hover), else "Langsung" (entered
			// on its own)
			expense_request(value, df, doc) {
				const esc = frappe.utils.escape_html;
				if (value) return `<span>${esc(value)}</span>`;
				const orders = (doc.purchase_orders || "").split(", ").filter(Boolean);
				if (!orders.length) return `<span class="text-muted">${__("Langsung")}</span>`;
				const more = orders.length > 1 ? ` <span class="text-muted">+${orders.length - 1}</span>` : "";
				return `<span title="${esc(orders.join(", "))}">${esc(orders[0])}${more}</span>`;
			},
		},
	});
})();
