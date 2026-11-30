// Stock Ageing (user, 2026-11-05: "review tablenya"): how old the stock is and what it is worth, read without
// scrolling sideways. Its columns: Barang (the item's name, its code on hover; where the names don't fit the screen,
// its code, the name on hover; a link) · Pemilik (the item's Cabang Pemilik, without "Toyota Trust") · Gudang (only
// with "Show Warehouse-wise Stock"; without " - AT"; a unit away from its owner orange, "↔", "dititip") · Qty
// (with its UOM: "5 Nos") · Umur (the average age, the oldest after it when not the same: "6 / 9 hari"; both on
// hover) · one column per ageing range, as the filter's Ageing Range sets them ("0–30" ... "> 90"): the value there
// in whole rupiah (its quantity on hover), empty when none, the last two ranges orange / red (stock stuck) · Nilai
// Total (the ranges' sum). A Total row under the rows (after the owner filter). The report's other columns hidden
// (Item Name, Description, Group, Brand, each range's quantity, Earliest, Latest, UOM): its "Pick Columns" shows
// them again. No filter row under the header. Widths: report_financial.js's fit_to_content, measuring the text
// shown here (at_plain).
import { esc, link, qty, rupiah, names_or_codes, warehouse_text, warehouse_html, install_owners, OWNER, owner_short } from "./report_stock_common";

