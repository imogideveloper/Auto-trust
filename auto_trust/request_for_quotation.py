import frappe
from frappe import _
from frappe.utils import cint, flt, getdate, nowdate, round_based_on_smallest_currency_fraction


def user_branch(user=None):
	"""The Branch of the user's active Employee (the one whose User ID is the user), if any."""
	return frappe.db.get_value("Employee", {"user_id": user or frappe.session.user, "status": "Active"}, "branch")


@frappe.whitelist()
def get_user_branch() -> str | None:
	"""Auto Trust Branch for a new RFQ in the form (request_for_quotation.js)."""
	return user_branch()


def set_operating_unit(doc, method=None):
	"""Auto Trust Branch defaults to the creator's Employee branch (also for RFQs made outside the form)."""
	if not doc.get("operating_unit"):
		doc.operating_unit = user_branch(doc.owner)


def set_suppliers_from_vendor(doc, method=None):
	"""The Suppliers table (hidden on the form) is the RFQ's Vendor: ERPNext sends the RFQ to the suppliers
	listed there, so it holds exactly that one, with its primary contact for the email. A row already there
	for the vendor is kept as it is (its contact / email may have been chosen)."""
	vendor = doc.get("purchase_vendor")
	if not vendor:
		return
	row = next((r for r in doc.get("suppliers") or [] if r.supplier == vendor), None)
	doc.set("suppliers", [])
	if row:
		doc.append("suppliers", row)
		return
	from frappe.contacts.doctype.contact.contact import get_default_contact

	doc.append("suppliers", {"supplier": vendor, "contact": get_default_contact("Supplier", vendor)})


def set_item_required_dates(doc, method=None):
	"""Items' Required Date (hidden in the Items table) follows the RFQ's own Required Date when set; new
	rows otherwise keep their default (today)."""
	if not doc.get("schedule_date"):
		return
	for row in doc.get("items") or []:
		row.schedule_date = doc.schedule_date


def set_received_billed_qty(doc, method=None):
	"""Items' Received Qty / Billed Qty (read only): what was received / billed against the Purchase Orders
	made from this RFQ, straight (make_purchase_order) or through a Supplier Quotation (submitted documents
	only). Received is the Purchase Order item's own Received Qty; billed sums the submitted
	Purchase Invoice lines of those Purchase Order items. Worked out on load (so a submitted RFQ shows the
	latest) and on save."""
	rows = [row for row in doc.get("items") or [] if row.name and not row.get("__islocal")]
	for row in doc.get("items") or []:
		row.received_qty = row.billed_qty = 0
	if not rows:
		return

	names = [row.name for row in rows]
	# Purchase Order items made straight from the RFQ (Auto Trust's way, make_purchase_order below)...
	po_items = frappe.get_all(
		"Purchase Order Item",
		filters={"request_for_quotation_item": ["in", names], "docstatus": 1},
		fields=["name", "request_for_quotation_item", "received_qty"],
	)
	rfq_item_of_po = {po.name: po.request_for_quotation_item for po in po_items}
	# ...or through a Supplier Quotation (ERPNext's way)
	sq_items = frappe.get_all(
		"Supplier Quotation Item",
		filters={"request_for_quotation_item": ["in", names], "docstatus": 1},
		fields=["name", "request_for_quotation_item"],
	)
	if sq_items:
		rfq_item_of = {sq.name: sq.request_for_quotation_item for sq in sq_items}
		sq_po_items = frappe.get_all(
			"Purchase Order Item",
			filters={"supplier_quotation_item": ["in", list(rfq_item_of)], "docstatus": 1},
			fields=["name", "supplier_quotation_item", "received_qty"],
		)
		po_items += [po for po in sq_po_items if po.name not in rfq_item_of_po]
		rfq_item_of_po.update({po.name: rfq_item_of[po.supplier_quotation_item] for po in sq_po_items})
	if not po_items:
		return

	received, billed = {}, {}
	for po in po_items:
		rfq_item = rfq_item_of_po[po.name]
		received[rfq_item] = received.get(rfq_item, 0) + flt(po.received_qty)
	for line in frappe.get_all(
		"Purchase Invoice Item",
		filters={"po_detail": ["in", list(rfq_item_of_po)], "docstatus": 1},
		fields=["po_detail", "qty"],
	):
		rfq_item = rfq_item_of_po[line.po_detail]
		billed[rfq_item] = billed.get(rfq_item, 0) + flt(line.qty)

	for row in rows:
		row.received_qty = received.get(row.name, 0)
		row.billed_qty = billed.get(row.name, 0)


