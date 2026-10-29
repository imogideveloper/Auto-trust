// extends ERPNext's frappe.listview_settings["Sales Invoice"] (sales_invoice_list.js), loaded before this file
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Sales Invoice"] ||= {});
	const get_indicator = settings.get_indicator;

	// paid in part: something paid, something still due (not a return / credit note)
	const is_underpaid = (doc) => {
		const total = flt(doc.rounded_total) || flt(doc.grand_total);
		const outstanding = flt(doc.outstanding_amount);
		return doc.docstatus === 1 && !doc.is_return && outstanding > 0 && outstanding < total;
	};

	Object.assign(settings, {
		// set by the Sales Order's "Invoice" smart button: only for that visit (see list_transient_filters.js)
		transient_filters: ["sales_order"],

		// ID first, then whose invoice and for which car, then the amounts and the payment status (last); the
		// columns are set by custom fields / property setters (customer_name is the title, kept after the ID by
		// list_view_columns.js) and sized in auto_trust.bundle.css. Sales Type / Sales Order / Due Date are
		// left to the filters and Group By: with them the status column was pushed out of the row.
		subject_field: "name",
		after_subject: ["customer_no", "customer_name", "license_plate", "item_description"],
		column_order: ["posting_date", "grand_total", "outstanding_amount"],

		// Filter popover (list_quick_filters.js): what is still owed / late / settled
		quick_filters: [
			{
				exclusive: true,
				items: [
					{ label: "Belum Lunas", filters: [["docstatus", "=", 1], ["outstanding_amount", ">", 0]] },
					{ label: "Overdue", filters: [["status", "=", "Overdue"]] },
					{ label: "Lunas", filters: [["status", "=", "Paid"]] },
				],
			},
		],

		// "Group By" button, List view (list_group_by.js): outstanding summed per group
		group_by_levels: {
			fields: ["status", "sales_type", "customer_name", "customer_no", "sales_order", "posting_date", "due_date"],
			sum_field: "outstanding_amount",
		},

		add_fields: [...new Set([...(settings.add_fields || []), "grand_total", "rounded_total", "outstanding_amount", "license_plate"])],

		// ERPNext shows an overdue invoice as plain "Overdue" even when part of it was paid
		get_indicator(doc) {
			if (is_underpaid(doc) && doc.status === "Overdue") {
				return [`${__("Overdue")} · ${__("Partly Paid")}`, "red", "status,=,Overdue"];
			}
			return get_indicator ? get_indicator(doc) : null;
		},

		formatters: {
			...(settings.formatters || {}),
			// the ID without its "ACC-" (the column room for the others; whole on hover, as a link)
			name: (value, df, doc) => String(doc.name || value || "").replace(/^ACC-/, ""),
			// the car's name without its plate (its own column)
			item_description: auto_trust.item_description_formatter,
			// what is left to pay, in red when the invoice was underpaid
			outstanding_amount(value, df, doc) {
				const html = format_currency(value, doc.currency);
				return is_underpaid(doc) ? `<span class="at-underpaid-amount">${html}</span>` : html;
			},
		},
	});
})();
