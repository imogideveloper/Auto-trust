"""Warehouses grouped by Warehouse Type (user, 2026-11-05): Cabang (the branches' 000 - Head Office ... 009), Pihak Luar (Auto2000,
Lelang, Bengkel Luar), Internal (Stores, Showroom, WIP, Finished Goods), Transit. A warehouse is where a unit is; its
owner is the item's Cabang Pemilik (Item.showroom, a Branch), each Branch's own warehouse (Branch.warehouse) telling
when a unit is away from its owner (report_stock_common.js). Insert-only: types made when missing, a warehouse's
type set only when empty (edited in the UI). The old types named after the branches are left, unused."""

import frappe

GROUPS = {
	"Cabang": [
		"000 - Head Office",
		"001 - Bintaro",
		"002 - Kalimalang",
		"003 - Cibinong",
		"004 - Bandung Cibiru",
		"005 - Karawang",
		"006 - Surabaya",
		"007 - Medan",
		"008 - Bumi Serpong Damai",
		"009 - Balikpapan MT Haryono",
	],
	"Pihak Luar": ["Auto2000", "Lelang", "Other (Bengkel Luar)"],
	"Internal": ["Stores", "Showroom", "Work In Progress", "Finished Goods"],
	"Transit": ["Goods In Transit"],
}

def warehouse_of(base: str) -> str | None:
	"""the warehouse named base, in any company ("001 - Bintaro" → "AAT-001 Bintaro - AT")"""
	return frappe.db.get_value("Warehouse", {"name": ["like", f"{base} - %"], "is_group": 0}, "name")


def execute():
	for warehouse_type, bases in GROUPS.items():
		if not frappe.db.exists("Warehouse Type", warehouse_type):
			frappe.get_doc({"doctype": "Warehouse Type"}).insert(ignore_permissions=True, set_name=warehouse_type)
		for base in bases:
			warehouse = warehouse_of(base)
			if warehouse and not frappe.db.get_value("Warehouse", warehouse, "warehouse_type"):
				frappe.db.set_value("Warehouse", warehouse, "warehouse_type", warehouse_type, update_modified=False)

