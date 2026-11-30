"""User list columns (user 2026-11-11 "kolom jabatan dan kolom role"): Jabatan, their Employee's Designation
(at_designation, hidden on the form, kept up to date: User validate, Employee on_update), and Role, their Role Profile
(frappe's own role_profile_name, kept in sync by frappe for the list: shown there by a Property Setter)."""

import frappe


def designation_of(user):
	if not user or user in ("Administrator", "Guest"):
		return None
	return frappe.db.get_value("Employee", {"user_id": user}, "designation", order_by="status asc, modified desc")


def user_validate(doc, method=None):
	"""(User validate) Jabatan from their Employee."""
	doc.at_designation = designation_of(doc.name)


def employee_changed(doc, method=None):
	"""(Employee on_update) its user's (and its former user's) Jabatan, without saving the User."""
	before = doc.get_doc_before_save()
	for user in {doc.user_id, before.user_id if before else None}:
		if user and frappe.db.exists("User", user):
			value = designation_of(user)
			if frappe.db.get_value("User", user, "at_designation") != value:
				frappe.db.set_value("User", user, "at_designation", value, update_modified=False)
