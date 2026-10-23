import frappe


def execute():
	"""Check-in from the phone (Frappe HR) with the location: HRMS then requires the coordinates and checks the
	distance to the shift's / branch's check-in point."""
	frappe.db.set_single_value("HR Settings", "allow_geolocation_tracking", 1)
