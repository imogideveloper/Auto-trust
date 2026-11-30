// Asset Capitalization list: the composite asset it builds (its name; its ID on hover), that asset's category and
// branch (Location), what it capitalizes ("4 stok · 1 jasa"), its date, its value and its state (Draft gray /
// Submitted blue / Cancelled red); the summary kept on the capitalization by auto_trust/asset_capitalization.py
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Asset Capitalization"] ||= {});
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["title", "asset_category", "location", "components"],
		column_order: ["posting_date", "total_value"],
		column_labels: { title: __("Aset"), asset_category: __("Kategori"), location: __("Cabang"),
			components: __("Komponen"), posting_date: __("Tanggal"), total_value: __("Nilai") },
		add_fields: [...new Set([...(settings.add_fields || []), "target_asset", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			if (doc.docstatus === 1) return [__("Submitted"), "blue", "docstatus,=,1"];
			return [__("Draft"), "gray", "docstatus,=,0"];
		},

		group_by_levels: {
			fields: ["asset_category", "location", "target_item_code", "posting_date", "company"],
			sum_field: "total_value",
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			title: (value, df, doc) => `<span title="${esc(doc.target_asset)}">${esc(value || doc.target_asset)}</span>`,
			total_value: (value) => `<div style="text-align: right">${format_currency(value, null, 0)}</div>`,
		},
	});
})();
