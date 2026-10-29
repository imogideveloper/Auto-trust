"""The list views' search box (list_search.js): the first records matching a text in any of the searched columns,
shown under the box as one types (a click opens one)."""

import frappe

PREVIEW_LIMIT = 5


@frappe.whitelist()
def search_records(doctype: str, text: str, fields: str | list, show=None, filters=None) -> list[dict]:
	"""The PREVIEW_LIMIT latest records the user may read among the list's filters whose searched fields hold the
	text; with the fields to show of each."""
	text = (text or "").strip()
	if not text:
		return []
	meta = frappe.get_meta(doctype)
	valid = lambda name: name == "name" or meta.has_field(name)  # noqa: E731
	searched = [name for name in frappe.parse_json(fields) or [] if valid(name)]
	shown = [name for name in frappe.parse_json(show) or [] if valid(name) and name != "name"]
	if not searched:
		return []
	return frappe.get_list(
		doctype,
		filters=frappe.parse_json(filters) or [],
		or_filters=[[doctype, name, "like", f"%{text}%"] for name in searched],
		fields=list(dict.fromkeys(["name", *shown])),
		order_by="modified desc",
		limit=PREVIEW_LIMIT,
	)
