frappe.ui.form.on("Request for Quotation", {
	// Auto Trust Branch: the logged-in user's Employee branch (also set on save, see request_for_quotation.py)
	async onload(frm) {
		if (!frm.is_new() || frm.doc.operating_unit) return;
		const branch = await frappe.xcall("auto_trust.request_for_quotation.get_user_branch");
		if (branch && !frm.doc.operating_unit) frm.set_value("operating_unit", branch);
	},
	refresh(frm) {
		// one Purchase Order per RFQ: none made yet (see make_purchase_order)
		if (frm.doc.docstatus === 1 && !frm.doc.__onload?.purchase_order) {
			frm.add_custom_button(
				__("Purchase Order"),
				() =>
					frappe.model.open_mapped_doc({
						method: "auto_trust.request_for_quotation.make_purchase_order",
						frm,
					}),
				__("Create")
			);
			frm.page.set_inner_btn_group_as_primary(__("Create"));
		}
		// one label column for the header sections, so every section's inputs start at the same x
		auto_trust.show_when_empty(frm, [...auto_trust.PURCHASE_HEADER_FIELDS, ...auto_trust.OTHER_INFO_FIELDS, ...auto_trust.PURCHASE_TAX_FIELDS, "tax_invoice", "total", "ppn_amount"]);
		// the PPN shows the taxes (as the Expense Request's totals): no Total Taxes and Charges, which ERPNext shows
		auto_trust.force_display(frm, { total_taxes_and_charges: false, advance_paid: false });
		auto_trust.align_label_column(frm);
		// the totals in one tinted block under the taxes, in line with their Total column, as the Expense Request's /
		// Purchase Invoice's: Total (DPP), PPN, PPN Rounding, Grand Total
		auto_trust.align_totals_under_column(frm, [{ grid: "taxes", column: "total", sections: ["rfq_totals_section"], block: true }]);
	},
	setup(frm) {
		// Auto Trust goes from the RFQ straight to the Purchase Order: no Supplier Quotation (ERPNext adds its
		// Create button on refresh, so it is skipped as it is added)
		const add_custom_button = frm.add_custom_button.bind(frm);
		frm.add_custom_button = function (label, click, group) {
			if (label === __("Supplier Quotation") && group === __("Create")) return null;
			return add_custom_button(label, click, group);
		};
		frm.set_query("purchase_type", () => ({ filters: { disabled: 0 } }));
		// the handover's day in the Items grid (its time is when the line was made, not planned)
		const handover = frappe.meta.get_docfield("Request for Quotation Item", "handover_datetime", frm.doc.name);
		if (handover)
			handover.formatter = (value) => (value ? frappe.datetime.str_to_user(String(value).slice(0, 10)) : "");
		frm.set_query("purchase_team", () => ({ filters: { disabled: 0 } }));
		frm.set_query("deliver_to", () => ({ filters: { operation: "Receipts", disabled: 0 } }));
		// the chosen vendor's addresses only
		frm.set_query("vendor_address", () => ({
			query: "frappe.contacts.doctype.address.address.address_query",
			filters: { link_doctype: "Supplier", link_name: frm.doc.purchase_vendor || "" },
		}));
	},
	// Target Warehouse (hidden) and the items' Cost Center: the branch's (also set on save, see
	// request_for_quotation.py)
	async operating_unit(frm) {
		const branch = await auto_trust.branch_defaults(frm);
		if (branch.warehouse) frm.set_value("set_warehouse", branch.warehouse);
		if (branch.receipts) frm.set_value("deliver_to", branch.receipts);
		if (!branch.cost_center) return;
		for (const row of frm.doc.items || []) {
			frappe.model.set_value(row.doctype, row.name, "cost_center", branch.cost_center);
		}
	},
	// Vendor (purchase_vendor, not ERPNext's own hidden `vendor`, which it overwrites with each supplier
	// while printing / emailing): its primary address. The (hidden) Suppliers table the RFQ is sent to
	// follows it on save, see set_suppliers_from_vendor in request_for_quotation.py.
	async purchase_vendor(frm) {
		const vendor = frm.doc.purchase_vendor;
		if (!vendor) {
			frm.set_value("vendor_address", null);
			return;
		}
		const address = await frappe.xcall("frappe.contacts.doctype.address.address.get_default_address", {
			doctype: "Supplier",
			name: vendor,
		});
		frm.set_value("vendor_address", address || null);
	},
});