def set_item_warehouses(doc, method=None):
	"""Target Warehouse defaults to the Auto Trust Branch's warehouse (a warehouse picked by hand is kept);
	the items' Warehouse (hidden in the Items table) follows it, so the units are received where the
	branch stocks them. Without one, items keep their own, else take the item's default warehouse or Stock
	Settings' (ERPNext requires one on stock items)."""
	if not doc.get("set_warehouse") and doc.get("operating_unit"):
		doc.set_warehouse = frappe.db.get_value("Branch", doc.operating_unit, "warehouse")
	fallback = None
	for row in doc.get("items") or []:
		if doc.get("set_warehouse"):
			row.warehouse = doc.set_warehouse
		elif not row.warehouse and row.item_code:
			row.warehouse = frappe.db.get_value(
				"Item Default", {"parent": row.item_code, "company": doc.company}, "default_warehouse"
			) or (fallback := fallback or frappe.db.get_single_value("Stock Settings", "default_warehouse"))


def set_item_cost_centers(doc, method=None):
	"""Items' Cost Center = the Auto Trust Branch's (Branch > Cost Center), so the Supplier Quotation /
	Purchase Order made from the RFQ book the purchase to the branch. Without a branch (or one with no
	cost center) the rows keep what they have."""
	cost_center = doc.get("operating_unit") and frappe.db.get_value("Branch", doc.operating_unit, "cost_center")
	if not cost_center:
		return
	for row in doc.get("items") or []:
		row.cost_center = cost_center


def buying_rate(item_code, uom=None, supplier=None, date=None):
	"""The item's buying price on Buying Settings' price list (Standard Buying): an Item Price for this UOM
	(or one without a UOM) valid on the date, the vendor's own price before a general one, then the most
	recent. None when there is none."""
	price_list = frappe.db.get_single_value("Buying Settings", "buying_price_list")
	if not item_code or not price_list:
		return None
	date = getdate(date or nowdate())
	prices = [
		p
		for p in frappe.get_all(
			"Item Price",
			filters={"item_code": item_code, "price_list": price_list, "buying": 1},
			fields=["price_list_rate", "uom", "supplier", "valid_from", "valid_upto", "modified"],
		)
		if (not uom or not p.uom or p.uom == uom)
		and (not p.valid_from or getdate(p.valid_from) <= date)
		and (not p.valid_upto or getdate(p.valid_upto) >= date)
		and (not p.supplier or p.supplier == supplier)
	]
	if not prices:
		return None
	prices.sort(key=lambda p: (p.supplier == supplier and bool(supplier), p.valid_from or getdate("1900-01-01"), p.modified), reverse=True)
	return flt(prices[0].price_list_rate)


@frappe.whitelist()
def get_buying_rate(item_code: str, uom: str | None = None, supplier: str | None = None, date: str | None = None):
	"""Rate (expected_rate) of a new RFQ item (request_for_quotation.js), see buying_rate."""
	if not frappe.has_permission("Item Price", "read"):
		return None
	return buying_rate(item_code, uom, supplier, date)


def set_item_rates(doc, method=None):
	"""Items without a Rate (expected_rate: ERPNext's own `rate` on these rows is reset by its price list
	logic, an RFQ having no price list) take the item's buying price, e.g. rows from Get Items From. A rate
	typed in is kept."""
	for row in doc.get("items") or []:
		if not flt(row.get("expected_rate")) and row.item_code:
			row.expected_rate = (
				buying_rate(row.item_code, row.uom, doc.get("purchase_vendor"), doc.get("transaction_date")) or 0
			)


def set_rates_from_rfq(doc, method=None):
	"""Supplier Quotation: lines made from an RFQ start at the RFQ item's Rate (expected_rate) while they
	have none of their own."""
	rfq_items = [row.request_for_quotation_item for row in doc.get("items") or [] if row.get("request_for_quotation_item")]
	if not rfq_items:
		return
	expected = dict(
		frappe.get_all(
			"Request for Quotation Item",
			filters={"name": ["in", rfq_items]},
			fields=["name", "expected_rate"],
			as_list=True,
		)
	)
	for row in doc.get("items") or []:
		if not flt(row.rate) and flt(expected.get(row.get("request_for_quotation_item"))):
			row.rate = flt(expected[row.request_for_quotation_item])


