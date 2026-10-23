import re

import frappe
from frappe import _


def validate_identity_numbers(doc, method=None):
	"""NIK (KTP): 16 digits. NPWP: 15 digits (old format, may be written 01.234.567.8-901.000) or 16 digits
	(the NIK-based format since 2024); stored as typed."""
	if doc.get("nik"):
		doc.nik = doc.nik.strip()
		if not re.fullmatch(r"\d{16}", doc.nik):
			frappe.throw(_("NIK must be 16 digits"), title=_("Invalid NIK"))
	if doc.get("npwp"):
		doc.npwp = doc.npwp.strip()
		digits = re.sub(r"[.\-\s]", "", doc.npwp)
		if not re.fullmatch(r"\d{15}|\d{16}", digits):
			frappe.throw(_("NPWP must be 15 or 16 digits"), title=_("Invalid NPWP"))
