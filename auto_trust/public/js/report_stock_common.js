// What the stock reports' overrides (report_stock_ledger.js, report_stock_ageing.js) share: their cells' text
// (whole numbers for whole quantities, whole rupiah, warehouses without the company's " - AT", links) and the
// choice of showing items by name or, where the names don't fit the screen, by code.

export const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));

export const link = (doctype, name, text, title) =>
	`<a href="${frappe.utils.get_form_link(doctype, name)}" title="${esc(title || name)}">${esc(text)}</a>`;

export const qty = (value) => {
	const n = flt(value, 6);
	return format_number(Math.abs(n), null, Number.isInteger(n) ? 0 : 3);
};

export const rupiah = (value) => format_currency(Math.abs(flt(value)), null, 0);

export const no_abbr = (warehouse) => String(warehouse || "").replace(/ - [^ ]+$/, "");

// the report's columns' width as report_financial.js's fit_to_content measures them (their header, the text each
// cell shows: at_plain), for deciding before it runs
const CELL_PADDING = 24;
const HEADER_EXTRA = 16;
export const ROOM_LESS = 72 + 44; // fit_to_content's room kept on the right and the row numbers
let canvas = null;
export function table_width(report) {
	canvas ||= document.createElement("canvas").getContext("2d");
	const family = getComputedStyle(document.body).fontFamily;
	const rows = (report.data || []).slice(0, 800);
	let total = 0;
	for (const column of (report.columns || []).filter((c) => !c.hidden)) {
		canvas.font = `600 14px ${family}`;
		let widest = canvas.measureText(column.label || "").width + HEADER_EXTRA;
		canvas.font = `420 14px ${family}`;
		for (const row of rows) {
			const text = column.at_plain ? column.at_plain(row[column.fieldname], row) : String(row[column.fieldname] ?? "");
			widest = Math.max(widest, canvas.measureText(text).width + (text.match(/[0-9]/g) || []).length * 0.6);
		}
		total += Math.ceil(widest) + CELL_PADDING;
	}
	return total;
}

// items by their codes, not their names, for a report whose table with the names is wider than its page: call
// before the table is drawn, with the flag's setter the cells' text reads
export function names_or_codes(report, set_codes) {
	set_codes(false);
	const box = report.$report?.get(0)?.clientWidth || report.page.main.width();
	set_codes(table_width(report) > box - ROOM_LESS);
}

// ── the unit's owner (user, 2026-11-05: a branch's unit can stand at another branch, they switch units) ──────────
// Its owner: the item's Cabang Pemilik (Item.showroom, a Branch); where it is: the warehouse. A row of a unit away
// from its owner's own warehouse (Branch.warehouse) is "dititip": its Gudang orange, "↔" before it, the owner on
// hover. Rows get at_owner (the Branch) and at_owner_home (its warehouse), loaded once per data after the first
// draw, which is then drawn again. The reports' "Cabang Pemilik" filter (client side: the report's own query
// doesn't know it) keeps the owner's units (and the report's own 'Opening' rows).
export const OWNER = "at_owner";
const quoted = (value) => typeof value === "string" && /^'.*'$/.test(value);
export const owner_short = (branch) => String(branch || "").replace(/^Toyota Trust /, "");

let branches = null; // Promise of {branch: its warehouse}
function branch_warehouses() {
	branches ||= frappe
		.xcall("frappe.client.get_list", { doctype: "Branch", fields: ["name", "warehouse"], limit_page_length: 0 })
		.then((rows) => Object.fromEntries(rows.map((row) => [row.name, row.warehouse])));
	return branches;
}

// true when the rows have their owners; else loads them and calls redraw once they do
export function with_owners(report, redraw) {
	const data = report.data || [];
	if (report._at_owners_data === data) return true;
	const codes = [...new Set(data.map((row) => row?.item_code).filter((code) => code && !quoted(code)))];
	if (!codes.length) {
		report._at_owners_data = data;
		return true;
	}
	if (report._at_owners_loading === data) return false;
	report._at_owners_loading = data;
	Promise.all([
		branch_warehouses(),
		frappe.xcall("frappe.client.get_list", {
			doctype: "Item",
			filters: { name: ["in", codes] },
			fields: ["name", "showroom"],
			limit_page_length: 0,
		}),
	]).then(([homes, items]) => {
		if (report.data !== data) return;
		const owners = Object.fromEntries(items.map((item) => [item.name, item.showroom]));
		for (const row of data) {
			if (!row || typeof row !== "object") continue;
			row[OWNER] = owners[row.item_code] || null;
			row.at_owner_home = row[OWNER] ? homes[row[OWNER]] || null : null;
		}
		report._at_owners_data = data;
		redraw();
	});
	return false;
}

export const away = (row) => !!(row?.warehouse && row.at_owner_home && row.warehouse !== row.at_owner_home);

// a Gudang cell's text and its HTML (dititip: orange, "↔", the owner on hover)
export const warehouse_text = (value, row) => (value ? `${away(row) ? "↔ " : ""}${no_abbr(value)}` : "");
export function warehouse_html(value, row) {
	const text = warehouse_text(value, row);
	if (!text) return "";
	if (!away(row)) return `<span title="${esc(value)}">${esc(text)}</span>`;
	const tip = __("{0} — milik {1}, dititip di sini", [value, row[OWNER]]);
	return `<span class="text-warning" title="${esc(tip)}">${esc(text)}</span>`;
}

// the "Cabang Pemilik" filter, added to the report's own (once), and applied to its rows
export function add_owner_filter(report) {
	const filters = report.report_settings?.filters;
	if (Array.isArray(filters) && !filters.some((f) => f.fieldname === OWNER))
		filters.push({ fieldname: OWNER, label: __("Cabang Pemilik"), fieldtype: "Link", options: "Branch" });
}

export function filter_by_owner(report) {
	const owner = report.get_filter_value?.(OWNER);
	if (!owner || !Array.isArray(report.data)) return;
	report.data = report.data.filter((row) => quoted(row?.item_code) || row?.[OWNER] === owner);
	report._at_owners_data = report.data;
}

// the report's setup_filters / render_datatable for its owners (report_stock_ledger.js, report_stock_ageing.js)
export function install_owners(QueryReport, report_name) {
	const setup_filters = QueryReport.prototype.setup_filters;
	QueryReport.prototype.setup_filters = function () {
		if (this.report_name === report_name) add_owner_filter(this);
		return setup_filters.apply(this, arguments);
	};
	const render_datatable = QueryReport.prototype.render_datatable;
	QueryReport.prototype.render_datatable = function () {
		if (this.report_name === report_name && with_owners(this, () => this.render_datatable())) filter_by_owner(this);
		return render_datatable.apply(this, arguments);
	};
}
