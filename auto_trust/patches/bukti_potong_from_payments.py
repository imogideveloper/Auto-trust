"""The Bukti Potong register (imogi_finance) In: the customers' payments submitted before it, with a deduction of a
Payment Difference Type that asks for a Bukti Potong (PPh 23)."""

import frappe


def execute():
	if not frappe.db.exists("DocType", "Bukti Potong") or not frappe.db.exists("DocType", "Payment Difference Type"):
		return
	from auto_trust.payment_entry import sync_bupot

	accounts = frappe.get_all("Payment Difference Type", {"requires_bupot": 1}, pluck="account")
	if not accounts:
		return
	names = frappe.get_all(
		"Payment Entry Deduction", {"account": ["in", accounts], "docstatus": 1, "parenttype": "Payment Entry"}, pluck="parent", distinct=True
	)
	for name in names:
		sync_bupot(frappe.get_doc("Payment Entry", name), "on_submit")
