import frappe
from frappe import _

# the Taxes and Charges section, taken from the Sales Order
TAX_FIELDS = ("tax_category", "taxes_and_charges", "shipping_rule")


def sales_orders(doc):
	"""The Sales Orders the items were invoiced against, in item order."""
	return list(dict.fromkeys(row.sales_order for row in doc.get("items") or [] if row.sales_order))


def set_sales_order(doc, method=None):
	"""Sales Order = the Sales Order(s) the items were invoiced against; an empty Sales Type is taken
	from the first of them (the Sales Order -> Sales Invoice mapping copies it already)."""
	orders = sales_orders(doc)
	doc.sales_order = ", ".join(orders) or None
	if orders and not doc.get("sales_type"):
		doc.sales_type = frappe.db.get_value("Sales Order", orders[0], "sales_type")


def set_taxes_from_sales_order(doc, method=None):
	"""An invoice for Sales Order items gets that order's taxes and charges (template, tax category,
	shipping rule and the tax rows); they can't be edited on the invoice. Items from several orders
	must share the same taxes."""
	orders = sales_orders(doc)
	if doc.docstatus != 0 or doc.get("is_return") or not orders:
		return

	source = frappe.get_doc("Sales Order", orders[0])
	signature = lambda so: (tuple(so.get(f) for f in TAX_FIELDS), [tax_row(t) for t in so.get("taxes")])
	for name in orders[1:]:
		if signature(frappe.get_doc("Sales Order", name)) != signature(source):
			frappe.throw(
				_("Sales Orders {0} have different taxes and charges; invoice them separately.").format(
					", ".join(frappe.bold(o) for o in orders)
				),
				title=_("Different Taxes"),
			)

	for field in TAX_FIELDS:
		doc.set(field, source.get(field))
	doc.set("taxes", [tax_row(t) for t in source.get("taxes")])
	doc.calculate_taxes_and_totals()


def tax_row(tax):
	"""A tax row's own settings (amounts are recalculated for the invoice)."""
	return {
		field: tax.get(field)
		for field in (
			"charge_type",
			"row_id",
			"account_head",
			"description",
			"included_in_print_rate",
			"included_in_paid_amount",
			"cost_center",
			"rate",
			"account_currency",
			"set_by_item_tax_template",
			"dont_recompute_tax",
		)
	} | ({"tax_amount": tax.tax_amount} if tax.charge_type == "Actual" else {})
