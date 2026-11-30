import frappe
from frappe.utils import flt


def execute():
	"""Total Struk on the logs made before it: their litres × price (insert-only: a total already typed is kept)"""
	for log in frappe.get_all("Vehicle Log", fields=["name", "fuel_qty", "price", "at_fuel_total"]):
		if not flt(log.at_fuel_total) and flt(log.fuel_qty) and flt(log.price):
			frappe.db.set_value("Vehicle Log", log.name, "at_fuel_total", flt(log.fuel_qty) * flt(log.price), update_modified=False)