def get_dashboard_data(data):
	"""Connections: the Purchase Orders made from the RFQ. Auto Trust goes from the RFQ straight to the
	Purchase Order (make_purchase_order); Supplier Quotation isn't used."""
	data["fieldname"] = "request_for_quotation"
	data["transactions"] = [{"label": _("Purchase"), "items": ["Purchase Order"]}]
	return data


@frappe.whitelist()
def make_purchase_order(source_name: str, target_doc=None):
	"""Purchase Order from a submitted RFQ, for its Vendor: the items with their Rate (expected_rate),
	Warehouse, Cost Center and dates, each remembering its RFQ line (Received / Billed Qty, see
	set_received_billed_qty)."""
	from frappe.model.mapper import get_mapped_doc

	# once approved (imogi_finance's purchase approval)
	try:
		from imogi_finance.purchase_approval import check_request
	except ImportError:
		check_request = None
	if check_request:
		check_request(source_name)
	# one Purchase Order per RFQ (a cancelled one does not count: amended / made again)
	if existing := purchase_order_of(source_name):
		frappe.throw(
			_("Request for Quotation {0} has Purchase Order {1} already.").format(
				frappe.bold(source_name), frappe.utils.get_link_to_form("Purchase Order", existing)
			),
			title=_("Purchase Order Exists"),
		)

	shipping = shipping_accounts() if frappe.db.get_value("Request for Quotation", source_name, "shipping_rule") else set()

	def set_missing_values(source, target):
		target.supplier = source.purchase_vendor
		target.set_warehouse = source.get("set_warehouse")
		from auto_trust.purchase_order import set_deliver_to

		set_deliver_to(target)
		target.schedule_date = source.schedule_date or max(
			(row.schedule_date for row in source.items if row.schedule_date), default=None
		)
		target.run_method("set_missing_values")
		carry_ppn_rounding(source, target)
		target.run_method("calculate_taxes_and_totals")

	def update_item(source, target, source_parent):
		target.rate = flt(source.get("expected_rate"))
		target.schedule_date = source.schedule_date or source_parent.schedule_date
		target.request_for_quotation_item = source.name

	doc = get_mapped_doc(
		"Request for Quotation",
		source_name,
		{
			"Request for Quotation": {
				"doctype": "Purchase Order",
				"field_map": {"name": "request_for_quotation", "vendor_address": "supplier_address"},
				"field_no_map": ["naming_series", "status", "vendor"],
				"validation": {"docstatus": ["=", 1]},
			},
			# the Shipping Rule's row is left out: the Purchase Order adds its own from the rule
			"Purchase Taxes and Charges": {
				"doctype": "Purchase Taxes and Charges",
				"reset_value": True,
				"condition": lambda row: not (row.charge_type == "Actual" and row.account_head in shipping),
			},
			"Request for Quotation Item": {
				"doctype": "Purchase Order Item",
				"field_map": {"warehouse": "warehouse", "cost_center": "cost_center", "uom": "uom"},
				"field_no_map": ["rate", "received_qty", "billed_qty"],
				"postprocess": update_item,
			},
		},
		target_doc,
		set_missing_values,
	)
	return doc


def carry_ppn_rounding(source, target):
	"""The RFQ's PPN Rounding on the Purchase Order: its PPN row the tax invoice's PPN (the rate's plus the
	rounding, a fixed amount: ERPNext takes no second row on the same account), said in its description; the
	Purchase Invoice made from it gets the same row."""
	rounding = flt(source.get("ppn_rounding"))
	if not rounding:
		return
	row = next((r for r in target.get("taxes") or [] if r.charge_type == "On Net Total" and r.add_deduct_tax != "Deduct"), None)
	if not row:
		frappe.throw(_("The Tax Template has no PPN row for the PPN Rounding."))
	row.description = _("{0} + PPN Rounding {1} (Tax Invoice {2})").format(
		row.description or row.account_head, frappe.format_value(rounding, {"fieldtype": "Currency"}), source.get("tax_invoice_no")
	)
	row.charge_type = "Actual"
	row.rate = 0
	row.tax_amount = flt(source.ppn_amount) + rounding


def purchase_order_of(request, exclude=None):
	"""The Purchase Order (draft or submitted, not cancelled) made from a Request for Quotation, if any."""
	filters = {"request_for_quotation": request, "docstatus": ["<", 2]}
	if exclude:
		filters["name"] = ["!=", exclude]
	return frappe.db.get_value("Purchase Order", filters, "name")


