"""A form's connections in the order they began (form_smart_buttons.js): for each connected doctype the creation of
its first document linked to this one, found as Frappe counts them (frappe.desk.notifications: the dashboard's
fieldname, its non-standard ones and dynamic links; an internal link by its names)."""

import frappe
from frappe.desk.notifications import get_dynamic_link_filters


@frappe.whitelist()
def get_first_dates(doctype: str, name: str, linked: str | list | None = None) -> dict:
	"""{connected doctype: when its first document linked to this one was made}"""
	doc = frappe.get_doc(doctype, name)
	doc.check_permission("read")
	links = doc.meta.get_dashboard_data()
	out = {}
	for link_doctype, names in (frappe.parse_json(linked) or {}).items():
		try:
			if names:
				filters = {"name": ["in", names]}
			else:
				fieldname = links.get("non_standard_fieldnames", {}).get(link_doctype, links.get("fieldname"))
				filters = {fieldname: name}
				filters.update(get_dynamic_link_filters(link_doctype, links, fieldname) or {})
			first = frappe.get_all(link_doctype, filters=filters, pluck="creation", order_by="creation asc", limit=1)
			if first:
				out[link_doctype] = first[0]
		except Exception:
			# not readable / not countable this way: left at the end
			continue
	return out