frappe.ui.form.on("Request for Quotation Item", {
	// Rate (expected_rate; ERPNext resets its own `rate` here, an RFQ having no price list) = the item's buying
	// price (Item Price on Buying Settings' price list, see get_buying_rate), when the item is picked or its
	// UOM changes; also filled on save for rows still without one
	item_code: set_buying_rate,
	uom: set_buying_rate,
	handover_datetime: auto_trust.set_scheduled_date,
	// a new row takes the branch's Cost Center right away
	async items_add(frm, cdt, cdn) {
		const { cost_center } = await auto_trust.branch_defaults(frm);
		if (cost_center) frappe.model.set_value(cdt, cdn, "cost_center", cost_center);
	},
});

async function set_buying_rate(frm, cdt, cdn) {
	const row = locals[cdt][cdn];
	if (!row.item_code) return;
	const rate = await frappe.xcall("auto_trust.request_for_quotation.get_buying_rate", {
		item_code: row.item_code,
		uom: row.uom,
		supplier: frm.doc.purchase_vendor,
		date: frm.doc.transaction_date,
	});
	// another item / UOM: the previous rate no longer applies
	frappe.model.set_value(cdt, cdn, "expected_rate", rate || 0);
}

// Taxes and Charges (as the Purchase Order's): Total = Qty x Rate (expected_rate), each tax row's amount and
// running total, Grand Total. Replaces ERPNext's calculation on the RFQ, which works from the items' `rate`
// (always 0 here); also run on save (calculate_taxes in request_for_quotation.py).
function calculate_rfq_taxes(frm) {
	const doc = frm.doc;
	if (doc.docstatus !== 0) return; // submitted: as saved
	const net_total = (doc.items || []).reduce((sum, row) => sum + flt(row.qty) * flt(row.expected_rate), 0);
	let running = net_total;
	const amounts = [];
	for (const row of doc.taxes || []) {
		let amount;
		let base = net_total;
		if (row.charge_type === "On Net Total") {
			amount = (net_total * flt(row.rate)) / 100;
		} else if (["On Previous Row Amount", "On Previous Row Total"].includes(row.charge_type) && row.row_id) {
			const i = cint(row.row_id) - 1;
			base = row.charge_type === "On Previous Row Amount" ? amounts[i] : flt(doc.taxes[i]?.total);
			amount = (flt(base) * flt(row.rate)) / 100;
		} else {
			amount = flt(row.tax_amount);
		}
		amount = flt(amount, precision("tax_amount", row));
		amounts.push(amount);
		const counted = row.category === "Valuation" ? 0 : amount;
		running += row.add_deduct_tax === "Deduct" ? -counted : counted;
		Object.assign(row, {
			net_amount: row.charge_type === "Actual" ? 0 : base,
			base_net_amount: row.charge_type === "Actual" ? 0 : base,
			tax_amount: amount,
			base_tax_amount: amount,
			tax_amount_after_discount_amount: amount,
			base_tax_amount_after_discount_amount: amount,
			total: running,
			base_total: running,
		});
	}
	// the PPN (the taxes added on the total), to check the tax invoice against (imogi_finance tax_invoice_tab.js),
	// and its PPN Rounding: the tax invoice's PPN less it, within Max PPN Rounding, in the Grand Total (as the
	// server's set_ppn_rounding)
	const ppn_amount = (doc.taxes || []).reduce(
		(sum, row, i) => sum + (row.add_deduct_tax !== "Deduct" && row.charge_type !== "Actual" && row.category !== "Valuation" ? amounts[i] : 0),
		0
	);
	const difference = ppn_amount && doc.tax_invoice && flt(doc.fp_ppn) ? flt(flt(doc.fp_ppn) - ppn_amount, precision("grand_total", doc)) : 0;
	const cap = flt(frm._max_ppn_rounding);
	const ppn_rounding = difference && (!cap || Math.abs(difference) <= cap) ? difference : 0;
	running += ppn_rounding;
	Object.assign(doc, { total: net_total, total_taxes_and_charges: running - ppn_rounding - net_total, grand_total: running, ppn_amount, ppn_rounding });
	// Rounded Total as on the Purchase Order (ERPNext's set_rounded_total)
	if (cint(doc.disable_rounded_total)) {
		Object.assign(doc, { rounded_total: 0, rounding_adjustment: 0 });
	} else {
		const rounded = round_based_on_smallest_currency_fraction(
			running,
			doc.currency || erpnext.get_currency(doc.company),
			precision("rounded_total")
		);
		Object.assign(doc, { rounded_total: rounded, rounding_adjustment: flt(rounded - running, precision("rounding_adjustment")) });
	}
	frm.refresh_fields(["taxes", "total", "total_taxes_and_charges", "ppn_rounding", "grand_total", "rounded_total", "rounding_adjustment"]);
	// PPN Rounding shown with a value (depends_on)
	frm.layout?.refresh_dependency();
	// the tax invoice's check follows the PPN (set here, no field event)
	frm.script_manager.trigger("ppn_amount");
}

