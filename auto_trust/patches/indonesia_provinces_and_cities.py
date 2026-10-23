import json

import frappe


def execute():
	"""Province / City masters for the address pickers (address_pickers.js): Indonesia's 38 provinces and
	514 regencies / cities (Kemendagri codes, from wilayah.id), from data/indonesia_regions.json.
	Records already there (also edited ones) are left as they are."""
	path = frappe.get_app_path("auto_trust", "data", "indonesia_regions.json")
	with open(path) as f:
		data = json.load(f)

	for province in data["provinces"]:
		if not frappe.db.exists("Province", province["name"]):
			frappe.get_doc(
				doctype="Province", province_name=province["name"], country=data["country"], code=province["code"]
			).insert(ignore_permissions=True)
		for city in province["cities"]:
			if not frappe.db.exists("City", city["name"]):
				frappe.get_doc(
					doctype="City", city_name=city["name"], province=province["name"], code=city["code"]
				).insert(ignore_permissions=True)
