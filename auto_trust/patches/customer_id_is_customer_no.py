import frappe
from frappe.model.rename_doc import rename_doc


def execute():
	"""Customers are identified by their No. Customer (unique, generated on insert, read only) instead of
	their name, which can change or repeat: Selling Settings names them through the Customer's autoname
	(field:customer_no, a property setter) and existing customers are renamed to their number, every
	document linking them following (rename_doc). Link fields still show the name (show_title_field_in_link)."""
	settings = frappe.get_single("Selling Settings")
	if settings.cust_master_name != "Auto Name":
		settings.cust_master_name = "Auto Name"
		settings.save()

	for customer in frappe.get_all("Customer", fields=["name", "customer_no"]):
		if customer.customer_no and customer.name != customer.customer_no:
			rename_doc("Customer", customer.name, customer.customer_no, force=True, show_alert=False)