if (erpnext.buying?.RequestforQuotationController) {
	erpnext.buying.RequestforQuotationController.prototype.calculate_taxes_and_totals = function () {
		calculate_rfq_taxes(this.frm);
	};
}

frappe.ui.form.on("Request for Quotation", {
	// Max PPN Rounding (Tax Invoice OCR Settings): a larger difference is no rounding
	async setup(frm) {
		frm._max_ppn_rounding = await frappe.db.get_single_value("Tax Invoice OCR Settings", "max_ppn_rounding").catch(() => 0);
	},
	// the tax invoice's PPN chosen / read: its rounding
	fp_ppn: calculate_rfq_taxes,
	tax_invoice: calculate_rfq_taxes,
	taxes_remove: calculate_rfq_taxes,
	disable_rounded_total: calculate_rfq_taxes,
	refresh: calculate_rfq_taxes,
});
frappe.ui.form.on("Request for Quotation Item", {
	qty: calculate_rfq_taxes,
	expected_rate: calculate_rfq_taxes,
	items_remove(frm) {
		calculate_rfq_taxes(frm);
		auto_trust.set_scheduled_date(frm);
	},
});
frappe.ui.form.on("Purchase Taxes and Charges", {
	charge_type(frm) {
		if (frm.doctype === "Request for Quotation") calculate_rfq_taxes(frm);
	},
	add_deduct_tax(frm) {
		if (frm.doctype === "Request for Quotation") calculate_rfq_taxes(frm);
	},
	category(frm) {
		if (frm.doctype === "Request for Quotation") calculate_rfq_taxes(frm);
	},
});

// Tax Category / Shipping Rule as on a Sales Order, from the Vendor (ERPNext's handlers read `supplier`,
// unused on an RFQ, and the items' `rate`, always 0 here); also applied on save (calculate_taxes in
// request_for_quotation.py)
if (erpnext.buying?.RequestforQuotationController) {
	Object.assign(erpnext.buying.RequestforQuotationController.prototype, {
		async tax_category() {
			const frm = this.frm;
			const template = await frappe.xcall("auto_trust.request_for_quotation.get_tax_template", {
				company: frm.doc.company,
				tax_category: frm.doc.tax_category,
				supplier: frm.doc.purchase_vendor,
				date: frm.doc.transaction_date,
			});
			if (template && template !== frm.doc.taxes_and_charges) frm.set_value("taxes_and_charges", template);
		},
		async shipping_rule() {
			const frm = this.frm;
			calculate_rfq_taxes(frm);
			const { row, accounts } = await frappe.xcall("auto_trust.request_for_quotation.get_shipping_rows", {
				shipping_rule: frm.doc.shipping_rule,
				net_total: frm.doc.total,
			});
			frm.doc.taxes = (frm.doc.taxes || []).filter(
				(r) => !(r.charge_type === "Actual" && accounts.includes(r.account_head))
			);
			frm.doc.taxes.forEach((r, i) => (r.idx = i + 1));
			if (row) frm.add_child("taxes", row);
			calculate_rfq_taxes(frm);
		},
	});
}

frappe.ui.form.on("Request for Quotation", {
	setup(frm) {
		frm.set_query("shipping_rule", () => ({ filters: { shipping_rule_type: "Buying", disabled: 0 } }));
	},
});
