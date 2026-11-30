"""Used cars' PPN (user 2026-11-12): a Tax Category "PPN Mobil Bekas" with its templates, picked on the RFQ / PO /
invoice by Tax Category as the others (PPN, Non PPN):

- buying a used car from a PKP (a dealer, a company): PPN at the set rate (besaran tertentu, PMK 65/2022), 1.1% of
  the price. Auto Trust sells used cars at that rate, so its input tax on them can't be credited: the 1.1% goes into
  the car's cost (Valuation and Total), not to PPN Masukan;
- buying from a person (not a PKP): no PPN ("Non PPN - AT", no tax rows);
- selling a used car: the existing "PPN Mobil Bekas - AT" (1.1% PPN Keluaran), tied to the category, with its Tax
  Rule as PPN / Non PPN have.

Insert only: what exists is left as it is."""

import frappe

CATEGORY = "PPN Mobil Bekas"
NON_PPN = "Non PPN"
COST_ACCOUNT_NUMBER = "5510.008"  # Beban Pajak PPN: the purchase tax's account (its amount goes into the car's cost)


def execute():
	company = frappe.db.get_value("Company", {}, "name", order_by="creation")
	if not company:
		return
	abbr = frappe.db.get_value("Company", company, "abbr")

	if not frappe.db.exists("Tax Category", CATEGORY):
		frappe.get_doc({"doctype": "Tax Category", "title": CATEGORY}).insert(ignore_permissions=True)

	account = frappe.db.get_value("Account", {"company": company, "account_number": COST_ACCOUNT_NUMBER, "is_group": 0})
	purchase = f"{CATEGORY} - {abbr}"
	if account and not frappe.db.exists("Purchase Taxes and Charges Template", purchase):
		frappe.get_doc(
			{
				"doctype": "Purchase Taxes and Charges Template",
				"title": CATEGORY,
				"company": company,
				"tax_category": CATEGORY,
				"taxes": [
					{
						"charge_type": "On Net Total",
						"category": "Valuation and Total",
						"add_deduct_tax": "Add",
						"account_head": account,
						"rate": 1.1,
						"description": "PPN Mobil Bekas @ 1,1% (tidak dapat dikreditkan, masuk harga pokok unit)",
					}
				],
			}
		).insert(ignore_permissions=True)

	non_ppn = f"{NON_PPN} - {abbr}"
	if frappe.db.exists("Tax Category", NON_PPN) and not frappe.db.exists("Purchase Taxes and Charges Template", non_ppn):
		frappe.get_doc(
			{"doctype": "Purchase Taxes and Charges Template", "title": NON_PPN, "company": company, "tax_category": NON_PPN}
		).insert(ignore_permissions=True)

	sales = f"{CATEGORY} - {abbr}"
	if frappe.db.exists("Sales Taxes and Charges Template", sales):
		if not frappe.db.get_value("Sales Taxes and Charges Template", sales, "tax_category"):
			frappe.db.set_value("Sales Taxes and Charges Template", sales, "tax_category", CATEGORY)
		if not frappe.db.exists("Tax Rule", {"tax_type": "Sales", "tax_category": CATEGORY, "company": company}):
			frappe.get_doc(
				{
					"doctype": "Tax Rule",
					"tax_type": "Sales",
					"tax_category": CATEGORY,
					"sales_tax_template": sales,
					"company": company,
					"priority": 1,
				}
			).insert(ignore_permissions=True)
