import frappe


def set_summary(doc, method=None):
	"""What a repost holds, for its list: its vouchers' numbers, how many and the day it was made"""
	names = [row.voucher_no for row in doc.vouchers if row.voucher_no]
	doc.voucher_list = ", ".join(dict.fromkeys(names))
	doc.voucher_count = len(names)
	if not doc.repost_date:
		doc.repost_date = frappe.utils.getdate(doc.creation) if doc.creation else frappe.utils.today()
