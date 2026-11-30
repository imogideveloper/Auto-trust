// Stok per Cabang Pemilik: each branch's own units now, at its warehouse or dititip elsewhere (orange, their value
// on hover), and the other branches' units standing at it (stok_per_cabang_pemilik.py). A branch (without "Toyota
// Trust", the whole on hover) opens its units in Stock Ageing (warehouse by warehouse, the owner filter set:
// report_stock_ageing.js); zeros left empty, no filter row under the header.
frappe.query_reports["Stok per Cabang Pemilik"] = {
	filters: [
		{
			fieldname: "company",
			label: __("Company"),
			fieldtype: "Link",
			options: "Company",
			default: frappe.defaults.get_user_default("Company"),
			reqd: 1,
		},
		{ fieldname: "item_group", label: __("Item Group"), fieldtype: "Link", options: "Item Group" },
	],

	// no filter row under the header (as the other stock reports)
	get_datatable_options(options) {
		return { ...options, inlineFilters: false };
	},

		formatter(value, row, column, data, default_formatter) {
		const html = default_formatter(value, row, column, data);
		if (!data) return html;
		if (data.is_total) return `<b>${html}</b>`;
		if (column.fieldname === "cabang" && value && data.branch) {
			const route = `/desk/query-report/Stock Ageing?${new URLSearchParams({
				company: frappe.query_report.get_filter_value("company") || "",
				at_owner: data.branch,
				show_warehouse_wise_stock: 1,
			})}`;
			const tip = __("{0} — lihat unitnya di Stock Ageing", [data.branch]);
			return `<a href="${route}" title="${frappe.utils.escape_html(tip)}">${frappe.utils.escape_html(value)}</a>`;
		}
		// (empty when 0, as the other stock reports: the Total row says them)
		if (["units", "home_units", "away_units", "guest_units", "value"].includes(column.fieldname) && !flt(value)) return "";
		if (column.fieldname === "away_units") {
			const tip = __("Nilai {0}", [format_currency(data.away_value, null, 0)]);
			return `<span class="text-warning" title="${frappe.utils.escape_html(tip)}">${html}</span>`;
		}
		return html;
	},
};
