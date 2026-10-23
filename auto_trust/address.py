import frappe


def set_address_title(doc, method=None):
	"""Address Title is hidden while the address is linked (Address Type tells addresses apart): fill it
	with the linked record's title, e.g. the customer's name, before naming. Frappe's own fallback runs
	before the link titles are set and takes the link name, which for a Customer is its number."""
	if doc.address_title or not doc.links:
		return
	link = doc.links[0]
	if link.link_doctype and link.link_name:
		doc.address_title = (
			frappe.get_cached_doc(link.link_doctype, link.link_name).get_title() or link.link_name
		)


@frappe.whitelist()
def get_regions(country: str) -> dict:
	"""The State / Province and City / Town choices of a country for the address pickers
	(address_pickers.js): {"provinces": [name, ...], "cities": {province: [name, ...]}}."""
	provinces = frappe.get_all(
		"Province", filters={"country": country}, pluck="name", order_by="province_name asc"
	)
	cities = {}
	if provinces:
		for city in frappe.get_all(
			"City", filters={"province": ["in", provinces]}, fields=["name", "province"], order_by="city_name asc"
		):
			cities.setdefault(city.province, []).append(city.name)
	return {"provinces": provinces, "cities": cities}
