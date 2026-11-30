// Taxes and Charges come from the Sales Order (also enforced on save, see sales_invoice.py)
const SALES_ORDER_TAX_FIELDS = ["tax_category", "taxes_and_charges", "shipping_rule", "taxes"];

frappe.ui.form.on("Sales Invoice", {
	setup(frm) {
		auto_trust.sales_grid_formatters(frm, "Sales Invoice Item");
		// items come from the Sales Order / Delivery Note (Get Items From), not typed in: no Add row /
		// Add multiple (Download / Upload are hidden in auto_trust.bundle.css)
		frm.set_df_property("items", "cannot_add_rows", 1);
	},
	refresh(frm) {
		// More Info: one label column for all its sections (their inputs in line; auto_trust.bundle.css)
		auto_trust.align_label_column(frm, { per_tab: true });
		// read-only, so hidden while empty unless told otherwise
		// (No. Customer, from the customer: shown before one is chosen too)
		auto_trust.show_when_empty(frm, ["customer_no", "sales_order", ...auto_trust.selling.TAX_FIELDS]);
		if (frm.doc.docstatus === 0) set_sales_order(frm);
		lock_taxes(frm);
	},
	sales_order: lock_taxes,
	is_return: lock_taxes,
	// Payment Due Date follows the Payment Terms while they are set (it is read-only then); clearing
	// them clears their schedule too, and the date can be typed in (ERPNext rebuilds a one-row
	// schedule from it on save)
	payment_terms_template(frm) {
		if (!frm.doc.payment_terms_template && frm.doc.payment_schedule?.length) {
			frm.clear_table("payment_schedule");
			frm.refresh_field("payment_schedule");
		}
	},
	onload(frm) {
		// ERPNext refills the Payment Schedule when Payment Terms / Posting Date change, but leaves
		// Payment Due Date alone until the invoice is saved (set_due_date). Its refill always ends with
		// update_payment_schedule_grid_labels, so follow the schedule from there.
		const cscript = frm.cscript;
		if (cscript.update_payment_schedule_grid_labels && !cscript._at_due_date_sync) {
			const update_labels = cscript.update_payment_schedule_grid_labels;
			cscript.update_payment_schedule_grid_labels = function (...args) {
				const result = update_labels.apply(this, args);
				sync_due_date(frm);
				return result;
			};
			cscript._at_due_date_sync = true;
		}
	},
});

frappe.ui.form.on("Payment Schedule", {
	due_date: sync_due_date,
	payment_schedule_remove: sync_due_date,
});

// Payment Due Date = the last due date in the Payment Schedule (as the server sets it on save). Set
// directly, not with set_value, so that ERPNext's due_date handler doesn't offer to clear the terms.
function sync_due_date(frm) {
	const due_dates = (frm.doc.payment_schedule || []).map((row) => row.due_date).filter(Boolean).sort();
	const due_date = due_dates[due_dates.length - 1];
	if (due_date && due_date !== frm.doc.due_date) {
		frm.doc.due_date = due_date;
		frm.dirty();
		frm.refresh_field("due_date");
	}
}

frappe.ui.form.on("Sales Invoice Item", {
	sales_order: set_sales_order,
	items_remove: set_sales_order,
});

// Sales Order = the Sales Order(s) the items come from, shown right away (also set on save, see sales_invoice.py).
function set_sales_order(frm) {
	const orders = [...new Set((frm.doc.items || []).map((row) => row.sales_order).filter(Boolean))];
	const value = orders.join(", ") || null;
	if ((frm.doc.sales_order || null) !== value) frm.set_value("sales_order", value);
}

function lock_taxes(frm) {
	const from_order = Boolean(frm.doc.sales_order) && !frm.doc.is_return;
	for (const fieldname of SALES_ORDER_TAX_FIELDS) {
		frm.set_df_property(fieldname, "read_only", from_order ? 1 : 0);
	}
}

frappe.ui.form.on("Sales Invoice", {
	refresh(frm) {
		// Total Paid (virtual, see the custom field): a foreign currency's code in its label like the other totals
		if (frm.fields_dict.total_paid) frm.set_currency_labels(["total_paid"], frm.doc.currency);
	},
});
