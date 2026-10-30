// Payment Reconciliation at Auto Trust: under the Invoices the total outstanding, under the Payments their total
// (what there is to reconcile); "Get Unreconciled Entries" as "Ambil Data"; the two tables' numbers without
// their "ACC-" and amounts in whole rupiahs, so each column shows whole at half the page (auto_trust.bundle.css)
frappe.ui.form.on("Payment Reconciliation", {
	refresh(frm) {
		set_totals(frm);
		// after ERPNext's refresh has made its buttons
		setTimeout(() => frm.custom_buttons[__("Get Unreconciled Entries")]?.text(__("Ambil Data")), 0);
	},
});

// the two tables' cells: a number's link shown without "ACC-" (its link whole), an amount in whole rupiahs
(() => {
	if (frappe.format._auto_trust_reconciliation) return;
	const SHORT = {
		"Payment Reconciliation Invoice": { number: "invoice_number", amount: "outstanding_amount" },
		"Payment Reconciliation Payment": { number: "reference_name", amount: "amount" },
	};
	const format = frappe.format;
	frappe.format = function (value, df, options, doc) {
		const fields = SHORT[df?.parent];
		if (fields && df.fieldname === fields.amount && value != null && value !== "") {
			return `<div style="text-align: right">${format_currency(value, doc?.currency, 0)}</div>`;
		}
		const html = format.apply(this, arguments);
		return fields && df.fieldname === fields.number && typeof html === "string" ? html.replace(/>ACC-/g, ">") : html;
	};
	frappe.format._auto_trust_reconciliation = true;
})();

frappe.ui.form.on("Payment Reconciliation Invoice", { invoices_remove: set_totals });
frappe.ui.form.on("Payment Reconciliation Payment", { payments_remove: set_totals });

// set on the (unsaved, single) document itself, not by set_value: nothing to trigger
function set_totals(frm) {
	const sum = (rows, field) => (rows || []).reduce((total, row) => total + flt(row[field]), 0);
	frm.doc.total_outstanding = sum(frm.doc.invoices, "outstanding_amount");
	frm.doc.total_payments = sum(frm.doc.payments, "amount");
	frm.refresh_fields(["total_outstanding", "total_payments"]);
}
