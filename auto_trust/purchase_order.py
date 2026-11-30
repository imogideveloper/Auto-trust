"""Purchase Order laid out as the Request for Quotation (same header, items and Other Information tab), and the
Other Information status of both (purchase_status)."""

import frappe
from frappe import _
from frappe.utils import flt, get_datetime, getdate, nowdate

NO_BILL, WAITING, FULLY_BILLED = "No Bill to Receive", "Waiting Bills", "Fully Billed"


def set_deliver_to(doc, method=None):
	"""Deliver To defaults to the Receipts operation of the warehouse the units go to (Target Warehouse,
	which follows the Auto Trust Branch)."""
	if doc.get("deliver_to") or not doc.get("set_warehouse"):
		return
	doc.deliver_to = frappe.db.get_value(
		"Operation Type", {"warehouse": doc.set_warehouse, "operation": "Receipts", "disabled": 0}
	)


def set_approval_date(doc, method=None):
	"""Approved (on submit, or by its last approver: imogi_finance's on_approved): Approval Date; a Purchase
	Order is also valid from then (PO Already Valid / Valid Date). Not while it waits for its approvers (or was
	rejected)."""
	if doc.get("approval_status") in ("Pending Approval", "Rejected"):
		return
	values = {"approval_date": nowdate()}
	if doc.doctype == "Purchase Order":
		values.update(po_already_valid=1, valid_date=nowdate())
	doc.db_set(values, update_modified=False)


def purchase_orders_of(doc):
	"""The submitted Purchase Orders a document's Other Information status follows: itself, or the RFQ's."""
	if doc.doctype == "Purchase Order":
		return [doc.name] if doc.docstatus == 1 else []
	if doc.docstatus != 1:
		return []
	return frappe.get_all(
		"Purchase Order", filters={"request_for_quotation": doc.name, "docstatus": 1}, pluck="name"
	)


def set_purchase_status(doc, method=None):
	"""Other Information, worked out on load from the Purchase Order(s) (shown, not stored):
	PO Already Valid / Valid Date: a submitted Purchase Order (the date it was submitted)
	Already Receipt / Receipt Date: everything received (the last Purchase Receipt's date)
	Billing Status: Fully Billed / Waiting Bills (received, not all billed) / No Bill to Receive
	Payment Date: the bills fully paid (the last payment's date)."""
	pos = purchase_orders_of(doc)
	if not pos:
		return
	rows = frappe.get_all("Purchase Order", filters={"name": ["in", pos]}, fields=["name", "per_received", "per_billed", "valid_date", "approval_date"])

	doc.po_already_valid = 1
	doc.valid_date = max((getdate(r.valid_date or r.approval_date) for r in rows if r.valid_date or r.approval_date), default=None)

	receipts = frappe.db.sql(
		"""select max(pr.posting_date) from `tabPurchase Receipt` pr
		join `tabPurchase Receipt Item` pri on pri.parent = pr.name
		where pri.purchase_order in %s and pr.docstatus = 1""",
		(pos,),
	)
	doc.receipt_date = receipts[0][0] if receipts and receipts[0][0] else None
	doc.already_receipt = 1 if all(flt(r.per_received) >= 100 for r in rows) else 0

	if all(flt(r.per_billed) >= 100 for r in rows):
		doc.billing_status = FULLY_BILLED
	elif any(flt(r.per_received) > flt(r.per_billed) for r in rows):
		doc.billing_status = WAITING
	else:
		doc.billing_status = NO_BILL

	doc.payment_date = None
	invoices = [
		r[0]
		for r in frappe.db.sql(
			"""select distinct pi.name from `tabPurchase Invoice` pi join `tabPurchase Invoice Item` pii on pii.parent = pi.name
			where pii.purchase_order in %s and pi.docstatus = 1""",
			(pos,),
		)
	]
	if invoices and doc.billing_status == FULLY_BILLED:
		unpaid = frappe.get_all("Purchase Invoice", filters={"name": ["in", invoices], "outstanding_amount": [">", 0]}, limit=1)
		if not unpaid:
			paid = frappe.db.sql(
				"""select max(posting_date) from `tabPayment Ledger Entry`
				where against_voucher_type = 'Purchase Invoice' and against_voucher_no in %s
				and voucher_type != 'Purchase Invoice' and delinked = 0""",
				(invoices,),
			)
			doc.payment_date = paid[0][0] if paid else None


def set_billed_qty(doc, method=None):
	"""Purchase Order items' Billed Qty (read only): quantity on submitted Purchase Invoices."""
	names = [row.name for row in doc.get("items") or [] if not row.get("__islocal")]
	billed = {}
	if names:
		for line in frappe.get_all(
			"Purchase Invoice Item", filters={"po_detail": ["in", names], "docstatus": 1}, fields=["po_detail", "qty"]
		):
			billed[line.po_detail] = billed.get(line.po_detail, 0) + flt(line.qty)
	for row in doc.get("items") or []:
		row.billed_qty = billed.get(row.name, 0)


def onload(doc, method=None):
	set_billed_qty(doc)
	set_purchase_status(doc)


def set_scheduled_date(doc, method=None):
	"""Other Information > Scheduled Date (read only) = the earliest Handover Date of the items (date and
	time): when the first unit is handed over. RFQ / Purchase Order."""
	dates = [row.handover_datetime for row in doc.get("items") or [] if row.get("handover_datetime")]
	doc.scheduled_date = min(get_datetime(d) for d in dates) if dates else None


def set_item_summary(doc, method=None):
	"""The ordered items' codes, for the list: the first, the others on hover"""
	doc.item_summary = ", ".join(dict.fromkeys(row.item_code for row in doc.get("items") or [] if row.item_code))


# (user 2026-11-12) the Appraiser field (PO / RFQ): an active Employee whose Designation is Appraiser, nobody else
APPRAISER_DESIGNATION = "Appraiser"
APPRAISER_FILTERS = {"designation": APPRAISER_DESIGNATION, "status": "Active"}


def check_appraiser(doc, method=None):
	"""(PO / RFQ validate) the Appraiser: an active employee with the Appraiser designation."""
	if doc.get("appraiser") and not frappe.db.exists("Employee", {"name": doc.appraiser, **APPRAISER_FILTERS}):
		frappe.throw(
			_("Appraiser {0} is not an active employee with the {1} designation.").format(
				frappe.bold(doc.appraiser), frappe.bold(APPRAISER_DESIGNATION)
			),
			title=_("Not an Appraiser"),
		)


# (user 2026-11-12) buying a used car (Purchase Type Acquisition): from a person mostly, so no PPN unless chosen
ACQUISITION_TAX_CATEGORY = {"Acquisition": "Non PPN"}


def set_acquisition_tax_category(doc, method=None):
	"""(RFQ / PO / Purchase Invoice before_validate) a Tax Category for an acquisition left without one: Non PPN
	(PPN Mobil Bekas is picked by hand for a PKP seller)."""
	category = ACQUISITION_TAX_CATEGORY.get(doc.get("purchase_type") or "")
	if category and not doc.get("tax_category") and frappe.db.exists("Tax Category", category):
		doc.tax_category = category
