// extends ERPNext's frappe.listview_settings["Item Price"] (item_price_list.js), loaded before this file
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Item Price"] ||= {});

	// a car's Item Code is its whole name ("B 1316 HZS Toyota Kijang Innova ..."), the same text as the Item
	// Name next to it: show just its plate there
	const PLATE = /^([A-Z]{1,2} \d{1,4} [A-Z]{1,3})\b/;

	Object.assign(settings, {
		// the price's item first (the ID is a random hash), then what it is priced at; the columns are set by
		// property setters and sized in auto_trust.bundle.css. Sorted newest first (doctype sort order).
		subject_field: "item_name",
		hide_name_filter: true,
		column_order: ["item_code", "price_list", "price_list_rate", "valid_from", "brand"],
		add_fields: [...new Set([...(settings.add_fields || []), "selling", "buying", "currency", "item_name"])],

		// Filter popover (list_quick_filters.js)
		quick_filters: [
			{
				exclusive: true,
				items: [
					{ label: "Selling", filters: [["selling", "=", 1]] },
					{ label: "Buying", filters: [["buying", "=", 1]] },
				],
			},
		],

		// selling / buying price, at the end of the row
		get_indicator(doc) {
			if (doc.selling && doc.buying) return [__("Selling & Buying"), "purple", "selling,=,1"];
			if (doc.buying) return [__("Buying"), "blue", "buying,=,1"];
			if (doc.selling) return [__("Selling"), "green", "selling,=,1"];
			return null;
		},

		formatters: {
			...(settings.formatters || {}),
			item_code(value, df, doc) {
				const plate = value === doc.item_name && PLATE.exec(value || "");
				const text = frappe.utils.escape_html(plate ? plate[1] : value || "");
				return `<span title="${frappe.utils.escape_html(value || "")}">${text}</span>`;
			},
			// whole rupiahs: the ",00" is noise on car prices (the form keeps the exact amount)
			price_list_rate(value, df, doc) {
				return format_currency(value, doc.currency, 0);
			},
		},
	});
})();
