"""Vehicle Log, Auto Trust's additions:
- the fuel by its receipt (user, 2026-11-09): the user types Total Struk (at_fuel_total, what the receipt says), the
  price per litre (Harga per Liter, HRMS's price, read-only) is worked out from it: Total Struk ÷ Fuel Qty. HRMS's
  Expense Claim from a log still takes price × qty.
- its summary for the list (vehicle_log_list.js, user 2026-11-09): what the log bought ("BBM 45 L", "Servis · Engine
  Oil +1", both joined by " · ", shown on hover) and what it cost (the receipt's total plus the services' amounts).
Kept on the log on save / submit."""

import frappe
from frappe import _
from frappe.utils import flt, fmt_money


def set_fuel_price(doc):
	qty, total = flt(doc.fuel_qty), flt(doc.get("at_fuel_total"))
	if total and not qty:
		frappe.throw(_("Isi Fuel Qty (liter) untuk Total Struk {0}.").format(fmt_money(total, currency="IDR")))
	if qty and not total:
		frappe.throw(_("Isi Total Struk untuk {0} liter BBM.").format(f"{qty:g}"))
	doc.price = flt(total / qty, doc.precision("price")) if qty else 0


def fuel_cost(doc) -> float:
	# (the receipt's own total when typed: price × qty may be off by the price's rounding)
	return flt(doc.get("at_fuel_total")) or flt(doc.fuel_qty) * flt(doc.price)


def summary_of(doc) -> dict:
	parts = []
	if flt(doc.fuel_qty):
		parts.append(f"BBM {fmt_money(flt(doc.fuel_qty), precision=0 if flt(doc.fuel_qty).is_integer() else 1)} L")
	services = [row.service_item for row in doc.get("service_detail") or [] if row.service_item]
	if services:
		parts.append(f"Servis · {services[0]}" + (f" +{len(services) - 1}" if len(services) > 1 else ""))
	cost = fuel_cost(doc) + sum(flt(row.expense_amount) for row in doc.get("service_detail") or [])
	return {"at_summary": " · ".join(parts) or None, "at_total_cost": cost}


def set_summary(doc, method=None):
	set_fuel_price(doc)
	doc.update(summary_of(doc))


def refresh_all():
	for name in frappe.get_all("Vehicle Log", pluck="name"):
		doc = frappe.get_doc("Vehicle Log", name)
		frappe.db.set_value(doc.doctype, name, summary_of(doc), update_modified=False)
