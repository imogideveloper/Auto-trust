"""Back from impersonating in one click (user 2026-11-11): frappe v16 has no way back but logging out and in again.
The session remembers who started it (impersonated_by, server side), so only that user is returned to: a fresh
session of theirs, the same end time, logged in the Activity Log."""

import frappe
from frappe import _
from frappe.sessions import delete_session


@frappe.whitelist()
def stop_impersonating():
	session = frappe.local.session_obj.data.data
	original = session.get("impersonated_by")
	if not original:
		frappe.throw(_("This session is not impersonating anyone."))
	if not frappe.db.get_value("User", original, "enabled"):
		frappe.throw(_("User {0} is disabled.").format(original))
	impersonated, impersonated_sid = frappe.session.user, frappe.session.sid
	frappe.local.login_manager.login_as(original, session_end=session.session_end, audit_user=session.audit_user)
	# (the impersonated session ends: none of the user's left open behind the admin)
	delete_session(impersonated_sid, user=impersonated, reason="Impersonation ended")
	frappe.get_doc(
		{
			"doctype": "Activity Log",
			"user": original,
			"status": "Success",
			"subject": _("User {0} stopped impersonating {1}").format(original, impersonated),
			"operation": "Impersonate",
		}
	).insert(ignore_permissions=True, ignore_links=True)
