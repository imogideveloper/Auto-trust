# Copyright (c) 2026, Auto Trust and contributors
# For license information, please see license.txt

from frappe.model.document import Document


class UserBranchAccess(Document):
	"""One branch a user may access (User > Branch Access > Branches; branch_access.py)."""
