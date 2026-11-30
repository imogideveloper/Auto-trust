"""Stock per owner branch (user, 2026-11-05: "jumlah stok milik cabang"): for each Branch, the units it owns (the
item's Cabang Pemilik, Item.showroom) in stock now, wherever they stand, and their value; how many stand at its own
warehouse (Branch.warehouse) and how many are dititip at another (Di Cabang Lain, and where: Posisi); and how many
other branches' units stand at its warehouse (Unit Tamu). From the stock now (Bin), not as on a date. Items without an owner (accessories)
are not counted."""

from collections import defaultdict

import frappe
from frappe import _
from frappe.utils import flt


def execute(filters=None):
	filters = frappe._dict(filters or {})
	return columns(), data(filters)


def columns():
	return [
		# (the Branch for its link, hidden; shown without "Toyota Trust", the whole on hover: the .js)
		{"label": _("Branch"), "fieldname": "branch", "fieldtype": "Link", "options": "Branch", "hidden": 1},
		{"label": _("Cabang Pemilik"), "fieldname": "cabang", "fieldtype": "Data", "width": 180},
		{"label": _("Unit"), "fieldname": "units", "fieldtype": "Int", "width": 80},
		{"label": _("Nilai"), "fieldname": "value", "fieldtype": "Currency", "precision": 0, "width": 160},
		{"label": _("Di Cabang"), "fieldname": "home_units", "fieldtype": "Int", "width": 100},
		# (their value on hover)
		{"label": _("Di Cabang Lain"), "fieldname": "away_units", "fieldtype": "Int", "width": 120},
		{"label": _("Nilai di Cabang Lain"), "fieldname": "away_value", "fieldtype": "Currency", "precision": 0, "hidden": 1},
		{"label": _("Posisi"), "fieldname": "away_at", "fieldtype": "Data", "width": 200},
		# other branches' units standing at this branch's warehouse
		{"label": _("Unit Tamu"), "fieldname": "guest_units", "fieldtype": "Int", "width": 100},
	]


def short(warehouse: str) -> str:
	return warehouse.rsplit(" - ", 1)[0] if " - " in warehouse else warehouse


def data(filters):
	conditions = ["b.actual_qty > 0", "ifnull(i.showroom, '') != ''"]
	values = {}
	if filters.company:
		conditions.append("w.company = %(company)s")
		values["company"] = filters.company
	if filters.item_group:
		groups = frappe.db.get_descendants("Item Group", filters.item_group) + [filters.item_group]
		conditions.append("i.item_group in %(groups)s")
		values["groups"] = tuple(groups)

	stock = frappe.db.sql(
		f"""
		select b.item_code, b.warehouse, b.actual_qty, b.stock_value, i.showroom as owner
		from `tabBin` b
		join `tabItem` i on i.name = b.item_code
		join `tabWarehouse` w on w.name = b.warehouse
		where {" and ".join(conditions)}
		""",
		values,
		as_dict=True,
	)

	homes = {row.name: row.warehouse for row in frappe.get_all("Branch", fields=["name", "warehouse"])}
	by_home = {warehouse: branch for branch, warehouse in homes.items() if warehouse}
	rows = {branch: frappe._dict(branch=branch, units=0, value=0, home_units=0, away_units=0, away_value=0, guest_units=0) for branch in homes}
	away_at = defaultdict(lambda: defaultdict(float))

	for entry in stock:
		row = rows.setdefault(entry.owner, frappe._dict(branch=entry.owner, units=0, value=0, home_units=0, away_units=0, away_value=0, guest_units=0))
		qty, value = flt(entry.actual_qty), flt(entry.stock_value)
		row.units += qty
		row.value += value
		if entry.warehouse == homes.get(entry.owner):
			row.home_units += qty
		else:
			row.away_units += qty
			row.away_value += value
			away_at[entry.owner][short(entry.warehouse)] += qty
			host = by_home.get(entry.warehouse)
			if host and host in rows:
				rows[host].guest_units += qty

	for branch, places in away_at.items():
		rows[branch].away_at = ", ".join(f"{place} ({int(qty) if float(qty).is_integer() else qty})" for place, qty in sorted(places.items()))

	for row in rows.values():
		row.cabang = (row.branch or "").removeprefix("Toyota Trust ")

	# the branches in their warehouses' order (AAT-000 HO, AAT-001 Bintaro ...), those without one last
	result = sorted(rows.values(), key=lambda row: (homes.get(row.branch) or "~", row.branch or ""))

	# a Total row of ours (bold: the .js), not the report's add_total_row (its row came in among the branches, under
	# the hidden Branch column, counted twice)
	total = frappe._dict(cabang=_("Total"), is_total=1)
	for fieldname in ("units", "value", "home_units", "away_units", "away_value", "guest_units"):
		total[fieldname] = sum(flt(row[fieldname]) for row in result)
	return [*result, total]
