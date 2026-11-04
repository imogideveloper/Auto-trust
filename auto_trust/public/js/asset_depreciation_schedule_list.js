// Asset Depreciation Schedule list: which asset (its name; its ID on hover), its category and branch (Location), what
// it cost, its book value now, how far it is booked ("32 / 97" journal entries, the opening ones counted), its next
// date to book (red once past) and its own status (Draft / Active / Cancelled); the summary kept on the schedule by
// auto_trust/asset_depreciation_schedule.py. No "Add": a schedule is made by its asset (wrapped: list scripts run as
// global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Asset Depreciation Schedule"] ||= {});
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
	const money = (value) => `<div style="text-align: right">${format_currency(value, null, 0)}</div>`;

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["asset_name", "asset_category", "location"],
		column_order: ["net_purchase_amount", "book_value", "booked_depreciations", "next_depreciation_date"],
		column_labels: { asset_name: __("Aset"), asset_category: __("Kategori"), location: __("Cabang"),
			net_purchase_amount: __("Perolehan"), book_value: __("Nilai Buku"), booked_depreciations: __("Progres"),
			next_depreciation_date: __("Berikutnya") },
		add_fields: [...new Set([...(settings.add_fields || []), "asset", "status", "docstatus", "depreciation_count"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.status === "Cancelled" || doc.docstatus === 2) return [__("Cancelled"), "red", "status,=,Cancelled"];
			if (doc.status === "Active") return [__("Active"), "blue", "status,=,Active"];
			return [__("Draft"), "gray", "status,=,Draft"];
		},

		group_by_levels: {
			fields: ["asset_category", "location", "status", "next_depreciation_date", "finance_book", "company"],
			sum_field: "book_value",
			not_summed: ["booked_depreciations"],
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			asset_name: (value, df, doc) => `<span title="${esc(doc.asset)}">${esc(value || doc.asset)}</span>`,
			net_purchase_amount: (value) => money(value),
			book_value: (value) => money(value),
			booked_depreciations(value, df, doc) {
				const done = cint(value), all = cint(doc.depreciation_count);
				const tip = __("{0} dari {1} jurnal penyusutan sudah dibukukan", [done, all]);
				return `<div class="${all && done >= all ? "text-success" : ""}" style="text-align: right" title="${esc(tip)}">${done} / ${all}</div>`;
			},
			// red once past and not booked (a schedule still in use)
			next_depreciation_date(value, df, doc) {
				if (!value) return `<span class="text-muted">–</span>`;
				const days = frappe.datetime.get_day_diff(value, frappe.datetime.get_today());
				const late = days < 0 && doc.status !== "Cancelled";
				const tip = late ? __("Lewat {0} hari", [-days]) : "";
				return `<span class="${late ? "text-danger" : ""}" title="${esc(tip)}">${frappe.datetime.str_to_user(value)}</span>`;
			},
		},

		refresh(listview) {
			listview.page.clear_primary_action();
		},
	});
})();
