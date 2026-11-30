"""Payroll Entry list (user, 2026-11-09): each payroll's totals and how far it has gone, kept on it (at_gross, at_net,
at_stage) for its list (payroll_entry_list.js), its group totals and filters.

Stages: Draft (not submitted) → Slip Dibuat (salary slips made, not all submitted) → Slip Disubmit (every slip
submitted, the accrual journal made: waiting for the transfer) → Dibayar (a Bank / Cash Entry for it submitted) ·
Cancelled. Totals: the gross / net pay of its slips (not cancelled). Worked out again as its slips are made, submitted,
cancelled or deleted and as its Bank Entry is submitted or cancelled (HRMS sets its own flags with db_set: no hooks)."""

import frappe
from frappe.utils import flt


def stage_of(name, docstatus):
	if docstatus == 2:
		return "Cancelled"
	if docstatus == 0:
		return "Draft"
	slips = frappe.get_all("Salary Slip", filters={"payroll_entry": name, "docstatus": ["<", 2]}, pluck="docstatus")
	if not slips:
		return "Draft"
	if any(s == 0 for s in slips):
		return "Slip Dibuat"
	je, jea = frappe.qb.DocType("Journal Entry"), frappe.qb.DocType("Journal Entry Account")
	paid = (
		frappe.qb.from_(je)
		.inner_join(jea)
		.on(je.name == jea.parent)
		.select(je.name)
		.where(
			je.voucher_type.isin(["Bank Entry", "Cash Entry"])
			& (je.docstatus == 1)
			& (jea.reference_type == "Payroll Entry")
			& (jea.reference_name == name)
		)
		.limit(1)
	).run()
	return "Dibayar" if paid else "Slip Disubmit"


def refresh(name):
	if not name or not frappe.db.exists("Payroll Entry", name):
		return
	docstatus = frappe.db.get_value("Payroll Entry", name, "docstatus")
	totals = frappe.db.sql(
		"""select coalesce(sum(gross_pay), 0), coalesce(sum(net_pay), 0) from `tabSalary Slip`
		where payroll_entry = %s and docstatus < 2""",
		name,
	)[0]
	frappe.db.set_value(
		"Payroll Entry",
		name,
		{"at_gross": flt(totals[0]), "at_net": flt(totals[1]), "at_stage": stage_of(name, docstatus)},
		update_modified=False,
	)


def refresh_of_payroll_entry(doc, method=None):
	refresh(doc.name)


def refresh_of_salary_slip(doc, method=None):
	refresh(doc.get("payroll_entry"))


def refresh_of_journal_entry(doc, method=None):
	for name in {row.reference_name for row in doc.accounts if row.reference_type == "Payroll Entry"}:
		refresh(name)


def refresh_all():
	for name in frappe.get_all("Payroll Entry", pluck="name"):
		refresh(name)
