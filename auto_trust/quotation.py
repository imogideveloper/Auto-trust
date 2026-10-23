import frappe


def set_customer_no(doc, method=None):
	"""party_name is a Dynamic Link (Customer / Lead / Prospect), so fetch_from can't fill the
	Customer No.: copy it here, and clear it when the quotation isn't for a customer."""
	if doc.quotation_to == "Customer" and doc.party_name:
		doc.customer_no = frappe.db.get_value("Customer", doc.party_name, "customer_no")
	else:
		doc.customer_no = None


def calculate_commission(doc, method=None):
	"""ERPNext computes the commission (Amount Eligible / Total Commission) and the Sales Team shares only
	for Sales Order, Delivery Note and Sales Invoice; the quotation has the same fields, so compute them too."""
	doc.calculate_commission()
	doc.calculate_contribution()
