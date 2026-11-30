// Stock Entry list: its type (Jenis), where its goods come from and go to (Dari / Ke: the header's warehouse, else its
// rows', kept on the entry by auto_trust/stock_entry.py; the company's " - AT" left off, the full name on hover), its
// date, its value and its state; ERPNext's indicators kept (In Transit ...), a Draft gray as on the other lists.
// Purpose, Per Transferred, Is Return: in the Filter, not columns (wrapped: list scripts run as global <script>s and
// may run again)
(() => {
	const settings = (frappe.listview_settings["Stock Entry"] ||= {});
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
	const erpnext_indicator = settings._erpnext_indicator || settings.get_indicator;
	const warehouse = (value) =>
		value
			? `<span title="${esc(value)}">${esc(String(value).replace(/ - [^ +]+(?=( \+\d+)?$)/, ""))}</span>`
			: `<span class="text-muted">–</span>`;

	Object.assign(settings, {
		_erpnext_indicator: erpnext_indicator,
		subject_field: "name",
		after_subject: ["stock_entry_type", "source_warehouses", "target_warehouses"],
		column_order: ["posting_date", "total_amount"],
		column_labels: { stock_entry_type: __("Jenis"), source_warehouses: __("Dari"), target_warehouses: __("Ke"),
			posting_date: __("Tanggal"), total_amount: __("Nilai") },
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			return erpnext_indicator ? erpnext_indicator(doc) : [__("Submitted"), "blue", "docstatus,=,1"];
		},

		group_by_levels: {
			fields: ["stock_entry_type", "source_warehouses", "target_warehouses", "posting_date", "company"],
			sum_field: "total_amount",
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			source_warehouses: (value) => warehouse(value),
			target_warehouses: (value) => warehouse(value),
			total_amount: (value) => `<div style="text-align: right">${format_currency(value, null, 0)}</div>`,
		},
	});
})();
