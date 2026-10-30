import frappe
from frappe.utils import flt


def set_summary(doc, method=None):
	"""What an unreconciliation undoes, for its form's header and its list: the company (hidden) and the payment's
	party and date from the payment, the invoices it is unlinked from and their total"""
	if doc.voucher_type and doc.voucher_no:
		if doc.voucher_type == "Payment Entry":
			company, party_name, date = frappe.db.get_value(
				"Payment Entry", doc.voucher_no, ["company", "party_name", "posting_date"]
			)
		else:
			company, date = frappe.db.get_value(doc.voucher_type, doc.voucher_no, ["company", "posting_date"])
			party_name = None
		doc.company = doc.company or company
		doc.payment_date = date
		row = next((row for row in doc.allocations if row.party), None)
		doc.party_name = party_name or (row and party_name_of(row.party_type, row.party))
	doc.total_amount = sum(flt(row.allocated_amount) for row in doc.allocations)
	doc.invoices = ", ".join(dict.fromkeys(row.reference_name for row in doc.allocations if row.reference_name))


def party_name_of(party_type, party):
	field = {"Customer": "customer_name", "Supplier": "supplier_name", "Employee": "employee_name"}.get(party_type)
	return frappe.db.get_value(party_type, party, field) if field else party
