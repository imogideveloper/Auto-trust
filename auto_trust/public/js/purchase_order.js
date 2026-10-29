// Purchase Order laid out as the Request for Quotation (same header, items and Other Information tab, see
// request_for_quotation.js): Auto Trust Branch from the user's Employee, and its warehouse, Cost Center and
// Deliver To (also set on save, see request_for_quotation.py / purchase_order.py).
frappe.ui.form.on("Purchase Order", {
	async onload(frm) {
		if (!frm.is_new() || frm.doc.operating_unit) return;
		const branch = await frappe.xcall("auto_trust.request_for_quotation.get_user_branch");
		if (branch && !frm.doc.operating_unit) frm.set_value("operating_unit", branch);
	},
	setup(frm) {
		// no "(IDR)" after the labels: Auto Trust buys in Rupiah only (another currency still gets its code)
		const set_currency_labels = frm.set_currency_labels.bind(frm);
		frm.set_currency_labels = (fields, currency, parentfield) =>
			currency === erpnext.get_currency(frm.doc.company) ? null : set_currency_labels(fields, currency, parentfield);
		frm.set_query("purchase_type", () => ({ filters: { disabled: 0 } }));
		frm.set_query("purchase_team", () => ({ filters: { disabled: 0 } }));
		frm.set_query("deliver_to", () => ({ filters: { operation: "Receipts", disabled: 0 } }));
		frm.set_query("shipping_rule", () => ({ filters: { shipping_rule_type: "Buying", disabled: 0 } }));
		auto_trust.purchase_grid_formatters(frm, "Purchase Order Item", "rate");
	},
	// Tax Category -> Tax Template, as on the RFQ: the Tax Rule for the vendor, else the purchase template of that
	// category (ERPNext's own handler only looks for a Tax Rule)
	async tax_category(frm) {
		if (!frm.doc.tax_category) return;
		await new Promise((resolve) => frappe.after_ajax(resolve));
		const template = await frappe.xcall("auto_trust.request_for_quotation.get_tax_template", {
			company: frm.doc.company,
			tax_category: frm.doc.tax_category,
			supplier: frm.doc.supplier,
			date: frm.doc.transaction_date,
		});
		if (template && template !== frm.doc.taxes_and_charges) frm.set_value("taxes_and_charges", template);
	},
	refresh(frm) {
		auto_trust.show_when_empty(frm, [...auto_trust.PURCHASE_HEADER_FIELDS, ...auto_trust.OTHER_INFO_FIELDS, ...auto_trust.PURCHASE_TAX_FIELDS]);
		auto_trust.align_label_column(frm);
		// totals in line with the Rate column of the items / the Total column of the taxes
		auto_trust.align_totals_under_column(frm, [
			{ grid: "items", column: "rate", sections: ["sb_last_purchase"], raise_beside_footer: true },
			{ grid: "taxes", column: "total", sections: ["totals", "totals_section", "section_break_tnkm"] },
		]);
	},
	async operating_unit(frm) {
		const branch = await auto_trust.branch_defaults(frm);
		if (branch.warehouse) frm.set_value("set_warehouse", branch.warehouse);
		if (branch.receipts) frm.set_value("deliver_to", branch.receipts);
		if (!branch.cost_center) return;
		for (const row of frm.doc.items || []) {
			frappe.model.set_value(row.doctype, row.name, "cost_center", branch.cost_center);
		}
	},
});

frappe.ui.form.on("Purchase Order Item", {
	handover_datetime: auto_trust.set_scheduled_date,
	items_remove: auto_trust.set_scheduled_date,
	async items_add(frm, cdt, cdn) {
		const { cost_center } = await auto_trust.branch_defaults(frm);
		if (cost_center) frappe.model.set_value(cdt, cdn, "cost_center", cost_center);
	},
});
