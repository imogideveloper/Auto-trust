"""An Asset Depreciation Schedule's summary for its list (asset_depreciation_schedule_list.js): its asset (name,
category, location), how far it is booked (journal entries made of all, the opening ones counted), its book value now
and its next date to book. Kept on the schedule: on save, and when a depreciation entry is booked or cancelled (Journal
Entry, which links its rows itself) or its asset moves / changes."""

import frappe
from frappe.utils import flt

ASSET_FIELDS = ("asset_name", "asset_category", "location")


def summary_of(doc) -> dict:
	"""the summary of a schedule (a document, its rows loaded)"""
	rows = sorted(doc.get("depreciation_schedule") or [], key=lambda row: row.idx)
	booked = [row for row in rows if row.journal_entry]
	accumulated = flt(booked[-1].accumulated_depreciation_amount) if booked else flt(doc.opening_accumulated_depreciation)
	opening = doc.opening_number_of_booked_depreciations or 0
	asset = frappe.db.get_value("Asset", doc.asset, ASSET_FIELDS, as_dict=True) or {}
	return {
		**{field: asset.get(field) for field in ASSET_FIELDS},
		"booked_depreciations": opening + len(booked),
		"depreciation_count": opening + len(rows),
		"book_value": flt(doc.net_purchase_amount) - accumulated,
		"next_depreciation_date": next((row.schedule_date for row in rows if not row.journal_entry), None),
	}


def set_summary(doc, method=None):
	doc.update(summary_of(doc))


def refresh(names):
	"""the summaries of these schedules, as they are now in the database"""
	for name in set(names):
		doc = frappe.get_doc("Asset Depreciation Schedule", name)
		frappe.db.set_value(doc.doctype, name, summary_of(doc), update_modified=False)


def schedules_of(assets):
	return frappe.get_all("Asset Depreciation Schedule", filters={"asset": ["in", list(assets)]}, pluck="name") if assets else []


def refresh_of_journal_entry(doc, method=None):
	"""a depreciation entry booked / cancelled: its assets' schedules"""
	assets = {row.reference_name for row in doc.accounts if row.reference_type == "Asset" and row.reference_name}
	refresh(schedules_of(assets))


def refresh_of_asset(doc, method=None):
	refresh(schedules_of({doc.name}))


def refresh_of_asset_movement(doc, method=None):
	refresh(schedules_of({row.asset for row in doc.assets if row.asset}))
