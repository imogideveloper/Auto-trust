// Payment Order at Auto Trust: one label column for the form; the Total Transfer under the lines in line with
// their Amount column, on a tinted block
frappe.ui.form.on("Payment Order", {
	refresh(frm) {
		auto_trust.align_label_column(frm);
		auto_trust.align_totals_under_column(frm, [
			{ grid: "references", column: "amount", sections: ["totals_section"], raise_beside_footer: true, block: true },
		]);
	},
});

// a Payment Request by its number without the "ACC-" (as in its list): the order's lines show it whole
(() => {
	const formatter = frappe.form.link_formatters["Payment Request"];
	frappe.form.link_formatters["Payment Request"] = function (value, doc, df) {
		const shown = formatter ? formatter(value, doc, df) : value;
		return typeof shown === "string" ? shown.replace(/^ACC-/, "") : shown;
	};
})();
