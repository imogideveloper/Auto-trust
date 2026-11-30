"""Purchase Tax Rules per Tax Category (user 2026-11-12), as the Sales ones: picking the category on an RFQ / PO /
Purchase Invoice brings its template by ERPNext's own rule lookup (set_taxes), the Purchase Invoice included.
Insert only."""

import frappe

TEMPLATES = {"PPN": "Purchase Tax", "Non PPN": "Non PPN", "PPN Mobil Bekas": "PPN Mobil Bekas"}


def execute():
	for company, abbr in frappe.get_all("Company", fields=["name", "abbr"], as_list=True):
		for category, title in TEMPLATES.items():
			template = f"{title} - {abbr}"
			if not frappe.db.exists("Tax Category", category) or not frappe.db.exists(
				"Purchase Taxes and Charges Template", {"name": template, "disabled": 0}
			):
				continue
			if frappe.db.exists("Tax Rule", {"tax_type": "Purchase", "tax_category": category, "company": company}):
				continue
			frappe.get_doc(
				{
					"doctype": "Tax Rule",
					"tax_type": "Purchase",
					"tax_category": category,
					"purchase_tax_template": template,
					"company": company,
					"priority": 1,
				}
			).insert(ignore_permissions=True)