def check_one_purchase_order(doc, method=None):
	"""A Purchase Order of an RFQ that has another (a duplicate, a second one made): refused."""
	if doc.get("request_for_quotation") and (other := purchase_order_of(doc.request_for_quotation, exclude=doc.name)):
		frappe.throw(
			_("Request for Quotation {0} has Purchase Order {1} already: one Purchase Order per RFQ.").format(
				frappe.bold(doc.request_for_quotation), frappe.utils.get_link_to_form("Purchase Order", other)
			),
			title=_("Purchase Order Exists"),
		)


def set_purchase_order_onload(doc, method=None):
	"""For the form: its Purchase Order, if any (no Create > Purchase Order then)."""
	doc.set_onload("purchase_order", purchase_order_of(doc.name) if doc.docstatus == 1 else None)


def set_list_fields(doc, method=None):
	"""No. Polisi, Unit (car name) and Total (Qty x Rate) of the RFQ's items, for its list view."""
	from auto_trust.sales_order import car_values

	codes = [row.item_code for row in doc.get("items") or []]
	doc.license_plate = car_values(codes, "license_plate")
	doc.item_description = car_values(codes, "item_name") or ", ".join(
		dict.fromkeys(row.item_name for row in doc.get("items") or [] if row.item_name)
	) or None


def update_po_created(doc, method=None):
	"""Purchase Order submitted / cancelled: its RFQ's "PO Created" (list indicator) follows whether any
	submitted Purchase Order is made from it."""
	if not doc.get("request_for_quotation"):
		return
	has_po = frappe.db.exists("Purchase Order", {"request_for_quotation": doc.request_for_quotation, "docstatus": 1})
	frappe.db.set_value("Request for Quotation", doc.request_for_quotation, "po_created", 1 if has_po else 0, update_modified=False)


def calculate_taxes(doc, method=None):
	"""Taxes and Charges of the RFQ (as the Purchase Order's, which they are carried to): rows from the
	template when there are none yet, then each row's amount and running total from Total (Qty x Rate,
	`expected_rate`) and Grand Total. ERPNext's own calculation can't be used: it works from the items' `rate`,
	which is always 0 on an RFQ. Same as calculate_rfq_taxes in request_for_quotation.js."""
	net_total = sum(flt(row.qty) * flt(row.get("expected_rate")) for row in doc.get("items") or [])
	apply_tax_category_and_shipping(doc, net_total)
	if doc.get("taxes_and_charges") and not doc.get("taxes"):
		from erpnext.controllers.accounts_controller import get_taxes_and_charges

		for row in get_taxes_and_charges("Purchase Taxes and Charges Template", doc.taxes_and_charges) or []:
			doc.append("taxes", row)
	running = net_total
	amounts = []
	for row in doc.get("taxes") or []:
		base = net_total
		if row.charge_type == "On Net Total":
			amount = net_total * flt(row.rate) / 100
		elif row.charge_type in ("On Previous Row Amount", "On Previous Row Total") and row.row_id:
			prev = doc.taxes[int(row.row_id) - 1]
			base = amounts[int(row.row_id) - 1] if row.charge_type == "On Previous Row Amount" else flt(prev.total)
			amount = base * flt(row.rate) / 100
		else:  # Actual
			amount = flt(row.tax_amount)
		amount = flt(amount, row.precision("tax_amount"))
		amounts.append(amount)
		counted = amount if row.category != "Valuation" else 0
		running += -counted if row.add_deduct_tax == "Deduct" else counted
		row.net_amount = row.base_net_amount = base if row.charge_type != "Actual" else 0
		row.tax_amount = row.base_tax_amount = amount
		row.tax_amount_after_discount_amount = row.base_tax_amount_after_discount_amount = amount
		row.total = row.base_total = running
	doc.total = net_total
	doc.total_taxes_and_charges = running - net_total
	set_ppn_rounding(doc)
	running += flt(doc.get("ppn_rounding"))
	doc.grand_total = running
	# Rounded Total as on the Purchase Order (ERPNext's set_rounded_total)
	if cint(doc.get("disable_rounded_total")):
		doc.rounded_total = doc.rounding_adjustment = 0
	else:
		doc.rounded_total = round_based_on_smallest_currency_fraction(
			running, doc.get("currency") or frappe.get_cached_value("Company", doc.company, "default_currency"),
			doc.precision("rounded_total"),
		)
		doc.rounding_adjustment = flt(doc.rounded_total - running, doc.precision("rounding_adjustment"))
	doc.advance_paid = 0  # no advances against an RFQ
	doc.total_amount = doc.rounded_total or running


