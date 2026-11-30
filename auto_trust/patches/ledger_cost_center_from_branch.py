"""The ledger entries (GL, Payment Ledger) of transactions with no Cost Center given the one of their branch (the
financial reports by branch filter on it, branch_reports.py): only entries with none, and the transaction's own
empty Cost Center; amounts untouched."""

import frappe


def execute():
	from auto_trust.branch_access import BRANCH_FIELD

	for ledger, cancelled in (("GL Entry", "is_cancelled"), ("Payment Ledger Entry", "delinked")):
		rows = frappe.db.sql(
			f"""select distinct voucher_type, voucher_no from `tab{ledger}`
			where ifnull(cost_center, '') = '' and {cancelled} = 0""",
			as_dict=True,
		)
		for row in rows:
			field = BRANCH_FIELD.get(row.voucher_type)
			if not field or not frappe.get_meta(row.voucher_type).has_field(field):
				continue
			branch = frappe.db.get_value(row.voucher_type, row.voucher_no, field)
			cost_center = frappe.db.get_value("Branch", branch, "cost_center") if branch else None
			if not cost_center:
				continue
			frappe.db.sql(
				f"""update `tab{ledger}` set cost_center = %s
				where voucher_type = %s and voucher_no = %s and ifnull(cost_center, '') = ''""",
				(cost_center, row.voucher_type, row.voucher_no),
			)
			if frappe.get_meta(row.voucher_type).has_field("cost_center") and not frappe.db.get_value(row.voucher_type, row.voucher_no, "cost_center"):
				frappe.db.set_value(row.voucher_type, row.voucher_no, "cost_center", cost_center, update_modified=False)
