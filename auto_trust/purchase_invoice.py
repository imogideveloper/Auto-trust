import frappe

# the purchase details a Purchase Invoice takes from its Purchase Order (as the order took them from its RFQ)
PURCHASE_DETAILS = ("purchase_type", "vendor_reference", "unit_kinto", "operating_unit")


def set_purchase_details(doc, method=None):
	"""Purchase Type, Vendor Reference, Unit Kinto and Auto Trust Branch from the invoice's Purchase Order, when
	not set yet: ERPNext's own mapping copies them straight from the order, not through a Purchase Receipt."""
	if doc.get("purchase_type"):
		return
	order = next((row.purchase_order for row in doc.get("items") or [] if row.get("purchase_order")), None)
	if not order:
		return
	details = frappe.db.get_value("Purchase Order", order, PURCHASE_DETAILS, as_dict=True) or {}
	for field in PURCHASE_DETAILS:
		if not doc.get(field) and details.get(field):
			doc.set(field, details[field])


def set_purchase_orders(doc, method=None):
	"""The orders the invoice bills, for its list's Sumber column (an invoice without an Expense Request)"""
	doc.purchase_orders = ", ".join(dict.fromkeys(row.purchase_order for row in doc.get("items") or [] if row.get("purchase_order")))