def set_ppn_rounding(doc):
	"""The PPN (the taxes added on the total, not a fixed charge) and, as the Expense Request's, its PPN Rounding:
	the tax invoice's PPN less it (within Max PPN Rounding), in the Grand Total; carried to the Purchase Order's
	PPN row (make_purchase_order). Same as calculate_rfq_taxes in request_for_quotation.js."""
	if not frappe.get_meta("Request for Quotation").has_field("ppn_rounding"):
		return
	doc.ppn_amount = sum(
		flt(row.tax_amount)
		for row in doc.get("taxes") or []
		if row.add_deduct_tax != "Deduct" and row.charge_type != "Actual" and row.category != "Valuation"
	)
	fp_ppn = 0
	if doc.get("tax_invoice"):
		# the tax invoice's figures as the register has them (imogi_finance)
		from imogi_finance.tax_invoice_check import take_from_upload

		take_from_upload(doc)
		fp_ppn = flt(doc.get("fp_ppn"))
	from imogi_finance.imogi_finance.doctype.expense_request.expense_request import ppn_rounding

	doc.ppn_rounding = ppn_rounding(doc.ppn_amount and fp_ppn, doc.ppn_amount, doc.precision("grand_total"))


@frappe.whitelist()
def get_tax_template(company: str, tax_category: str | None = None, supplier: str | None = None, date: str | None = None):
	"""Tax Template for the RFQ's Tax Category, as on a Sales Order: the Tax Rule matching the vendor and the
	category, else the purchase template of that category."""
	from erpnext.accounts.party import set_taxes

	template = set_taxes(
		supplier, "Supplier", date or nowdate(), company, tax_category=tax_category or None
	) if supplier else None
	if not template and tax_category:
		template = frappe.db.get_value(
			"Purchase Taxes and Charges Template", {"tax_category": tax_category, "company": company, "disabled": 0}
		)
	return template


def shipping_accounts():
	return set(frappe.get_all("Shipping Rule", pluck="account"))


@frappe.whitelist()
def get_shipping_charge(shipping_rule: str, net_total: float = 0):
	"""The tax row a Buying Shipping Rule adds: Fixed amount, or by the RFQ's Total (Net Total rules)."""
	rule = frappe.get_doc("Shipping Rule", shipping_rule)
	if rule.calculate_based_on == "Fixed":
		amount = flt(rule.shipping_amount)
	elif rule.calculate_based_on == "Net Total":
		amount = flt(rule.get_shipping_amount_from_rules(flt(net_total)))
	else:  # Net Weight: RFQ items carry no weight
		amount = flt(rule.get_shipping_amount_from_rules(0))
	return {
		"charge_type": "Actual",
		"account_head": rule.account,
		"cost_center": rule.cost_center,
		"description": rule.label,
		"category": "Total",
		"add_deduct_tax": "Add",
		"tax_amount": amount,
	}


def apply_tax_category_and_shipping(doc, net_total):
	"""Before the taxes are worked out: a template from the Tax Category when none is chosen, and the Shipping
	Rule's charge row (replacing the previous one; removed with the rule)."""
	if doc.get("tax_category") and not doc.get("taxes_and_charges"):
		doc.taxes_and_charges = get_tax_template(doc.company, doc.tax_category, doc.get("purchase_vendor"), doc.get("transaction_date"))
	accounts = shipping_accounts()
	rows = [row for row in doc.get("taxes") or [] if not (row.charge_type == "Actual" and row.account_head in accounts)]
	if doc.get("shipping_rule"):
		if doc.get("taxes_and_charges") and not rows:
			from erpnext.controllers.accounts_controller import get_taxes_and_charges

			rows = [doc.append("taxes", r) for r in get_taxes_and_charges("Purchase Taxes and Charges Template", doc.taxes_and_charges) or []]
		charge = get_shipping_charge(doc.shipping_rule, net_total)
		doc.set("taxes", rows)
		doc.append("taxes", charge)
	elif len(rows) != len(doc.get("taxes") or []):
		doc.set("taxes", rows)
	for i, row in enumerate(doc.get("taxes") or [], start=1):
		row.idx = i


@frappe.whitelist()
def get_shipping_rows(shipping_rule: str | None = None, net_total: float = 0):
	"""For the form (request_for_quotation.js): the Shipping Rule's charge row (None without a rule) and the
	accounts of all rules, whose rows a change of rule replaces."""
	return {
		"row": get_shipping_charge(shipping_rule, net_total) if shipping_rule else None,
		"accounts": list(shipping_accounts()),
	}
