import frappe


def set_summary(doc, method=None):
	"""Where a receipt's items come from and go, for its list: their purchase orders and warehouses"""
	doc.purchase_orders = ", ".join(dict.fromkeys(row.purchase_order for row in doc.items if row.purchase_order))
	doc.warehouses = ", ".join(dict.fromkeys(row.warehouse for row in doc.items if row.warehouse))
