# Copyright (c) 2026, Auto Trust and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

# never settled from a payment (user 2026-11-10: "biaya piutang tak tertagih gak boleh lewat UI ini"): a bad debt is
# written off on its own, not as a payment's difference
FORBIDDEN_ACCOUNT_WORDS = ("piutang tak tertagih", "bad debt")


class PaymentDifferenceType(Document):
	def validate(self):
		account = frappe.db.get_value("Account", self.account, ["company", "is_group", "account_name"], as_dict=True)
		if not account or account.company != self.company:
			frappe.throw(_("{0} is not an account of {1}.").format(self.account, self.company))
		if account.is_group:
			frappe.throw(_("{0} is a group account.").format(self.account))
		if any(word in (account.account_name or "").lower() for word in FORBIDDEN_ACCOUNT_WORDS):
			frappe.throw(_("A bad debt is not written off as a payment's difference: use a Journal Entry."))
