// extends ERPNext's frappe.listview_settings["Payment Request"] (payment_request_list.js), loaded before this file
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Payment Request"] ||= {});

	// the request's direction: money asked of a customer, money to pay a supplier
	const TYPES = {
		Inward: ["Tagih", "green"],
		Outward: ["Bayar", "orange"],
	};

	// the status by what is left to do: a draft gray, waiting for the money orange, done green, stopped red
	// (ERPNext's: Draft red, Requested / Initiated green as if done, Paid blue)
	const STATUS = {
		Draft: "gray",
		Requested: "orange",
		Initiated: "orange",
		"Partially Paid": "yellow",
		"Payment Ordered": "blue",
		Paid: "green",
		Failed: "red",
		Cancelled: "red",
	};

	Object.assign(settings, {
		// ID first, then who, which way, the document it asks for, how, how much and when, the status last (the
		// columns are set by property setters, sized in auto_trust.bundle.css)
		subject_field: "name",
		after_subject: ["party_name", "payment_request_type", "reference_name"],
		column_order: ["mode_of_payment", "grand_total", "transaction_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "status", "currency", "reference_doctype"])],

		// a draft by the colors below too (Frappe's own draft indicator is red)
		has_indicator_for_draft: true,
		get_indicator(doc) {
			const color = STATUS[doc.status];
			if (!color) return;
			return [__(doc.status), color, `status,=,${doc.status}`];
		},

		formatters: {
			...(settings.formatters || {}),
			// the ID without its "ACC-" (whole on hover, as a link)
			name: (value, df, doc) => String(doc.name || value || "").replace(/^ACC-/, ""),
			payment_request_type(value) {
				const [label, color] = TYPES[value] || [value, "gray"];
				return value ? `<span class="indicator-pill ${color}">${__(label)}</span>` : "";
			},
		},
	});
})();
