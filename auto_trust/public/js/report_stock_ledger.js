// Stock Ledger (user, 2026-11-05: "review tablenya"): one screen read without scrolling sideways (from 1440px).
// Its columns: Tanggal (the date, its time on hover) · Barang (the item's name, its code on hover; where the names
// don't fit the screen, its code, the name on hover; a link) · Gudang (without the company's " - AT", the whole on
// hover) · Qty ± (in and out in one: +1 green / −1 red, whole numbers for whole quantities) · Saldo · Nilai ±
// (signed, whole rupiah, green / red) · Saldo Nilai · Voucher (its number, a link, its type on hover). A stock count
// (Stock Reconciliation: no in nor out) says "opname" under Qty ±. The numbers' heads right-aligned as they are.
// The report's other columns hidden (Item Name, Description, UOM, Group, Brand, rates, Project, Company ...): the
// report's "Pick Columns" shows them again. No filter row under the header. Its rarely used filters hidden
// (report_financial.js, HIDDEN_FILTERS). Column widths: report_financial.js's fit_to_content, measuring the text
// shown here (at_plain). A unit standing away from its owner branch (Item's Cabang Pemilik): its Gudang orange with
// "↔", the owner on hover; a "Cabang Pemilik" filter. Shared with Stock Ageing: report_stock_common.js.
import { esc, link, qty, rupiah, names_or_codes, warehouse_text, warehouse_html, install_owners } from "./report_stock_common";

(() => {
	const QueryReport = frappe.views.QueryReport;
	if (!QueryReport || QueryReport.prototype._auto_trust_stock_ledger) return;
	QueryReport.prototype._auto_trust_stock_ledger = true;

	const REPORT = "Stock Ledger";
	const SHOWN = [
		"date",
		"item_code",
		"warehouse",
		"in_qty",
		"qty_after_transaction",
		"stock_value_difference",
		"stock_value",
		"voucher_no",
	];
	const LABELS = {
		date: __("Tanggal"),
		item_code: __("Barang"),
		warehouse: __("Gudang"),
		in_qty: __("Qty ±"),
		qty_after_transaction: __("Saldo"),
		stock_value_difference: __("Nilai ±"),
		stock_value: __("Saldo Nilai"),
		voucher_no: __("Voucher"),
	};

	// the items by their codes, not their names: the names don't fit the screen (decided on each render)
	let codes = false;

	const NUMBERS = ["in_qty", "qty_after_transaction", "stock_value_difference", "stock_value"];

	// ('Opening' / 'Total': the report's own rows, quoted)
	const quoted = (value) => typeof value === "string" && /^'.*'$/.test(value);
	const unquote = (value) => String(value).replace(/^'|'$/g, "");

	// the text each column shows (also what its width is measured by)
	const PLAIN = {
		date: (value) => (value ? frappe.datetime.str_to_user(value).split(" ")[0] : ""),
		item_code: (value, row) => (quoted(value) ? unquote(value) : (!codes && row?.item_name) || value || ""),
		warehouse: (value, row) => warehouse_text(value, row),
		in_qty: (value, row) => {
			const n = flt(value) || flt(row?.out_qty);
			if (n) return `${n > 0 ? "+" : "−"}${qty(n)}`;
			// (a stock count sets the balance, no in nor out)
			return row?.voucher_type === "Stock Reconciliation" ? __("opname") : "";
		},
		qty_after_transaction: (value) => (value === null || value === undefined || value === "" ? "" : qty(value)),
		stock_value_difference: (value) => (flt(value) ? `${flt(value) > 0 ? "+" : "−"}${rupiah(value)}` : ""),
		stock_value: (value) => (value === null || value === undefined || value === "" ? "" : rupiah(value)),
		voucher_no: (value) => value || "",
	};

	function format(value, column, data, fallback) {
		const fieldname = column.fieldname;
		const text = PLAIN[fieldname](value, data);
		if (!text) return "";
		switch (fieldname) {
			case "date":
				return `<span title="${esc(frappe.datetime.str_to_user(value))}">${esc(text)}</span>`;
			case "item_code":
				return quoted(value) ? `<b>${esc(text)}</b>` : link("Item", value, text, text === value ? data?.item_name || value : value);
			case "warehouse":
				return warehouse_html(value, data);
			case "in_qty":
				if (!/^[+−]/.test(text))
					return `<span class="text-muted" title="${esc(__("Stock Reconciliation: saldo diset ke {0}", [qty(data?.qty_after_transaction)]))}">${esc(text)}</span>`;
				return `<span class="${text.startsWith("+") ? "text-success" : "text-danger"}">${esc(text)}</span>`;
			case "stock_value_difference":
				return `<span class="${flt(value) > 0 ? "text-success" : "text-danger"}">${esc(text)}</span>`;
			case "voucher_no":
				return data?.voucher_type ? link(data.voucher_type, value, value, __(data.voucher_type)) : fallback;
			default:
				return esc(text);
		}
	}

	function setup_settings(report) {
		const settings = report.report_settings;
		if (!settings || settings._at_stock_ledger) return;
		settings._at_stock_ledger = true;
		const formatter = settings.formatter;
		settings.formatter = function (value, row, column, data, default_formatter) {
			if (PLAIN[column.fieldname]) {
				const fallback = () => (formatter ? formatter.apply(this, arguments) : default_formatter(value, row, column, data));
				return format(value, column, data, column.fieldname === "voucher_no" ? fallback() : "");
			}
			return formatter ? formatter.apply(this, arguments) : default_formatter(value, row, column, data);
		};
		// no filter row under the header (the report's filters above say it)
		const options = settings.get_datatable_options;
		settings.get_datatable_options = function (opts) {
			opts = options ? options.call(this, opts) : opts;
			return { ...opts, inlineFilters: false };
		};
	}

	const prepare_columns = QueryReport.prototype.prepare_columns;
	QueryReport.prototype.prepare_columns = function (columns) {
		if (this.report_name !== REPORT || !Array.isArray(columns)) return prepare_columns.apply(this, arguments);
		setup_settings(this);
		const shown = SHOWN.map((fieldname) => columns.find((c) => c?.fieldname === fieldname)).filter(Boolean);
		shown.forEach((c) => {
			c.label = LABELS[c.fieldname];
			// (the numbers' heads over their numbers)
			if (NUMBERS.includes(c.fieldname)) c.align = "right";
			c.at_plain = PLAIN[c.fieldname];
			c.hidden = 0;
		});
		const rest = columns.filter((c) => !shown.includes(c)).map((c) => (typeof c === "object" ? { ...c, hidden: 1 } : c));
		return prepare_columns.call(this, [...shown, ...rest]);
	};


	const render_datatable = QueryReport.prototype.render_datatable;
	QueryReport.prototype.render_datatable = function () {
		if (this.report_name === REPORT) names_or_codes(this, (value) => (codes = value));
		return render_datatable.apply(this, arguments);
	};

	// the unit's owner: a unit away from it "dititip" in Gudang, the "Cabang Pemilik" filter (report_stock_common.js;
	// before the names / codes choice, on the rows kept)
	install_owners(QueryReport, REPORT);
})();
