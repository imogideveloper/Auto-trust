import frappe

from auto_trust.sales_order import car_values


def execute():
	"""Fill No. Polisi and Car Name (set on save since, see set_car_fields) on the existing invoices, submitted
	ones included, for the list view."""
	for name in frappe.get_all("Sales Invoice", pluck="name"):
		codes = frappe.get_all(
			"Sales Invoice Item", filters={"parent": name}, pluck="item_code", order_by="idx"
		)
		frappe.db.set_value(
			"Sales Invoice",
			name,
			{
				"license_plate": car_values(codes, "license_plate"),
				"item_description": car_values(codes, "item_name"),
			},
			update_modified=False,
		)
