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


@frappe.whitelist()
def get_minimum_wage(branch=None, ump_region=None):
	"""The minimum wage an Employee's BPJS is based on, for the note under the form's Upah Minimum (user 2026-12-04,
	as the boss's form: "Upah minimum berlaku (dari Branch Surabaya) · UMK ... · Rp ..."): the employee's own UMP
	Region, else their Branch's (imogi_payroll fills it in from the Branch on save), else imogi_payroll's default
	region. {source: "employee" | "branch" | "default" | None, region, year, amount}."""
	if not frappe.db.exists("DocType", "Imogi Payroll UMP Region"):
		return {"source": None}
	branch_region = branch and frappe.get_meta("Branch").has_field("ump_region") and frappe.db.get_value("Branch", branch, "ump_region")
	region, source = ump_region, "employee"
	if not region and branch_region:
		region, source = branch_region, "branch"
	if not region and frappe.get_meta("Imogi Payroll Settings").has_field("default_ump_region"):
		region, source = frappe.db.get_single_value("Imogi Payroll Settings", "default_ump_region"), "default"
	if not region:
		return {"source": None}
	if source == "employee" and region == branch_region:
		source = "branch"  # (the same as the branch's: shown as from the branch)
	year = frappe.utils.getdate().year
	rows = frappe.get_all("Imogi Payroll UMP Year", filters={"parent": region, "parenttype": "Imogi Payroll UMP Region",
		"year": ["<=", year]}, fields=["year", "amount"], order_by="year desc", limit=1)
	return {"source": source, "region": region, "year": rows[0].year if rows else None,
		"amount": rows[0].amount if rows else None}


def ter_category(tax_status):
	"""The PPh 21 TER category (A / B / C) of a PTKP status, from imogi_payroll's own mapping (Imogi Payroll Settings'
	TER Mapping Table, what the payslip's TER rate is read by); None without one."""
	if not tax_status or not frappe.db.exists("DocType", "Imogi Payroll TER Mapping Table"):
		return None
	return frappe.db.get_value("Imogi Payroll TER Mapping Table",
		{"parenttype": "Imogi Payroll Settings", "tax_status": tax_status}, "ter_code")


@frappe.whitelist()
def get_ter_category(tax_status=None):
	return ter_category(tax_status)


def set_ter_category(doc, method=None):
	"""Kategori TER beside Tax Status (PTKP), as the boss's form (user 2026-12-04): kept as the mapping says."""
	if frappe.get_meta("Employee").has_field("at_ter_category"):
		doc.at_ter_category = ter_category(doc.get("tax_status"))
