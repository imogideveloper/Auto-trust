"""The Asset dashboard's cards (auto_trust's, in place of ERPNext's): what the submitted assets cost, what has been
depreciated and what is left, and how many need attention."""

import frappe
from frappe.utils import flt


def _company(filters):
	filters = frappe.parse_json(filters) if filters else {}
	return filters.get("company") or frappe.defaults.get_user_default("Company")


def _assets(company):
	"""The company's assets in use: submitted, neither sold nor scrapped"""
	return frappe.get_all(
		"Asset",
		{"company": company, "docstatus": 1, "status": ["not in", ["Sold", "Scrapped"]]},
		["name", "net_purchase_amount", "additional_asset_cost", "value_after_depreciation"],
	)


def _card(value, fieldtype="Currency", route=None):
	"""A card's value and how it reads: a count as a number, an amount in whole rupiahs (the cards have no
	currency of their own, which would format every one as an amount with cents)"""
	return {"value": value, "fieldtype": fieldtype, "precision": 0, "route_options": {}, "route": route or ["List", "Asset"]}


@frappe.whitelist()
def active_assets(filters=None):
	return _card(len(_assets(_company(filters))), "Int")


@frappe.whitelist()
def gross_value(filters=None):
	return _card(sum(flt(a.net_purchase_amount) + flt(a.additional_asset_cost) for a in _assets(_company(filters))))


@frappe.whitelist()
def accumulated_depreciation(filters=None):
	assets = _assets(_company(filters))
	gross = sum(flt(a.net_purchase_amount) + flt(a.additional_asset_cost) for a in assets)
	return _card(gross - sum(flt(a.value_after_depreciation) for a in assets))


@frappe.whitelist()
def book_value(filters=None):
	return _card(sum(flt(a.value_after_depreciation) for a in _assets(_company(filters))))


@frappe.whitelist()
def needs_attention(filters=None):
	"""Assets out of order or with a repair still pending"""
	company = _company(filters)
	broken = set(frappe.get_all("Asset", {"company": company, "docstatus": 1, "status": "Out of Order"}, pluck="name"))
	broken |= set(frappe.get_all("Asset Repair", {"company": company, "docstatus": ["<", 2], "repair_status": "Pending"}, pluck="asset"))
	return _card(len(broken), "Int", ["List", "Asset Repair"])
