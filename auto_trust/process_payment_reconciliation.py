import frappe

from auto_trust.unreconcile_payment import party_name_of


def set_party_name(doc, method=None):
	"""The party's name (the form's title and its list's Party column: a customer's ID is a number) and the company
	(hidden: one company)"""
	doc.party_name = party_name_of(doc.party_type, doc.party) if doc.party_type and doc.party else None
	if not doc.company:
		doc.company = frappe.defaults.get_user_default("Company") or frappe.db.get_single_value(
			"Global Defaults", "default_company"
		)
