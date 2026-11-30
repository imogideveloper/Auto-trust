"""The Payment Difference Types a customer's payment is settled with (Payment Entry > Selisih Pembayaran), each
inserted once if missing (the user may change them after; not fixtures, which would overwrite their edits): PPh 23
(2% of DPP, with its Bukti Potong), the bank's admin fee (the remaining difference), rounding (the remaining
difference either way, at most Rp 100). An account not found: that type left out."""

import frappe

TYPES = [
	{"type_name": "PPh 23", "account_like": "%PPh 23 Dibayar di Muka%", "calculation": "Percent of DPP", "rate": 2,
		"requires_bupot": 1, "description": "PPh 23 withheld by the customer (its Bukti Potong)"},
	{"type_name": "Biaya Admin Bank", "account_like": "%Beban Adm Bank%", "calculation": "Remaining Difference",
		"description": "The bank's fee taken off the transfer"},
	{"type_name": "Pembulatan", "account_like": "%Selisih Pembayaran Customer%", "calculation": "Remaining Difference",
		"max_amount": 100, "allow_negative": 1, "description": "Rounding, at most Rp 100 either way"},
]


def execute():
	for company in frappe.get_all("Company", pluck="name"):
		for spec in TYPES:
			name = spec["type_name"] if not frappe.db.exists("Payment Difference Type", spec["type_name"]) else None
			if not name:
				continue
			account = frappe.db.get_value(
				"Account", {"company": company, "is_group": 0, "account_name": ["like", spec["account_like"]]}, "name"
			)
			if not account:
				continue
			doc = frappe.new_doc("Payment Difference Type")
			doc.update({k: v for k, v in spec.items() if k != "account_like"})
			doc.update({"company": company, "account": account, "enabled": 1})
			doc.insert(ignore_permissions=True)
