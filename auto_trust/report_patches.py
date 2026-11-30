# Patches to ERPNext reports, applied before every request / job (idempotent, see hooks.py).
#
# Accounts Receivable: ERPNext shows the Customer Name column only when customers are named by Naming Series;
# auto-trust names them "Auto Name" (a number), so the Party column alone tells nothing. The rows already carry
# customer_name (get_party_details), so only the column is added, right after the Party.
# Its columns Party Type, Customer Contact, Cost Center, Project, Currency, Customer LPO and Territory left out (user,
# 2026-11-10); the rows keep their values (the amounts still formatted in the row's currency).
import frappe

AR_DROPPED = {"party_type", "customer_primary_contact", "cost_center", "project", "currency", "po_no", "territory"}


def apply():
	from erpnext.accounts.report.accounts_receivable.accounts_receivable import ReceivablePayableReport

	if getattr(ReceivablePayableReport, "_at_party_name", False):
		return
	get_columns = ReceivablePayableReport.get_columns

	def at_get_columns(self):
		get_columns(self)
		if self.account_type == "Receivable":
			self.columns = [col for col in self.columns if col.get("fieldname") not in AR_DROPPED]
		# the Voucher No right after the Posting Date, in Accounts Receivable and Payable (user, 2026-11-10)
		voucher_no = next((col for col in self.columns if col.get("fieldname") == "voucher_no"), None)
		if voucher_no:
			self.columns.remove(voucher_no)
			at = next((i for i, col in enumerate(self.columns) if col.get("fieldname") == "posting_date"), -1)
			self.columns.insert(at + 1, voucher_no)
		if self.party_naming_by != "Auto Name":
			return
		fieldname = "supplier_name" if self.account_type == "Payable" else "customer_name"
		if any(col.get("fieldname") == fieldname for col in self.columns):
			return
		at = next((i for i, col in enumerate(self.columns) if col.get("fieldname") == "party"), 2) + 1
		label = frappe._("Supplier Name") if self.account_type == "Payable" else frappe._("Customer Name")
		self.columns.insert(
			at, {"label": label, "fieldname": fieldname, "fieldtype": "Data", "width": 200, "sticky": True}
		)

	ReceivablePayableReport.get_columns = at_get_columns
	ReceivablePayableReport._at_party_name = True
