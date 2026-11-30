"""An Asset Capitalization's summary for its list (asset_capitalization_list.js): its target asset's category and
location (branch), and what it capitalizes ("4 stok · 1 jasa"). Kept on the capitalization on save / submit."""

import frappe
from frappe import _

ASSET_FIELDS = ("asset_category", "location")


def summary_of(doc) -> dict:
	asset = (
		frappe.db.get_value("Asset", doc.target_asset, ASSET_FIELDS, as_dict=True) if doc.target_asset else None
	) or {}
	parts = [
		(len(doc.get("stock_items") or []), _("stok")),
		(len(doc.get("asset_items") or []), _("aset")),
		(len(doc.get("service_items") or []), _("jasa")),
	]
	return {
		**{field: asset.get(field) for field in ASSET_FIELDS},
		"components": " · ".join(f"{count} {label}" for count, label in parts if count),
	}


def set_summary(doc, method=None):
	doc.update(summary_of(doc))


def refresh_all():
	for name in frappe.get_all("Asset Capitalization", pluck="name"):
		doc = frappe.get_doc("Asset Capitalization", name)
		frappe.db.set_value(doc.doctype, name, summary_of(doc), update_modified=False)
