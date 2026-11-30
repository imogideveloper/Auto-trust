# Purpose of Travel: how many Travel Requests and Vehicle Logs (their Keperluan, at_purpose, user 2026-11-09) use each
# purpose (user, 2026-11-09: the list shows which purposes are used, so the unused ones can be cleaned up). Kept in
# the custom fields at_request_count / at_vehicle_log_count, counted again whenever one of them is saved, submitted,
# cancelled or deleted (its old purpose too, when changed). Cancelled ones don't count.
import frappe

# {doctype: (its purpose field, the count field on Purpose of Travel)}
USERS = {
	"Travel Request": ("purpose_of_travel", "at_request_count"),
	"Vehicle Log": ("at_purpose", "at_vehicle_log_count"),
}


def refresh(purposes):
	for purpose in {p for p in purposes if p}:
		if not frappe.db.exists("Purpose of Travel", purpose):
			continue
		counts = {
			count_field: frappe.db.count(doctype, {field: purpose, "docstatus": ["<", 2]})
			for doctype, (field, count_field) in USERS.items()
		}
		frappe.db.set_value("Purpose of Travel", purpose, counts, update_modified=False)


def refresh_of_request(doc, method=None):
	field = USERS[doc.doctype][0]
	before = doc.get_doc_before_save()
	refresh([doc.get(field), before.get(field) if before else None])


def refresh_all():
	refresh(frappe.get_all("Purpose of Travel", pluck="name"))