(() => {
	const QueryReport = frappe.views.QueryReport;
	if (!QueryReport || QueryReport.prototype._auto_trust_stock_ageing) return;
	QueryReport.prototype._auto_trust_stock_ageing = true;

	const REPORT = "Stock Ageing";
	const TOTAL = "at_total_value";
	const is_range_value = (fieldname) => /^range\d+value$/.test(fieldname || "");
	const range_qty_of = (fieldname) => fieldname.replace(/value$/, "");

	// the items by their codes (decided on each render: report_stock_common.js)
	let codes = false;
	// the ranges' value columns, in order (the last two coloured)
	let ranges = [];

	const days = (value) => (value === null || value === undefined || value === "" ? "" : __("{0} hari", [qty(value)]));

	const PLAIN = {
		item_code: (value, row) => (row?._at_total ? String(value).replace(/^'|'$/g, "") : (!codes && row?.item_name) || value || ""),
		warehouse: (value, row) => warehouse_text(value, row),
		[OWNER]: (value) => owner_short(value),
		qty: (value, row) => (value === null || value === undefined ? "" : `${qty(value)} ${row?.uom || ""}`.trim()),
		// the average age, the oldest after it when not the same ("6 / 9 hari")
		average_age: (value, row) => {
			if (value === null || value === undefined || value === "") return "";
			const oldest = row?.earliest;
			return oldest !== undefined && oldest !== null && qty(oldest) !== qty(value)
				? __("{0} / {1} hari", [qty(value), qty(oldest)])
				: days(value);
		},
		[TOTAL]: (value) => (flt(value) ? rupiah(value) : ""),
	};
	const plain_of = (fieldname) => PLAIN[fieldname] || (is_range_value(fieldname) ? (value) => (flt(value) ? rupiah(value) : "") : null);

	// "Value (0 - 30)" → "0–30", "Value (91 - Above)" → "> 90" (days: the ages beside them say "hari")
	function range_label(label) {
		const m = /\((\d+)\s*-\s*([^)]+)\)/.exec(label || "");
		if (!m) return label;
		return /^\d+$/.test(m[2].trim()) ? `${m[1]}–${m[2].trim()}` : `> ${cint(m[1]) - 1}`;
	}

	function format(value, column, data) {
		const fieldname = column.fieldname;
		const text = plain_of(fieldname)(value, data);
		if (!text) return "";
		// the Total row: its figures in bold, no links nor hovers
		if (data?._at_total) return `<b>${esc(text)}</b>`;
		if (fieldname === "item_code") return link("Item", value, text, text === value ? data?.item_name || value : value);
		if (fieldname === "warehouse") return warehouse_html(value, data);
		if (fieldname === OWNER) return `<span title="${esc(value)}">${esc(text)}</span>`;
		if (is_range_value(fieldname)) {
			const from_end = ranges.length - ranges.indexOf(fieldname);
			const tone = ranges.length >= 3 && from_end === 1 ? "text-danger" : ranges.length >= 3 && from_end === 2 ? "text-warning" : "";
			const tip = `${qty(data?.[range_qty_of(fieldname)])} ${data?.uom || ""}`.trim();
			return `<span class="${tone}" title="${esc(tip)}">${esc(text)}</span>`;
		}
		if (fieldname === "average_age")
			return `<span title="${esc(__("Rata-rata {0} hari · tertua {1} hari", [qty(value), qty(data?.earliest)]))}">${esc(text)}</span>`;
		if (fieldname === TOTAL) return `<b>${esc(text)}</b>`;
		return esc(text);
	}

	function setup_settings(report) {
		const settings = report.report_settings;
		if (!settings || settings._at_stock_ageing) return;
		settings._at_stock_ageing = true;
		const formatter = settings.formatter;
		settings.formatter = function (value, row, column, data, default_formatter) {
			if (plain_of(column.fieldname)) return format(value, column, data);
			return formatter ? formatter.apply(this, arguments) : default_formatter(value, row, column, data);
		};
		const options = settings.get_datatable_options;
		settings.get_datatable_options = function (opts) {
			opts = options ? options.call(this, opts) : opts;
			return { ...opts, inlineFilters: false };
		};
	}

	const LABELS = {
		item_code: __("Barang"),
		[OWNER]: __("Pemilik"),
		warehouse: __("Gudang"),
		qty: __("Qty"),
		average_age: __("Umur"),
		[TOTAL]: __("Nilai Total"),
	};
	const NUMBERS = ["qty", "average_age", TOTAL];

	const prepare_columns = QueryReport.prototype.prepare_columns;
	QueryReport.prototype.prepare_columns = function (columns) {
		if (this.report_name !== REPORT || !Array.isArray(columns)) return prepare_columns.apply(this, arguments);
		setup_settings(this);
		const find = (fieldname) => columns.find((c) => c?.fieldname === fieldname);
		const range_columns = columns.filter((c) => is_range_value(c?.fieldname));
		ranges = range_columns.map((c) => c.fieldname);
		const total = {
			label: LABELS[TOTAL],
			fieldname: TOTAL,
			fieldtype: "Currency",
			options: "Company:company:default_currency",
		};
		const owner = { label: LABELS[OWNER], fieldname: OWNER, fieldtype: "Data" };
		const shown = [
			find("item_code"),
			owner,
			find("warehouse"),
			find("qty"),
			find("average_age"),
			...range_columns,
			total,
		].filter(Boolean);
		shown.forEach((c) => {
			c.label = LABELS[c.fieldname] || range_label(c.label);
			c.at_plain = plain_of(c.fieldname);
			c.hidden = 0;
			if (NUMBERS.includes(c.fieldname) || is_range_value(c.fieldname)) c.align = "right";
		});
		const rest = columns.filter((c) => !shown.includes(c)).map((c) => (typeof c === "object" ? { ...c, hidden: 1 } : c));
		return prepare_columns.call(this, [...shown, ...rest]);
	};

	// each row's value over all its ranges
	const prepare_data = QueryReport.prototype.prepare_data;
	QueryReport.prototype.prepare_data = function () {
		const data = prepare_data.apply(this, arguments);
		if (this.report_name === REPORT && Array.isArray(data)) {
			for (const row of data) {
				if (!row || typeof row !== "object") continue;
				row[TOTAL] = Object.keys(row)
					.filter(is_range_value)
					.reduce((sum, key) => sum + flt(row[key]), 0);
			}
		}
		return data;
	};

	// a Total row under the rows kept (the owner filter applied first): the units' quantity when all share one UOM,
	// their average age weighted by quantity and the oldest, each range's value and their sum. A quoted item_code,
	// as the report's own rows ('Opening'), so the cells show it as text; made again on each draw.
	function with_total(report) {
		const data = report.data;
		if (!Array.isArray(data)) return;
		// (in place: the rows' owners are loaded for this very array, report_stock_common.js)
		for (let i = data.length - 1; i >= 0; i--) if (data[i]?._at_total) data.splice(i, 1);
		if (!data.length) return;
		const total = { _at_total: true, item_code: `'${__("Total")}'` };
		const uoms = new Set(data.map((row) => row.uom).filter(Boolean));
		const quantity = data.reduce((sum, row) => sum + flt(row.qty), 0);
		if (uoms.size <= 1) {
			total.qty = quantity;
			total.uom = [...uoms][0];
		}
		if (quantity) total.average_age = flt(data.reduce((sum, row) => sum + flt(row.average_age) * flt(row.qty), 0) / quantity, 0);
		total.earliest = Math.max(...data.map((row) => flt(row.earliest)));
		for (const fieldname of [...ranges, TOTAL]) total[fieldname] = data.reduce((sum, row) => sum + flt(row[fieldname]), 0);
		data.push(total);
	}

	const render_datatable = QueryReport.prototype.render_datatable;
	QueryReport.prototype.render_datatable = function () {
		if (this.report_name === REPORT) {
			with_total(this);
			names_or_codes(this, (value) => (codes = value));
		}
		return render_datatable.apply(this, arguments);
	};

	// the unit's owner (Pemilik), a unit away from it "dititip" in Gudang, the "Cabang Pemilik" filter
	// (report_stock_common.js; before the names / codes choice, on the rows kept)
	install_owners(QueryReport, REPORT);
})();
