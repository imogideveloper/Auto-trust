"""The selling items' discount column (sales_discount.js): its value kept in step with ERPNext's own discount in its
unit (Discount (%) for %, Discount Amount for Rp), whatever changed it."""


def sync_discount(doc, method=None):
	for row in doc.get("items") or []:
		if row.get("discount_unit") == "%":
			row.discount_value = row.discount_percentage
		else:
			# (Rp by default)
			row.discount_unit = "Rp"
			row.discount_value = row.discount_amount
