import json

import frappe
from frappe import _
from frappe.contacts.doctype.address.address import get_address_display

from hrms.hr.doctype.employee_checkin.employee_checkin import CheckinRadiusExceededError
from hrms.hr.utils import get_distance_between_coordinates


def has_point(doc):
	return bool(doc.get("latitude") or doc.get("longitude"))


def set_location(doc, method=None):
	"""Branch: the address shown in full, and the check-in point (latitude / longitude) and the map kept in
	step: a point placed on the map fills the coordinates, typed coordinates move the map's marker."""
	doc.address_display = get_address_display(doc.branch_address) if doc.get("branch_address") else None
	point = point_on_map(doc.get("geolocation"))
	if point and not has_point(doc):
		doc.longitude, doc.latitude = point
	if has_point(doc):
		doc.geolocation = json.dumps(
			{
				"type": "FeatureCollection",
				"features": [
					{
						"type": "Feature",
						"properties": {},
						"geometry": {"type": "Point", "coordinates": [doc.longitude, doc.latitude]},
					}
				],
			}
		)
	else:
		doc.geolocation = None


def point_on_map(geolocation):
	"""[longitude, latitude] of the first point (marker) on a Geolocation field's GeoJSON, or None."""
	try:
		features = json.loads(geolocation or "{}").get("features") or []
	except ValueError:
		return None
	for feature in features:
		geometry = feature.get("geometry") or {}
		if geometry.get("type") == "Point" and len(geometry.get("coordinates") or []) == 2:
			return geometry["coordinates"]
	return None


def sync_shift_location(doc, method=None):
	"""Each branch with a check-in point has a Shift Location (HRMS) of the same name holding it, which Shift
	Assignments of the branch's employees get (see set_shift_location). Without a point the radius goes to 0
	(HRMS then checks nothing)."""
	name = doc.get("shift_location") or (doc.name if frappe.db.exists("Shift Location", doc.name) else None)
	if not name and not has_point(doc):
		return
	location = frappe.get_doc("Shift Location", name) if name else frappe.new_doc("Shift Location")
	if not name:
		location.location_name = doc.name
	location.latitude = doc.latitude
	location.longitude = doc.longitude
	location.checkin_radius = doc.checkin_radius if has_point(doc) else 0
	location.flags.ignore_permissions = True
	location.save()
	if doc.get("shift_location") != location.name:
		doc.db_set("shift_location", location.name)


def branch_location(employee):
	branch = frappe.db.get_value("Employee", employee, "branch")
	return frappe.db.get_value("Branch", branch, "shift_location") if branch else None


def set_shift_location(doc, method=None):
	"""Shift Assignment: the Shift Location of the employee's branch when none is chosen."""
	if not doc.get("shift_location") and doc.get("employee"):
		doc.shift_location = branch_location(doc.employee)


def validate_checkin_location(doc, method=None):
	"""Employee Checkin: HRMS checks the distance to the Shift Location of the employee's shift assignment; an
	employee without one (no shift assigned, or one without a location) is checked against the branch's
	check-in point instead."""
	if not frappe.db.get_single_value("HR Settings", "allow_geolocation_tracking"):
		return
	if not (doc.latitude or doc.longitude):
		return
	assigned = frappe.get_all(
		"Shift Assignment",
		filters={
			"employee": doc.employee,
			"shift_type": doc.shift,
			"start_date": ["<=", doc.time],
			"shift_location": ["is", "set"],
			"docstatus": 1,
			"status": "Active",
		},
		or_filters=[["end_date", ">=", doc.time], ["end_date", "is", "not set"]],
		limit=1,
	)
	if doc.shift and assigned:
		return
	location = branch_location(doc.employee)
	if not location:
		return
	radius, latitude, longitude = frappe.db.get_value(
		"Shift Location", location, ["checkin_radius", "latitude", "longitude"]
	)
	if not radius or radius <= 0:
		return
	distance = get_distance_between_coordinates(latitude, longitude, doc.latitude, doc.longitude)
	if distance > radius:
		frappe.throw(
			_("You must be within {0} meters of your branch to check in (you are {1} meters away).").format(
				radius, int(distance)
			),
			exc=CheckinRadiusExceededError,
		)
