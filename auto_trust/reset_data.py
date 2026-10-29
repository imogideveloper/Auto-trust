"""Reset Data: delete the transactions of chosen categories (sales, purchases, stock, accounting, expenses &
tax, HR), never the masters, to start a simulation over. For the Administrator user, from the red button on every
screen (public/js/reset_data.js); off when the site config has "disable_reset_data": 1.

A backup (database and files) is made first and copied out of the site's backup folder (Frappe purges that
one after a day). Then,
category by category in a fixed order (what uses a document goes before it), each submitted document is
cancelled and every document deleted, with its ledger entries (GL, stock, payment ledger). A document that
fails is skipped and reported; the rest goes on.
"""

import os
import shutil

import frappe
from frappe import _
from frappe.utils import now_datetime

STATUS_KEY = "auto_trust_reset_data_status"

# category -> its doctypes, in deletion order (filters narrow a doctype shared by categories); the categories
# are processed in this order too, whatever is chosen
CATEGORIES = {
	"sales": {
		"label": "Sales",
		"doctypes": [
			("Payment Entry", {"party_type": "Customer"}),
			("Sales Invoice", None),
			("Delivery Note", None),
			("Sales Order", None),
			("Quotation", None),
			("Opportunity", None),
		],
	},
	"stock": {
		"label": "Stock",
		"doctypes": [
			("Landed Cost Voucher", None),
			("Stock Entry", None),
			("Stock Reconciliation", None),
		],
	},
	"purchase": {
		"label": "Purchase",
		"doctypes": [
			("Payment Entry", {"party_type": "Supplier"}),
			("Purchase Invoice", None),
			("Purchase Receipt", None),
			("Purchase Order", None),
			("Supplier Quotation", None),
			("Request for Quotation", None),
			("Material Request", None),
		],
	},
	"expense_tax": {
		"label": "Expense & Tax",
		"doctypes": [
			# an applied budget request is cancelled with its budget revised back
			("Budget Reclass Request", None),
			("Additional Budget Request", None),
			# a posted voucher's Journal Entry is cancelled with it
			("Administrative Payment Voucher", None),
			("Expense Request", None),
			("Tax Invoice OCR Upload", None),
		],
	},
	"accounting": {
		"label": "Accounting",
		"doctypes": [
			("Payment Entry", {"party_type": ("not in", ("Customer", "Supplier"))}),
			("Journal Entry", None),
			("Period Closing Voucher", None),
		],
	},
	"hr": {
		"label": "HR & Attendance",
		"doctypes": [
			("Salary Slip", None),
			("Payroll Entry", None),
			("Expense Claim", None),
			("Employee Advance", None),
			("Leave Application", None),
			("Employee Checkin", None),
			("Attendance", None),
			("Shift Assignment", None),
		],
	},
}


# (user, 2026-10-29) the Administrator user only, not every System Manager
USER = "Administrator"


def check_allowed():
	if frappe.conf.get("disable_reset_data"):
		frappe.throw(_("Reset Data is turned off on this site."))
	if frappe.session.user != USER:
		frappe.throw(_("Only the Administrator can reset data."), frappe.PermissionError)


def enabled_for_user():
	"""For the boot (the button shows): the Administrator, on a site where it is on."""
	return not frappe.conf.get("disable_reset_data") and frappe.session.user == USER


def boot_session(bootinfo):
	bootinfo.auto_trust_reset_data = enabled_for_user()


def documents(doctype, filters):
	if not frappe.db.table_exists(doctype):
		return []
	if filters:
		filters = {f: v for f, v in filters.items() if frappe.get_meta(doctype).has_field(f)}
	return frappe.get_all(doctype, filters=filters or {}, pluck="name", order_by="creation desc")


@frappe.whitelist()
def preview() -> dict:
	"""Per category: its label and the number of documents of each doctype (those with any)."""
	check_allowed()
	out = {}
	for key, category in CATEGORIES.items():
		counts = []
		for doctype, filters in category["doctypes"]:
			count = len(documents(doctype, filters))
			if count:
				counts.append({"doctype": doctype, "label": _(doctype), "count": count})
		out[key] = {"label": _(category["label"]), "counts": counts, "total": sum(c["count"] for c in counts)}
	return {"categories": out, "status": get_status()}


