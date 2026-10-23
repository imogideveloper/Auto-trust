import secrets

import frappe
from frappe import _
from frappe.utils import getdate

MAX_ATTEMPTS = 20


def set_customer_no(doc, method=None):
	"""Assign a unique customer number: 2-digit year + 8 random digits (e.g. 2604817263)."""
	if doc.get("customer_no") and not _is_taken(doc.customer_no):
		return

	year = getdate().strftime("%y")
	for _attempt in range(MAX_ATTEMPTS):
		customer_no = f"{year}{secrets.randbelow(10**8):08d}"
		if not _is_taken(customer_no):
			doc.customer_no = customer_no
			return

	frappe.throw(_("Could not generate a unique Customer No. Please try again."))


def _is_taken(customer_no):
	return frappe.db.exists("Customer", {"customer_no": customer_no})
