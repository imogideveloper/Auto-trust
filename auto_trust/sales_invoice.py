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


def items_summary(doc) -> str | None:
	"""What an invoice is for, in one line for its list (sales_invoice_list.js, "Unit / Item"): its first line, a car as
	"D 1277 ABC · Mitsubishi Xpander" (its plate and its Vehicle Model; its full name on hover from item_description),
	else the item's name; "+2" when more items follow."""
	from auto_trust.sales_order import car_values

	rows = [row for row in doc.get("items") or [] if row.item_code]
	if not rows:
		return None
	first = rows[0]
	name = (first.item_name or first.item_code or "").strip()
	plate = car_values([first.item_code], "license_plate")
	if plate:
		model = frappe.db.get_value("Item", first.item_code, "vehicle_model")
		if model:
			name = model
		elif name.startswith(plate):
			name = name[len(plate) :].strip()
		name = f"{plate} · {name}" if name else plate
	others = len({row.item_code for row in rows[1:]} - {first.item_code})
	return (f"{name} +{others}" if others else name)[:140]


def set_items_summary(doc, method=None):
	doc.items_summary = items_summary(doc)


def refresh_items_summary():
	for name in frappe.get_all("Sales Invoice", pluck="name"):
		doc = frappe.get_doc("Sales Invoice", name)
		frappe.db.set_value("Sales Invoice", name, "items_summary", items_summary(doc), update_modified=False)
