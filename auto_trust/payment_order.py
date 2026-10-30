import frappe


def set_suppliers(doc, method=None):
	"""Each line's supplier and its bank / account number (the Supplier's Bank Details: Bank Account holds the
	company's own only): a Payment Request from a Purchase Invoice / Order has no party, the order's line none
	either; fetch_from fills a line only in the form"""
	for row in doc.references:
		if not row.supplier and row.reference_doctype in ("Purchase Invoice", "Purchase Order") and row.reference_name:
			row.supplier = frappe.db.get_value(row.reference_doctype, row.reference_name, "supplier")
		if row.supplier and not (row.supplier_bank and row.supplier_bank_account_no):
			row.supplier_bank, row.supplier_bank_account_no = frappe.db.get_value(
				"Supplier", row.supplier, ["bank", "bank_account_no"]
			)
