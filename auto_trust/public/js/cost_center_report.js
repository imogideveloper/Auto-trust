// Cost Center report view (user 2026-11-11): its ID column shows the branch code (the Cost Center Number, e.g. 101)
// for a cost center that has one, not its name "101 - Kelapa Gading - AT" (its name and parent stay in their own
// columns); a link to it all the same. Cost centers without a number keep their name.
(() => {
	const ReportView = frappe.views?.ReportView;
	if (!ReportView || ReportView.prototype._at_cost_center_code) return;
	ReportView.prototype._at_cost_center_code = true;
	const build_column = ReportView.prototype.build_column;
	ReportView.prototype.build_column = function (c) {
		const column = build_column.call(this, c);
		if (this.doctype !== "Cost Center" || !column || c[0] !== "name" || (c[1] && c[1] !== "Cost Center")) return column;
		const format = column.format;
		column.format = (value, row, col, data) => {
			const doc = Array.isArray(row)
				? row.reduce((acc, cell) => {
						if (cell.column?.docfield) acc[cell.column.docfield.fieldname] = cell.content;
						return acc;
				  }, {})
				: row || {};
			const number = doc.cost_center_number ?? frappe.get_doc("Cost Center", value)?.cost_center_number;
			if (!number) return format(value, row, col, data);
			return `<a href="/app/cost-center/${encodeURIComponent(value)}" title="${frappe.utils.escape_html(value)}">${frappe.utils.escape_html(number)}</a>`;
		};
		return column;
	};
})();
