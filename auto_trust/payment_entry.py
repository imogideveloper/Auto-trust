import frappe
from frappe import _
from frappe.utils import flt

INVOICE_DOCTYPES = ("Sales Invoice", "Purchase Invoice")


@frappe.whitelist()
def get_invoice_summary(invoices: str | list) -> list[dict]:
	"""The invoices a Payment Entry pays, for the read-only "Invoice" block of its form: date, total and
	outstanding. invoices: [[doctype, name], ...]"""
	summary = []
	for doctype, name in frappe.parse_json(invoices) or []:
		if doctype not in INVOICE_DOCTYPES or not frappe.has_permission(doctype, "read", name):
			continue
		invoice = frappe.db.get_value(
			doctype,
			name,
			["posting_date", "currency", "grand_total", "rounded_total", "outstanding_amount", "status"],
			as_dict=True,
		)
		if not invoice:
			continue
		summary.append({"doctype": doctype, "name": name, **invoice})
	return summary


@frappe.whitelist()
def pph23_basis(company: str, invoices: str | list) -> dict:
	"""The PPh 23 a customer withheld on the Sales Invoices a payment settles (the Payment Entry's "Potong PPh 23"):
	their DPP (Net Total, before PPN), the cost center of the first (its own, else its first item's) and the
	company's PPh 23 Dibayar di Muka account (an Asset account named PPh 23). Also the default cost center of any
	deduction row: {"dpp", "cost_center", "account"}"""
	names = [name for name in frappe.parse_json(invoices) or [] if name]
	dpp, cost_center = 0, None
	for name in names:
		if not frappe.has_permission("Sales Invoice", "read", name):
			continue
		inv = frappe.db.get_value("Sales Invoice", name, ["net_total", "cost_center", "company"], as_dict=True)
		if not inv or inv.company != company:
			continue
		dpp += flt(inv.net_total)
		cost_center = cost_center or inv.cost_center or frappe.db.get_value(
			"Sales Invoice Item", {"parent": name, "cost_center": ["is", "set"]}, "cost_center", order_by="idx"
		)
	account = frappe.db.get_value(
		"Account", {"company": company, "root_type": "Asset", "is_group": 0, "account_name": ["like", "%PPh 23%"]}, "name"
	)
	return {
		"dpp": dpp,
		"cost_center": cost_center or frappe.get_cached_value("Company", company, "cost_center"),
		"account": account,
	}


@frappe.whitelist()
def difference_types(company: str) -> list[dict]:
	"""The enabled Payment Difference Types of a company (the Payment Entry's Selisih Pembayaran), by name."""
	return frappe.get_all(
		"Payment Difference Type",
		{"company": company, "enabled": 1},
		["name", "account", "calculation", "rate", "max_amount", "allow_negative", "requires_bupot", "description"],
		order_by="type_name",
	)


def validate_differences(doc, method=None):
	"""A customer's payment (Receive): each of its deductions (bar ERPNext's exchange gain / loss) one of the company's
	enabled Payment Difference Types' accounts, within its maximum and, negative, only where it allows it (so a bad
	debt, or any other account, is not written off here)."""
	if doc.payment_type != "Receive" or doc.party_type != "Customer":
		return
	types = {t.account: t for t in difference_types(doc.company)}
	for row in doc.get("deductions") or []:
		if row.get("is_exchange_gain_loss") or not flt(row.amount):
			continue
		kind = types.get(row.account)
		if not kind:
			frappe.throw(
				_("Deduction row {0}: {1} is not a Payment Difference Type's account ({2}).").format(
					row.idx, frappe.bold(row.account), ", ".join(sorted(t.name for t in types.values())) or _("none set up")
				),
				title=_("Not a Payment Difference"),
			)
		if flt(row.amount) < 0 and not kind.allow_negative:
			frappe.throw(_("Deduction row {0}: {1} can't be negative.").format(row.idx, frappe.bold(kind.name)))
		if flt(kind.max_amount) and abs(flt(row.amount)) - flt(kind.max_amount) > 0.005:
			frappe.throw(
				_("Deduction row {0}: {1} is at most {2}.").format(
					row.idx, frappe.bold(kind.name), frappe.format(kind.max_amount, {"fieldtype": "Currency"})
				),
				title=_("Over the Limit"),
			)


def settled_by_deductions(pe):
	"""A customer's payment that brings no money, its invoices settled by its deductions alone (e.g. the last
	Rp 74.000 of an invoice, the PPh 23 the customer withheld, its Bukti Potong come after the transfer)."""
	return (
		pe.payment_type == "Receive"
		and pe.party_type == "Customer"
		and not flt(pe.paid_amount)
		and any(flt(row.amount) for row in pe.get("deductions") or [])
		and abs(
			sum(flt(row.amount) for row in pe.get("deductions") or [] if not row.get("is_exchange_gain_loss"))
			- sum(flt(row.allocated_amount) for row in pe.get("references") or [])
		)
		< 0.01
	)


