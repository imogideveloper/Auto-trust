import frappe


def execute():
	"""A B2B Sales Order's channels to start with (user, 2026-10-28): created where missing, never overwritten (more
	are added in Sales Channel)."""
	frappe.reload_doc("auto_trust", "doctype", "sales_channel")
	for name in ("Showroom", "Lelang"):
		if not frappe.db.exists("Sales Channel", name):
			frappe.get_doc({"doctype": "Sales Channel", "sales_channel_name": name}).insert(ignore_permissions=True)
