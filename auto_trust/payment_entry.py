import frappe
from frappe import _

INVOICE_DOCTYPES = ("Sales Invoice", "Purchase Invoice")


@frappe.whitelist()
def get_invoice_summary(invoices: str | list) -> list[dict]:
	"""The invoices a Payment Entry pays, for the read-only "Invoice" block of its form: date, total and
	outstanding. invoices: [[doctype, name], ...]"""
	summary = []
	for doctype, name in frappe.parse_json(invoices) or []:
		if doctype not in INVOICE_DOCTYPES or not frappe.has_permission(doctype, "read", name):
			continue
		invoice = frappe.db.get_value(
			doctype,
			name,
			["posting_date", "currency", "grand_total", "rounded_total", "outstanding_amount", "status"],
			as_dict=True,
		)
		if not invoice:
			continue
		summary.append({"doctype": doctype, "name": name, **invoice})
	return summary


CHEQUE = "Cheque"


def set_transaction_reference(doc, method=None):
	"""Cheque/Reference No & Date are asked for (shown and mandatory) only when paying by Cheque, but ERPNext
	requires them on every bank transaction: for the other modes (Wire Transfer, ...) default them to this
	entry's number and posting date."""
	if doc.docstatus != 0 or doc.mode_of_payment == CHEQUE:
		return
	bank_account = doc.paid_to if doc.payment_type == "Receive" else doc.paid_from
	if frappe.get_cached_value("Account", bank_account, "account_type") != "Bank":
		return
	doc.reference_no = doc.reference_no or doc.name
	doc.reference_date = doc.reference_date or doc.posting_date


def set_customer_no(doc, method=None):
	"""party is a Dynamic Link (Customer / Supplier / Employee ...), so fetch_from can't fill the
	No. Customer: copy it here (as Quotation does), and clear it when the party isn't a customer."""
	if doc.party_type == "Customer" and doc.party:
		doc.customer_no = frappe.db.get_value("Customer", doc.party, "customer_no")
	else:
		doc.customer_no = None


def get_dashboard_data(data):
	"""Connections tab: the invoices / orders the entry pays (its References) and what it was made from:
	imogi_finance's Expense Request (of the purchase invoice it pays, set on save), Customer Receipt and Transfer
	Application. ERPNext's own link, the Bank Transactions matched to it, left out: its Clearance Date says so."""
	data["fieldname"] = "payment_entry"
	data["non_standard_fieldnames"] = {}
	data["internal_links"] = {
		"Purchase Invoice": ["references", "reference_name"],
		"Sales Invoice": ["references", "reference_name"],
		"Purchase Order": ["references", "reference_name"],
		"Sales Order": ["references", "reference_name"],
	}
	data["transactions"] = [
		{"label": _("Invoice"), "items": ["Purchase Invoice", "Sales Invoice"]},
		{"label": _("Order"), "items": ["Purchase Order", "Sales Order"]},
	]
	meta = frappe.get_meta("Payment Entry")
	made_from = []
	for doctype, field in (
		("Expense Request", "expense_request"),
		("Customer Receipt", "customer_receipt"),
		("Transfer Application", "transfer_application"),
	):
		if meta.has_field(field):
			data["internal_links"][doctype] = field
			made_from.append(doctype)
	if made_from:
		data["transactions"].insert(0, {"label": _("Made From"), "items": made_from})
	return data
