"""A Stock Entry's warehouses for its list (stock_entry_list.js): where its goods come from and go to ("Dari" / "Ke").
The header's default warehouse when set, else its rows' ("Stores - AT", or "Stores - AT +1" when the rows name more
than one). Kept on the entry on save / submit."""

import frappe


def _summary(header: str | None, rows: list[str | None]) -> str | None:
	if header:
		return header
	warehouses = list(dict.fromkeys(w for w in rows if w))
	if not warehouses:
		return None
	return warehouses[0] + (f" +{len(warehouses) - 1}" if len(warehouses) > 1 else "")


def summary_of(doc) -> dict:
	items = doc.get("items") or []
	return {
		"source_warehouses": _summary(doc.from_warehouse, [row.s_warehouse for row in items]),
		"target_warehouses": _summary(doc.to_warehouse, [row.t_warehouse for row in items]),
	}


def set_summary(doc, method=None):
	doc.update(summary_of(doc))


def refresh_all():
	for name in frappe.get_all("Stock Entry", pluck="name"):
		doc = frappe.get_doc("Stock Entry", name)
		frappe.db.set_value(doc.doctype, name, summary_of(doc), update_modified=False)
