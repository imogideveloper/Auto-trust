import frappe
from frappe import _

SALES_DESIGNATIONS = ("Sales Representative",)


def salesperson_filters():
	return {"designation": ["in", SALES_DESIGNATIONS], "status": "Active"}


def validate_salesperson(doc, method=None):
	"""Only active employees with a sales designation may be set as Salesperson."""
	if not doc.get("salesperson"):
		return

	if not frappe.db.exists("Employee", {"name": doc.salesperson, **salesperson_filters()}):
		frappe.throw(
			_("Salesperson {0} must be an active employee with designation {1}.").format(
				frappe.bold(doc.salesperson), ", ".join(SALES_DESIGNATIONS)
			),
			title=_("Invalid Salesperson"),
		)


def sync_operating_unit(doc, method=None):
	"""Keep the read-only copy shown in the More Info tab in step with the main field."""
	doc.operating_unit_display = doc.get("operating_unit")


def set_item_delivery_dates(doc, method=None):
	"""Items' Delivery Date is hidden on the form: take it from the order's Delivery Date,
	falling back to the order date, so ERPNext's delivery date validation passes."""
	if not doc.get("delivery_date"):
		doc.delivery_date = doc.transaction_date

	for item in doc.get("items"):
		if not item.delivery_date:
			item.delivery_date = doc.delivery_date


def car_values(item_codes, field):
	"""field of the car items among item_codes, joined in order and without repeats."""
	codes = [code for code in dict.fromkeys(item_codes) if code]
	if not codes:
		return None
	values = dict(
		frappe.get_all("Item", filters={"name": ["in", codes], "is_car": 1}, fields=["name", field], as_list=True)
	)
	return ", ".join(dict.fromkeys(values[code] for code in codes if values.get(code))) or None


def set_car_fields(doc, method=None):
	"""No. Polisi and Car Name of the car(s) on the order / invoice, for the list view."""
	codes = [row.item_code for row in doc.get("items") or []]
	doc.license_plate = car_values(codes, "license_plate")
	doc.item_description = car_values(codes, "item_name")


def clear_channel(doc, method=None):
	"""Channel only for a B2B order (shown only then, see the custom field): dropped when the Sales Type is another."""
	if doc.get("sales_type") != "B2B" and doc.get("sales_channel"):
		doc.sales_channel = None
