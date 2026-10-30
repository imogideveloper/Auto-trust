import frappe


def set_summary(doc, method=None):
	"""What a stock count counts, for its list: the warehouses and how many items"""
	rows = doc.get("items") or []
	doc.warehouse_summary = ", ".join(dict.fromkeys(row.warehouse for row in rows if row.warehouse))
	doc.item_count = len(rows)
