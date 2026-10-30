import frappe


def default_source_warehouse():
	"""The user's default warehouse, falling back to Stock Settings' default warehouse."""
	return frappe.defaults.get_user_default("Warehouse") or frappe.db.get_single_value("Stock Settings", "default_warehouse")


def set_default_source_warehouse(doc, method=None):
	"""A new Delivery Note without a Set Source Warehouse (one made from a Sales Order already brings
	the order's) gets the default one, so it never has to be picked by hand."""
	if doc.is_new() and not doc.get("set_warehouse"):
		doc.set_warehouse = default_source_warehouse()


def default_operation_type(warehouse, is_return=False):
	"""The enabled Operation Type of the warehouse for deliveries (or returns)."""
	if not warehouse:
		return None
	operation = "Returns" if is_return else "Delivery Orders"
	return frappe.db.get_value("Operation Type", {"warehouse": warehouse, "operation": operation, "disabled": 0})


def set_default_operation_type(doc, method=None):
	if not doc.get("operation_type"):
		doc.operation_type = default_operation_type(doc.get("set_warehouse"), doc.get("is_return"))


def set_source_document(doc, method=None):
	"""Source Document = the Sales Order(s) the items were delivered against."""
	orders = dict.fromkeys(row.against_sales_order for row in doc.get("items") or [] if row.against_sales_order)
	doc.source_document = ", ".join(orders) or None


def set_effective_date(doc, method=None):
	"""Effective Date = when the goods actually went out: the submit time, unless Edit Posting Date is
	ticked, in which case the date the user entered is kept (like ERPNext does for the posting date)."""
	if not doc.get("set_posting_time") or not doc.get("effective_date"):
		doc.db_set("effective_date", frappe.utils.now_datetime())


@frappe.whitelist()
def get_default_operation_type(warehouse=None, is_return=0):
	return default_operation_type(warehouse, frappe.utils.cint(is_return))


def set_item_summary(doc, method=None):
	"""The delivered items' codes (a car's plate) for the list: the first, the others on hover"""
	doc.item_summary = ", ".join(dict.fromkeys(row.item_code for row in doc.get("items") or [] if row.item_code))
