// Stock Reconciliation list (ERPNext has no list settings for it): why (an opening stock or a count), which
// warehouses, how many items, the value it adds or takes and when; a draft gray (wrapped: list scripts run as
// global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Stock Reconciliation"] ||= {});

	const PURPOSE = {
		"Opening Stock": ["Opening", "purple"],
		"Stock Reconciliation": ["Opname", "blue"],
	};

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["purpose", "warehouse_summary", "item_count"],
		column_order: ["difference_amount", "posting_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "docstatus", "currency"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			return [__("Submitted"), "green", "docstatus,=,1"];
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			// the ID without its "MAT-" (whole on hover, as a link)
			name: (value, df, doc) => String(doc.name || value || "").replace(/^MAT-/, ""),
			purpose(value) {
				const [label, color] = PURPOSE[value] || [value, "gray"];
				return value ? `<span class="indicator-pill ${color}">${__(label)}</span>` : "";
			},
			// the warehouses without the company's abbreviation, the first and how many more (all on hover)
			warehouse_summary(value) {
				const names = (value || "").split(", ").filter(Boolean).map((name) => name.replace(/ - [^-]+$/, ""));
				const more = names.length > 1 ? ` <span class="text-muted">+${names.length - 1}</span>` : "";
				return `<span title="${frappe.utils.escape_html(names.join(", "))}">${frappe.utils.escape_html(names[0] || "")}${more}</span>`;
			},
			// the value added green, taken red, with its sign (a draft's / cancelled one's gray: not booked)
			difference_amount(value, df, doc) {
				const amount = flt(value);
				const text = (amount > 0 ? "+" : "") + format_currency(amount, doc.currency, 0);
				const color =
					doc.docstatus !== 1 || !amount ? "text-muted" : amount > 0 ? "text-success" : "text-danger";
				return `<div class="${color}" style="text-align: right">${text}</div>`;
			},
		},
	});
})();
