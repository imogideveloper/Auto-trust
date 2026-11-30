// Stock Analytics (user, 2026-11-05: "review tablenya"): each item's stock at the end of each period, by value or
// quantity. Opens on the current fiscal year (the site has no global year default: it opened empty). Its columns:
// Barang (the item's name, its code on hover; where the names don't fit the screen, its code; a link) · Pemilik (the
// item's Cabang Pemilik) · one column per period, headed short ("Okt 26", "Q1 26", "W5 26"): the value compact
// ("435 jt", "1,85 M", the whole on hover) or the quantity, empty when 0. Periods empty on every row (not come yet,
// or before any stock) left out; items without stock in the whole range left out unless "Tampilkan barang tanpa
// stok". Barang's head says the figures are period-end balances; the footer's quantities only in one UOM. Item Name, Group, Brand, UOM hidden (its "Pick
// Columns" shows them); no row checkboxes nor filter row: the chart shows the total per period instead of the
// ticked items. The "Cabang Pemilik" filter as the other stock reports (report_stock_common.js).
import { esc, link, qty, names_or_codes, install_owners, OWNER, owner_short } from "./report_stock_common";

(() => {
	const QueryReport = frappe.views.QueryReport;
	if (!QueryReport || QueryReport.prototype._auto_trust_stock_analytics) return;
	QueryReport.prototype._auto_trust_stock_analytics = true;

	const REPORT = "Stock Analytics";
	const SHOW_EMPTY = "at_show_empty";
	const DESCRIPTIVE = ["name", "item_name", "item_group", "brand", "uom"];
	const MONTHS = { Jan: "Jan", Feb: "Feb", Mar: "Mar", Apr: "Apr", May: "Mei", Jun: "Jun", Jul: "Jul", Aug: "Agu", Sep: "Sep", Oct: "Okt", Nov: "Nov", Dec: "Des" };

	let codes = false;
	let periods = []; // the period columns' fieldnames, in order
	let by_value = true;

	const is_period = (fieldname) => periods.includes(fieldname);
	const empty = (value) => value === null || value === undefined || value === "";
	const quoted = (value) => typeof value === "string" && /^'.*'$/.test(value);

	// 435000000 → "435 jt", 4500000 → "4,5 jt", 1850000000 → "1,85 M", 850000 → "850 rb"
	function compact(value) {
		const n = Math.abs(flt(value));
		const [unit, size] = n >= 1e9 ? ["M", 1e9] : n >= 1e6 ? ["jt", 1e6] : n >= 1e3 ? ["rb", 1e3] : ["", 1];
		const scaled = n / size;
		const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
		const text = format_number(flt(scaled, digits), null, digits).replace(/,0+$/, "").replace(/(,\d*?)0+$/, "$1");
		return `${flt(value) < 0 ? "−" : ""}${text}${unit ? ` ${unit}` : ""}`;
	}

	// "Oct 2026" → "Okt 26", "Quarter 1 2026" → "Q1 26", "Week 5 2026" → "W5 26"; else as it is (a fiscal year)
	function period_label(label) {
		let m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(label || "");
		if (m && MONTHS[m[1]]) return `${MONTHS[m[1]]} ${m[2].slice(2)}`;
		m = /^\D*?(\d+) (\d{4})$/.exec(label || "");
		if (m && /quarter/i.test(label)) return `Q${m[1]} ${m[2].slice(2)}`;
		if (m && /week/i.test(label)) return `W${m[1]} ${m[2].slice(2)}`;
		return label;
	}

	const PLAIN = {
		name: (value, row) => (quoted(value) ? value.replace(/^'|'$/g, "") : (!codes && row?.item_name) || value || ""),
		[OWNER]: (value) => owner_short(value),
	};
	const period_plain = (value) => (flt(value) ? (by_value ? compact(value) : qty(value)) : "");
	const plain_of = (fieldname) => PLAIN[fieldname] || (is_period(fieldname) ? period_plain : null);

	function format(value, column, data) {
		const fieldname = column.fieldname;
		const text = plain_of(fieldname)(value, data);
		if (!text) return "";
		if (fieldname === "name") {
			if (quoted(value) || !data) return `<b>${esc(text)}</b>`;
			return link("Item", value, text, text === value ? data.item_name || value : value);
		}
		if (fieldname === OWNER) return `<span title="${esc(value)}">${esc(text)}</span>`;
		const tip = by_value ? format_currency(value, null, 0) : `${qty(value)} ${data?.uom || ""}`.trim();
		return `<span title="${esc(tip)}">${esc(text)}</span>`;
	}

	function setup_settings(report) {
		const settings = report.report_settings;
		if (!settings || settings._at_stock_analytics) return;
		settings._at_stock_analytics = true;
		const formatter = settings.formatter;
		settings.formatter = function (value, row, column, data, default_formatter) {
			// the footer: "Total" under Barang, a quantities' total only in one UOM
			if (column.isHeader && !data) {
				if (column.fieldname === "name") return `<b>${esc(__("Total"))}</b>`;
				if (is_period(column.fieldname) && !by_value && frappe.query_report?._at_mixed_uom) return "";
			}
			if (plain_of(column.fieldname)) return format(value, column, data);
			return formatter ? formatter.apply(this, arguments) : default_formatter(value, row, column, data);
		};
		// no row checkboxes (they picked the chart's items: the chart shows the total now), no filter row
		const options = settings.get_datatable_options;
		settings.get_datatable_options = function (opts) {
			opts = options ? options.call(this, opts) : opts;
			return { ...opts, checkboxColumn: false, events: {}, inlineFilters: false };
		};
		settings.after_datatable_render = null;
	}

	// the current fiscal year as the default range; the "show items without stock" switch
	const setup_filters = QueryReport.prototype.setup_filters;
	QueryReport.prototype.setup_filters = function () {
		if (this.report_name === REPORT && Array.isArray(this.report_settings?.filters)) {
			const filters = this.report_settings.filters;
			const year = frappe.boot.current_fiscal_year;
			for (const [fieldname, i] of [["from_date", 1], ["to_date", 2]]) {
				const filter = filters.find((f) => f.fieldname === fieldname);
				if (filter && !filter.default && year?.[i]) filter.default = year[i];
			}
			if (!filters.some((f) => f.fieldname === SHOW_EMPTY))
				filters.push({ fieldname: SHOW_EMPTY, label: __("Tampilkan barang tanpa stok"), fieldtype: "Check", default: 0 });
		}
		return setup_filters.apply(this, arguments);
	};

	const prepare_columns = QueryReport.prototype.prepare_columns;
	QueryReport.prototype.prepare_columns = function (columns) {
		if (this.report_name !== REPORT || !Array.isArray(columns)) return prepare_columns.apply(this, arguments);
		setup_settings(this);
		by_value = (this.get_filter_value?.("value_quantity") || "Value") === "Value";
		const period_columns = columns.filter((c) => c?.fieldname && !DESCRIPTIVE.includes(c.fieldname));
		periods = period_columns.map((c) => c.fieldname);
		const item = columns.find((c) => c?.fieldname === "name");
		const owner = { label: __("Pemilik"), fieldname: OWNER, fieldtype: "Data" };
		const shown = [item, owner, ...period_columns].filter(Boolean);
		shown.forEach((c) => {
			// (Barang's head says what the figures are: each period's closing stock)
			const head = by_value ? __("Barang · nilai saldo akhir periode") : __("Barang · qty saldo akhir periode");
			c.label = c.fieldname === "name" ? head : c.fieldname === OWNER ? c.label : period_label(c.label);
			c.at_plain = plain_of(c.fieldname);
			c.hidden = 0;
			if (is_period(c.fieldname)) {
				c.align = "right";
				// (the datatable's footer total: whole numbers, the cells' own text)
				c.fieldtype = by_value ? "Currency" : "Float";
			}
		});
		const rest = columns.filter((c) => !shown.includes(c)).map((c) => (typeof c === "object" ? { ...c, hidden: 1 } : c));
		return prepare_columns.call(this, [...shown, ...rest]);
	};

	// the rows: their item code where the stock reports read it (owners), the report's own total row quoted (kept by
	// the owner filter, dropped by Frappe as the last row)
	const prepare_data = QueryReport.prototype.prepare_data;
	QueryReport.prototype.prepare_data = function () {
		const data = prepare_data.apply(this, arguments);
		if (this.report_name === REPORT && Array.isArray(data)) {
			data.forEach((row, i) => {
				if (!row || typeof row !== "object") return;
				const total = this.raw_data?.add_total_row && i === data.length - 1;
				if (total) row.name = `'${__("Total")}'`;
				else row.item_code = row.name;
			});
			chart_of_totals(this, data);
		}
		return data;
	};

	// the chart (drawn before the table): the total per period with stock, instead of the ticked items
	function chart_of_totals(report, data) {
		const chart = report.raw_data?.chart;
		if (!chart?.data) return;
		const items = data.filter((row) => row && !quoted(row.name));
		const columns = (report.columns || []).filter((c) => is_period(c.fieldname) && items.some((row) => flt(row[c.fieldname])));
		chart.data.labels = columns.map((c) => c.label);
		chart.data.datasets = [{ name: __("Total"), values: columns.map((c) => items.reduce((sum, row) => sum + flt(row[c.fieldname]), 0)) }];
		chart.tooltipOptions = { formatTooltipY: (value) => (by_value ? format_currency(value, null, 0) : qty(value)) };
	}

	const has_stock = (row) => periods.some((fieldname) => flt(row?.[fieldname]));

	// before drawing: items without stock out (unless asked), the periods empty on every row left out
	function shape(report) {
		const data = report.data;
		if (!Array.isArray(data)) return;
		if (!report.get_filter_value?.(SHOW_EMPTY)) {
			// (in place: the rows' owners are loaded for this very array)
			for (let i = data.length - 1; i >= 0; i--) if (!quoted(data[i]?.name) && !has_stock(data[i])) data.splice(i, 1);
		}
		const items = data.filter((row) => !quoted(row?.name));
		const kept = periods.filter((fieldname) => items.some((row) => !empty(row[fieldname]) && flt(row[fieldname])));
		for (const column of report.columns || []) {
			if (is_period(column.fieldname)) column.hidden = kept.includes(column.fieldname) ? 0 : 1;
		}
		// (a total of quantities only in one UOM)
		report._at_mixed_uom = new Set(items.map((row) => row.uom).filter(Boolean)).size > 1;
	}

	const render_datatable = QueryReport.prototype.render_datatable;
	QueryReport.prototype.render_datatable = function () {
		if (this.report_name === REPORT) {
			shape(this);
			names_or_codes(this, (value) => (codes = value));
		}
		return render_datatable.apply(this, arguments);
	};

	// the "Cabang Pemilik" filter and the rows' owners (before the shaping above, on the rows kept)
	install_owners(QueryReport, REPORT);
})();
