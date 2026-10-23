# Copyright (c) 2026, Auto Trust and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document


class PurchaseTeam(Document):
	"""A purchase team: its name, Team Leader and Team Members, all employees."""

	def validate(self):
		seen = set()
		members = []
		for row in self.team_members:
			# the leader leads the team, not listed again as a member; each member once
			if row.employee == self.team_leader or row.employee in seen:
				continue
			seen.add(row.employee)
			members.append(row)
		self.set("team_members", members)
		self.member_count = len(members)
		inactive = frappe.get_all(
			"Employee", filters={"name": ["in", [self.team_leader, *seen]], "status": ["!=", "Active"]}, pluck="employee_name"
		)
		if inactive:
			frappe.throw(_("Not active employees: {0}").format(", ".join(inactive)))
