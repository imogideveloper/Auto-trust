# Copyright (c) 2026, Auto Trust and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt, fmt_money

# Based On -> the tier columns: start, end
BASIS_FIELDS = {
	"Amount": ("amount_start", "amount_end"),
	"Target Achievement": ("target_start", "target_end"),
}


class PurchaseCommissionRate(Document):
	"""Commission of a Job Title (Designation) in tiers, by the purchase amount (Rp) or by the target achieved
	(%) (Based On): Start to End (empty: no upper limit), each paying a fixed Rate (Rp) or a Rate (%) of the
	amount."""

	def validate(self):
		start, end = BASIS_FIELDS[self.based_on or "Amount"]
		self.rates.sort(key=lambda row: flt(row.get(start)))
		previous = None
		for i, row in enumerate(self.rates, start=1):
			row.idx = i
			# the columns of the other basis are not used
			for field in {f for pair in BASIS_FIELDS.values() for f in pair} - {start, end}:
				row.set(field, 0)
			if flt(row.get(end)) and flt(row.get(end)) < flt(row.get(start)):
				frappe.throw(_("Row {0}: the end must not be less than the start").format(i))
			if bool(flt(row.rate)) == bool(flt(row.rate_percentage)):
				frappe.throw(_("Row {0}: fill either Rate (Rp) or Rate (%)").format(i))
			if previous is not None:
				if not flt(previous.get(end)):
					frappe.throw(_("Row {0}: the tier before it has no end (no upper limit)").format(i))
				if flt(row.get(start)) <= flt(previous.get(end)):
					frappe.throw(
						_("Row {0}: the start must be above {1}, the end of the tier before it").format(
							i, self.format_bound(previous.get(end))
						)
					)
			previous = row
		self.set_summary()

	def format_bound(self, value):
		return f"{flt(value):g}%" if self.based_on == "Target Achievement" else money(value)

	def set_summary(self):
		"""Tiers / Range / Rate for the list view: how many tiers, the lowest start to the highest end ("no
		limit" when the last tier has none) and the lowest to the highest rate (Rp and / or %)."""
		start, end = BASIS_FIELDS[self.based_on or "Amount"]
		rows = self.rates
		self.tiers = len(rows)
		if not rows:
			self.amount_range = self.rate_range = None
			return
		last = rows[-1].get(end)
		self.amount_range = "{0} – {1}".format(
			self.format_bound(min(flt(r.get(start)) for r in rows)),
			self.format_bound(last) if flt(last) else _("no limit"),
		)
		parts = []
		fixed = [flt(r.rate) for r in rows if flt(r.rate)]
		percent = [flt(r.rate_percentage) for r in rows if flt(r.rate_percentage)]
		if fixed:
			parts.append(span(fixed, money))
		if percent:
			parts.append(span(percent, lambda v: f"{v:g}%"))
		self.rate_range = ", ".join(parts)


def money(value):
	return fmt_money(value, precision=0, currency=frappe.db.get_default("currency"))


def span(values, fmt):
	low, high = min(values), max(values)
	return fmt(low) if low == high else f"{fmt(low)} – {fmt(high)}"


def commission_for(job_title, amount=0, achievement=None):
	"""The commission of a Job Title: the tier holding the amount (Based On = Amount) or the target achievement
	in % (Based On = Target Achievement). {"rate", "rate_percentage", "commission"}, a Rate (%) being of the
	amount; None when the job title has no enabled rate or nothing falls in a tier."""
	if not job_title or not frappe.db.exists("Purchase Commission Rate", {"name": job_title, "disabled": 0}):
		return None
	doc = frappe.get_doc("Purchase Commission Rate", job_title)
	start, end = BASIS_FIELDS[doc.based_on or "Amount"]
	value = flt(achievement) if doc.based_on == "Target Achievement" else flt(amount)
	if doc.based_on == "Target Achievement" and achievement is None:
		return None
	# a tier holds what is above the end of the one before it, up to its own end: a value between two tiers
	# (50.05% between 50 and 50.1) goes to the next one
	rows = sorted(doc.rates, key=lambda row: flt(row.get(start)))
	for i, row in enumerate(rows):
		above = flt(rows[i - 1].get(end)) if i else None
		if (value > above if i else value >= flt(row.get(start))) and (not flt(row.get(end)) or value <= flt(row.get(end))):
			commission = flt(row.rate) if flt(row.rate) else flt(amount) * flt(row.rate_percentage) / 100
			return frappe._dict(rate=flt(row.rate), rate_percentage=flt(row.rate_percentage), commission=commission)
	return None


@frappe.whitelist()
def get_commission(job_title: str, amount: float = 0, achievement: float | None = None):
	"""commission_for, for forms."""
	frappe.has_permission("Purchase Commission Rate", "read", throw=True)
	return commission_for(job_title, amount, achievement)
