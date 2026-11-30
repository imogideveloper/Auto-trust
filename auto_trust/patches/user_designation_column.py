"""Jabatan (at_designation) filled for the users there are (user_info.py); kept up to date afterwards by the hooks."""

import frappe

from auto_trust.user_info import designation_of


def execute():
	if not frappe.db.has_column("User", "at_designation"):
		return
	for user in frappe.get_all("User", pluck="name"):
		frappe.db.set_value("User", user, "at_designation", designation_of(user), update_modified=False)