def apply_patches():
	"""Before every request / job (hooks.py; idempotent): ERPNext's Payment Entry refuses a Paid Amount of 0 and books
	a bank line even when it is 0. A payment settled by its deductions alone (settled_by_deductions, user 2026-11-10:
	"lewat payment entry ... seperti odoo") is let through, without the empty bank line: its journal is the
	deductions' debit (PPh 23 Dibayar di Muka...) against the receivable."""
	from erpnext.accounts.doctype.payment_entry.payment_entry import PaymentEntry

	if getattr(PaymentEntry, "_at_settled_by_deductions", False):
		return
	validate_mandatory = PaymentEntry.validate_mandatory
	add_bank_gl_entries = PaymentEntry.add_bank_gl_entries

	def at_validate_mandatory(self):
		if settled_by_deductions(self):
			for field in ("source_exchange_rate", "target_exchange_rate"):
				if not self.get(field):
					frappe.throw(_("{0} is mandatory").format(_(self.meta.get_label(field))))
			return
		return validate_mandatory(self)

	def at_add_bank_gl_entries(self, gl_entries):
		if settled_by_deductions(self) and not flt(self.received_amount):
			return
		return add_bank_gl_entries(self, gl_entries)

	PaymentEntry.validate_mandatory = at_validate_mandatory
	PaymentEntry.add_bank_gl_entries = at_add_bank_gl_entries
	PaymentEntry._at_settled_by_deductions = True


def bupot_from_description(description):
	"""A Bukti Potong as Selisih Pembayaran wrote it into a deduction's description before it had fields of its own
	("PPh 23, Bupot 123, 10-11-2026"): (number, date) or (None, None)."""
	import re

	from frappe.utils import getdate

	match = re.search(r"Bupot\s+([^,]+)(?:,\s*(\d{2}-\d{2}-\d{4}))?", description or "")
	if not match:
		return None, None
	day, month, year = (match.group(2) or "").split("-") if match.group(2) else (None, None, None)
	return match.group(1).strip(), getdate(f"{year}-{month}-{day}") if year else None


def sync_bupot(doc, method=None):
	"""A customer's payment submitted / cancelled: its deductions of a Payment Difference Type that asks for a Bukti
	Potong (PPh 23) in imogi_finance's Bukti Potong register, In (its number and date as given in Selisih
	Pembayaran, the rest filled in there later); cancelled, the register's rows too."""
	if doc.payment_type != "Receive" or doc.party_type != "Customer" or not frappe.db.exists("DocType", "Bukti Potong"):
		return
	from imogi_finance.bukti_potong import cancel_for, record_in

	if method == "on_cancel":
		return cancel_for("Payment Entry", doc.name)
	types = {t.account: t for t in difference_types(doc.company) if t.requires_bupot}
	kept = set()
	for row in doc.get("deductions") or []:
		kind = types.get(row.account)
		if not kind or not flt(row.amount):
			continue
		bupot_no, bupot_date = row.get("at_bupot_no"), row.get("at_bupot_date")
		if not bupot_no:
			bupot_no, bupot_date = bupot_from_description(row.description)
		record_in(doc, row, kind.name, kind.rate, bupot_no, bupot_date)
		kept.add(row.name)
	cancel_for("Payment Entry", doc.name, keep_rows=kept)


CHEQUE = "Cheque"


def set_transaction_reference(doc, method=None):
	"""Cheque/Reference No & Date are asked for (shown and mandatory) only when paying by Cheque, but ERPNext
	requires them on every bank transaction: for the other modes (Wire Transfer, ...) default them to this
	entry's number and posting date."""
	if doc.docstatus != 0 or doc.mode_of_payment == CHEQUE:
		return
	bank_account = doc.paid_to if doc.payment_type == "Receive" else doc.paid_from
	if frappe.get_cached_value("Account", bank_account, "account_type") != "Bank":
		return
	doc.reference_no = doc.reference_no or doc.name
	doc.reference_date = doc.reference_date or doc.posting_date


def set_customer_no(doc, method=None):
	"""party is a Dynamic Link (Customer / Supplier / Employee ...), so fetch_from can't fill the
	No. Customer: copy it here (as Quotation does), and clear it when the party isn't a customer."""
	if doc.party_type == "Customer" and doc.party:
		doc.customer_no = frappe.db.get_value("Customer", doc.party, "customer_no")
	else:
		doc.customer_no = None


def get_dashboard_data(data):
	"""Connections tab: the invoices / orders the entry pays (its References) and what it was made from:
	imogi_finance's Expense Request (of the purchase invoice it pays, set on save), Customer Receipt and Transfer
	Application. ERPNext's own link, the Bank Transactions matched to it, left out: its Clearance Date says so."""
	data["fieldname"] = "payment_entry"
	data["non_standard_fieldnames"] = {}
	data["internal_links"] = {
		"Purchase Invoice": ["references", "reference_name"],
		"Sales Invoice": ["references", "reference_name"],
		"Purchase Order": ["references", "reference_name"],
		"Sales Order": ["references", "reference_name"],
	}
	data["transactions"] = [
		{"label": _("Invoice"), "items": ["Purchase Invoice", "Sales Invoice"]},
		{"label": _("Order"), "items": ["Purchase Order", "Sales Order"]},
	]
	meta = frappe.get_meta("Payment Entry")
	made_from = []
	for doctype, field in (
		("Expense Request", "expense_request"),
		("Customer Receipt", "customer_receipt"),
		("Transfer Application", "transfer_application"),
	):
		if meta.has_field(field):
			data["internal_links"][doctype] = field
			made_from.append(doctype)
	if made_from:
		data["transactions"].insert(0, {"label": _("Made From"), "items": made_from})
	return data
