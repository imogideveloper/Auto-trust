import frappe


def set_summary(doc, method=None):
	"""What a pick list picks, for its list: the items' codes, the warehouses they are picked from and what they are
	picked for (the material requests / sales orders, else the customer)"""
	rows = doc.get("locations") or []
	doc.item_summary = ", ".join(dict.fromkeys(row.item_code for row in rows if row.item_code))
	doc.warehouse_summary = ", ".join(dict.fromkeys(row.warehouse for row in rows if row.warehouse))
	sources = [row.material_request or row.sales_order for row in rows if row.material_request or row.sales_order]
	if doc.material_request:
		sources.insert(0, doc.material_request)
	doc.reference_summary = ", ".join(dict.fromkeys(sources)) or doc.customer_name or None
