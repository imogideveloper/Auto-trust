import frappe

# the rows whose Cost Center follows the document's (taxes too: ERPNext books them with a Cost Center)
CHILD_TABLES = ("items", "taxes")


def branch_cost_center(branch):
	"""The Cost Center set on the Branch (Operating Unit), if any."""
	return frappe.db.get_value("Branch", branch, "cost_center") if branch else None


def source_branch(doc):
	"""The Operating Unit of the document, or for a Delivery Note / Sales Invoice, of the Sales Order
	its items come from."""
	if doc.get("operating_unit"):
		return doc.operating_unit

	order_field = "against_sales_order" if doc.doctype == "Delivery Note" else "sales_order"
	order = next((row.get(order_field) for row in doc.get("items") or [] if row.get(order_field)), None)
	return frappe.db.get_value("Sales Order", order, "operating_unit") if order else None


def set_from_branch(doc, method=None):
	"""Book the document to its branch: the Cost Center of the Operating Unit goes on the document and
	on every item and tax row, so P&L per branch picks it up. Left alone when the branch has none."""
	cost_center = branch_cost_center(source_branch(doc))
	if not cost_center:
		return

	doc.cost_center = cost_center
	for table in CHILD_TABLES:
		for row in doc.get(table) or []:
			row.cost_center = cost_center


def set_tax_cost_center(doc, method=None):
	"""Purchase Order / Invoice: the tax rows booked to the document's Cost Center (the header's, else the first
	item's), as the sales documents' (set_from_branch), not to one a tax template names; an Expense Request's
	invoice so books its PPN to the request's cost center."""
	cost_center = doc.get("cost_center") or next((row.cost_center for row in doc.get("items") or [] if row.get("cost_center")), None)
	if not cost_center:
		return
	for row in doc.get("taxes") or []:
		row.cost_center = cost_center