@frappe.whitelist()
def reset(categories: str | list, confirm: str) -> dict:
	"""Start the reset of these categories in the background (confirm: the word RESET)."""
	check_allowed()
	if (confirm or "").strip() != "RESET":
		frappe.throw(_("Type RESET to confirm."))
	categories = frappe.parse_json(categories) if isinstance(categories, str) else categories
	categories = [key for key in CATEGORIES if key in (categories or [])]
	if not categories:
		frappe.throw(_("Choose at least one category."))
	if (get_status() or {}).get("state") == "running":
		frappe.throw(_("A reset is running already."))
	set_status({"state": "running", "step": _("Starting"), "user": frappe.session.user, "started": str(now_datetime())})
	frappe.enqueue(
		"auto_trust.reset_data.run",
		queue="long",
		timeout=3600,
		job_id=f"auto_trust_reset_data::{frappe.local.site}",
		deduplicate=True,
		categories=categories,
		user=frappe.session.user,
	)
	return get_status()


@frappe.whitelist()
def status() -> dict | None:
	check_allowed()
	return get_status()


def get_status():
	return frappe.cache.get_value(STATUS_KEY)


def set_status(value):
	frappe.cache.set_value(STATUS_KEY, value, expires_in_sec=24 * 3600)


def run(categories, user):
	"""The background job: backup, then cancel and delete category by category."""
	frappe.set_user(user)
	deleted, failed = {}, []
	setting = frappe.db.get_single_value("Accounts Settings", "delete_linked_ledger_entries")
	try:
		set_status({"state": "running", "step": _("Backing up"), "user": user})
		backup = make_backup()
		# the ledger entries of a deleted transaction go with it
		frappe.db.set_single_value("Accounts Settings", "delete_linked_ledger_entries", 1)
		frappe.db.commit()
		for key in categories:
			for doctype, filters in CATEGORIES[key]["doctypes"]:
				names = documents(doctype, filters)
				for i, name in enumerate(names, 1):
					set_status({"state": "running", "step": f"{_(doctype)} {i}/{len(names)}", "user": user, "backup": backup})
					error = delete_document(doctype, name)
					if error:
						failed.append({"doctype": doctype, "name": name, "error": error})
					else:
						deleted[doctype] = deleted.get(doctype, 0) + 1
				frappe.db.commit()
		set_status({"state": "done", "deleted": deleted, "failed": failed[:50], "failed_count": len(failed),
			"backup": backup, "user": user, "finished": str(now_datetime())})
	except Exception as e:
		frappe.db.rollback()
		frappe.log_error(title="Reset Data")
		set_status({"state": "error", "error": str(e)[:300], "deleted": deleted, "user": user})
	finally:
		frappe.db.set_single_value("Accounts Settings", "delete_linked_ledger_entries", setting)
		frappe.db.commit()


def delete_document(doctype, name):
	"""Cancel (when submitted) and delete one document; the error text when it fails, the rest kept."""
	try:
		frappe.db.savepoint("reset_doc")
		doc = frappe.get_doc(doctype, name)
		if doc.docstatus == 1:
			# the documents made from it (later in the order) may be in a category not chosen: cancel anyway
			doc.flags.ignore_links = True
			doc.cancel()
		frappe.delete_doc(doctype, name, force=True, ignore_permissions=True)
	except Exception as e:
		frappe.db.rollback(save_point="reset_doc")
		frappe.clear_messages()
		return str(e)[:200]


def make_backup():
	"""A backup of the database and the files (a deleted transaction takes its attachments with it), copied to
	~/backups/<site>/before_reset_data_<time>/ (outside the site's own backup folder); that folder."""
	from frappe.utils.backups import new_backup

	backup = new_backup(ignore_files=False, force=True)
	site = frappe.local.site.replace(".local", "").replace(".", "-")
	folder = os.path.expanduser(os.path.join("~", "backups", site, f"before_reset_data_{now_datetime():%Y%m%d_%H%M%S}"))
	os.makedirs(folder, exist_ok=True)
	for path in (backup.backup_path_db, backup.backup_path_files, backup.backup_path_private_files):
		if path and os.path.exists(path):
			shutil.copy2(path, folder)
	return folder
