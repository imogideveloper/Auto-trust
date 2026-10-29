"""A list view's saved views ("Favorites", list_favorites.js): its filters, Group By levels and sort under a name,
the user's own or shared with every user. Read and written here (List Favorite is System Manager only)."""

import json

import frappe
from frappe import _


@frappe.whitelist()
def get_favorites(doctype: str) -> list:
	frappe.has_permission(doctype, "read", throw=True)
	user = frappe.session.user
	rows = frappe.get_all(
		"List Favorite",
		filters={"reference_doctype": doctype},
		fields=["name", "label", "for_user", "owner", "state"],
		order_by="label asc",
	)
	manager = "System Manager" in frappe.get_roles()
	return [
		{
			"name": row.name,
			"label": row.label,
			"shared": not row.for_user,
			"state": json.loads(row.state or "{}"),
			"can_delete": row.owner == user or row.for_user == user or manager,
		}
		for row in rows
		if not row.for_user or row.for_user == user
	]


@frappe.whitelist()
def save_favorite(doctype: str, label: str, state: str, shared: int = 0) -> dict:
	frappe.has_permission(doctype, "read", throw=True)
	label = (label or "").strip()
	if not label:
		frappe.throw(_("Give the favorite a name."))
	user = frappe.session.user
	for_user = None if int(shared or 0) else user
	existing = frappe.db.get_value(
		"List Favorite", {"reference_doctype": doctype, "label": label, "for_user": for_user or ("is", "not set")}, "name"
	)
	doc = frappe.get_doc("List Favorite", existing) if existing else frappe.new_doc("List Favorite")
	if existing and doc.owner != user and "System Manager" not in frappe.get_roles():
		frappe.throw(_("A shared favorite {0} exists already.").format(frappe.bold(label)))
	doc.update({"label": label, "reference_doctype": doctype, "for_user": for_user, "state": json.dumps(json.loads(state))})
	doc.flags.ignore_permissions = True
	doc.save()
	return {"name": doc.name}


@frappe.whitelist()
def delete_favorite(name: str) -> None:
	doc = frappe.get_doc("List Favorite", name)
	user = frappe.session.user
	if not (doc.owner == user or doc.for_user == user or "System Manager" in frappe.get_roles()):
		frappe.throw(_("Only who saved it can delete this favorite."), frappe.PermissionError)
	frappe.delete_doc("List Favorite", name, ignore_permissions=True)
