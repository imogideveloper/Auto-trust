# Copyright (c) 2026, Auto Trust and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt, fmt_money


class IncentiveRate(Document):
	"""Incentive of the team preparing a unit for resale (QC, repair, detailing...), per Job Title (Designation):
	a fixed Rate (Rp) per unit, or a Rate (%) of a basis set when the incentive is calculated. (Not the Purchase
	Commission Rate: that is of the team finding the units.)"""

	def validate(self):
		if self.rate_type == "Percentage":
			self.rate = 0
			if not flt(self.rate_percentage):
				frappe.throw(_("Fill Rate (%)"))
			if flt(self.rate_percentage) > 100:
				frappe.throw(_("Rate (%) must not be more than 100%"))
			self.rate_display = f"{flt(self.rate_percentage):g}%".replace(".", ",")
		else:
			self.rate_percentage = 0
			if not flt(self.rate):
				frappe.throw(_("Fill Rate (Rp)"))
			self.rate_display = fmt_money(self.rate, precision=0, currency=frappe.db.get_default("currency"))


def incentive_for(job_title, basis=0):
	"""The incentive of a Job Title: {"rate", "rate_percentage", "incentive"} (a Rate (%) being of the basis);
	None when the job title has no enabled rate."""
	if not job_title:
		return None
	row = frappe.db.get_value(
		"Incentive Rate", {"name": job_title, "disabled": 0}, ["rate", "rate_percentage"], as_dict=True
	)
	if not row:
		return None
	incentive = flt(row.rate) if flt(row.rate) else flt(basis) * flt(row.rate_percentage) / 100
	return frappe._dict(rate=flt(row.rate), rate_percentage=flt(row.rate_percentage), incentive=incentive)
