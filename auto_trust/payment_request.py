import frappe

PARTY_NAME_FIELD = {"Customer": "customer_name", "Supplier": "supplier_name", "Employee": "employee_name"}
# a request without a party (ERPNext's Outward one, from a Purchase Invoice / Order): the name its document holds
REFERENCE_NAME_FIELD = {
	"Purchase Invoice": "supplier_name",
	"Purchase Order": "supplier_name",
	"Sales Invoice": "customer_name",
	"Sales Order": "customer_name",
}


def set_party_name(doc, method=None):
	"""The party's name on the request (its list's Party Name column): ERPNext fills it only for a customer, a
	request made from a Purchase Invoice / Order showed no one"""
	if doc.party_name:
		return
	if doc.party and doc.party_type in PARTY_NAME_FIELD:
		doc.party_name = frappe.db.get_value(doc.party_type, doc.party, PARTY_NAME_FIELD[doc.party_type])
	elif doc.reference_doctype in REFERENCE_NAME_FIELD and doc.reference_name:
		doc.party_name = frappe.db.get_value(
			doc.reference_doctype, doc.reference_name, REFERENCE_NAME_FIELD[doc.reference_doctype]
		)


def set_transaction_date(doc, method=None):
	"""The request's date (its list's Date column): ERPNext leaves it empty, the day it is made"""
	if not doc.transaction_date:
		doc.transaction_date = frappe.utils.getdate(doc.creation) if doc.creation else frappe.utils.today()
