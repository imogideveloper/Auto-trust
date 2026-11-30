"""Every existing transaction's Branch filled in where empty (branch_access.resolve: the documents it comes from, its
cost centers, its warehouses, else its owner's branch; none of these: the default branch of Customer Receipt
Settings, HO), submitted ones too (set directly, nothing else changed)."""

import frappe


def execute():
	from auto_trust.branch_access import BRANCH_FIELD, resolve

	default = frappe.db.get_single_value("Customer Receipt Settings", "default_branch") if frappe.db.exists("DocType", "Customer Receipt Settings") else None

	for doctype, field in BRANCH_FIELD.items():
		if not frappe.db.exists("DocType", doctype) or not frappe.get_meta(doctype).has_field(field):
			continue
		for name in frappe.get_all(doctype, {field: ["is", "not set"]}, pluck="name"):
			doc = frappe.get_doc(doctype, name)
			branch = resolve(doc) or default
			if branch:
				frappe.db.set_value(doctype, name, field, branch, update_modified=False)
