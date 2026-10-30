import frappe
from frappe.utils import flt


def set_suppliers(doc, method=None):
	"""Each line's supplier, its name and its bank / account number (the Supplier's Bank Details: Bank Account holds
	the company's own only): a Payment Request from a Purchase Invoice / Order has no party, the order's line none
	either; fetch_from fills a line only in the form"""
	for row in doc.references:
		if not row.supplier and row.reference_doctype in ("Purchase Invoice", "Purchase Order") and row.reference_name:
			row.supplier = frappe.db.get_value(row.reference_doctype, row.reference_name, "supplier")
		if row.supplier and not (row.supplier_name and row.supplier_bank and row.supplier_bank_account_no):
			row.supplier_name, row.supplier_bank, row.supplier_bank_account_no = frappe.db.get_value(
				"Supplier", row.supplier, ["supplier_name", "bank", "bank_account_no"]
			)


def set_company(doc, method=None):
	"""The company (hidden: one company): the From Account's, else the default"""
	if not doc.company:
		doc.company = (
			doc.company_bank_account and frappe.db.get_value("Bank Account", doc.company_bank_account, "company")
		) or frappe.defaults.get_user_default("Company") or frappe.db.get_single_value("Global Defaults", "default_company")


def set_totals(doc, method=None):
	"""What the order transfers: its total, how many transfers and to whom (its list's columns)"""
	doc.total_amount = sum(flt(row.amount) for row in doc.references)
	doc.transfer_count = len(doc.references)
	names = [row.supplier_name or row.supplier for row in doc.references if row.supplier_name or row.supplier]
	doc.supplier_names = ", ".join(dict.fromkeys(names))


def set_to_pay(doc, method=None):
	"""A submitted order waits for its payment (a Journal Entry per supplier, Create Journal Entries)"""
	doc.payment_status = "To Pay"


def update_payment_status(doc, method=None):
	"""A Journal Entry / Payment Entry of a Payment Order submitted or cancelled: the order Paid once every line is
	paid by a submitted one, Partly Paid when some are"""
	if not doc.get("payment_order"):
		return
	order = frappe.get_doc("Payment Order", doc.payment_order)
	if order.docstatus != 1:
		return
	# the invoices paid by the order's submitted journal / payment entries
	paid = set(
		frappe.db.sql_list(
			"""select jea.reference_name from `tabJournal Entry Account` jea
			join `tabJournal Entry` je on je.name = jea.parent
			where je.payment_order = %(order)s and je.docstatus = 1 and jea.reference_name is not null
			union
			select per.reference_name from `tabPayment Entry Reference` per
			join `tabPayment Entry` pe on pe.name = per.parent
			where pe.payment_order = %(order)s and pe.docstatus = 1""",
			{"order": order.name},
		)
	)
	lines = [row.reference_name for row in order.references]
	done = sum(1 for name in lines if name in paid)
	status = "Paid" if lines and done == len(lines) else "Partly Paid" if done else "To Pay"
	order.db_set("payment_status", status, update_modified=False)
