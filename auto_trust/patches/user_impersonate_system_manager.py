"""System Manager may impersonate users (user 2026-11-11: imogi.indonesia, the only System Manager besides
Administrator, checks a user's desk - branches, menus, access - through the User form's Impersonate button).
Run once: unchecking it later in Role Permissions Manager stays."""

import frappe
from frappe.permissions import add_permission, update_permission_property


def execute():
	if not frappe.db.exists("Custom DocPerm", {"parent": "User", "role": "System Manager", "permlevel": 0}):
		add_permission("User", "System Manager", 0)
	update_permission_property("User", "System Manager", 0, "impersonate", 1)
