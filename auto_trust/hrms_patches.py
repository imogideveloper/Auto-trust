"""HRMS, patched where it misbehaves (applied on every request and background job: hooks before_request / before_job).

HR telemetry (hrms/telemetry.py, HRMS 16.20): on a young site every new Employee (Shift Type, Leave Type, Salary
Structure...) tries to insert its "first ... created" HR Telemetry Milestone again. The insert of one that exists
fails inside a savepoint that swallows the error, but its "HR Telemetry Milestone first_employee_created already
exists" message is already queued, so the user sees a "Duplicate Name" popup on every save (user 2026-12-04:
"ngeganggu"). A milestone already there is now not inserted again - the same outcome (not claimed), without the
message. HRMS itself is not edited.
"""

import frappe


def apply():
	try:
		from hrms import telemetry
	except ImportError:
		return
	claim = getattr(telemetry, "_claim_milestone", None)
	if not claim or getattr(claim, "_at_checks_first", False):
		return

	def _claim_milestone(event):
		if frappe.db.exists(telemetry.MILESTONE_DOCTYPE, {"event": event}):
			return False
		return claim(event)

	_claim_milestone._at_checks_first = True
	telemetry._claim_milestone = _claim_milestone
