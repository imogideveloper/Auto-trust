"""Helpers for the print formats (registered as Jinja methods in hooks.py)."""

import frappe
from frappe.utils import flt, getdate

MONTHS = [
	"Januari", "Februari", "Maret", "April", "Mei", "Juni",
	"Juli", "Agustus", "September", "Oktober", "November", "Desember",
]
MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]


def tanggal(date, long=False):
	"""A date in Indonesian: "31 Agu 2026", or "31 Agustus 2026" with long=True."""
	if not date:
		return ""
	date = getdate(date)
	return f"{date.day} {(MONTHS if long else MONTHS_SHORT)[date.month - 1]} {date.year}"


UNITS = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"]


def _words(n):
	if n < 12:
		return UNITS[n]
	if n < 20:
		return f"{UNITS[n - 10]} Belas"
	if n < 100:
		return f"{UNITS[n // 10]} Puluh {_words(n % 10)}".strip()
	if n < 200:
		return f"Seratus {_words(n - 100)}".strip()
	if n < 1000:
		return f"{UNITS[n // 100]} Ratus {_words(n % 100)}".strip()
	if n < 2000:
		return f"Seribu {_words(n - 1000)}".strip()
	for size, name in ((10**12, "Triliun"), (10**9, "Miliar"), (10**6, "Juta"), (10**3, "Ribu")):
		if n >= size:
			return f"{_words(n // size)} {name} {_words(n % size)}".strip()
	return ""


def terbilang(amount, currency="Rupiah"):
	"""An amount in Indonesian words: 145000000 -> "Seratus Empat Puluh Lima Juta Rupiah"
	(sen, if any, are added: "... Rupiah Lima Puluh Sen")."""
	amount = round(flt(amount), 2)
	whole, cents = int(amount), round((amount - int(amount)) * 100)
	words = f"{_words(whole) or 'Nol'} {currency}"
	if cents:
		words += f" {_words(cents)} Sen"
	return words


def car_details(item_code):
	"""The vehicle details of a car item (None for other items), with the Model / Type names instead of
	their document names (which repeat the brand / model)."""
	item = frappe.db.get_value(
		"Item",
		item_code,
		[
			"is_car", "license_plate", "brand", "vehicle_model", "vehicle_type", "transmission", "fuel_type",
			"production_year", "color", "chassis_number", "engine_number",
		],
		as_dict=True,
	)
	if not item or not item.is_car:
		return None
	item.model_name = item.vehicle_model and frappe.db.get_value("Vehicle Model", item.vehicle_model, "model_name")
	item.type_name = item.vehicle_type and frappe.db.get_value("Vehicle Type", item.vehicle_type, "type_name")
	return item


def invoice_payments(invoice):
	"""The payments settled against a Sales Invoice (from the Payment Ledger), oldest first:
	date, method (Mode of Payment), reference (cheque / transfer no.) and amount."""
	entries = frappe.get_all(
		"Payment Ledger Entry",
		filters={
			"against_voucher_type": "Sales Invoice",
			"against_voucher_no": invoice,
			"voucher_type": ["!=", "Sales Invoice"],
			"delinked": 0,
			"docstatus": 1,
		},
		fields=["voucher_type", "voucher_no", "posting_date", "amount"],
		order_by="posting_date asc, creation asc",
	)
	payments = {}
	for entry in entries:
		payment = payments.setdefault(
			(entry.voucher_type, entry.voucher_no),
			frappe._dict(date=entry.posting_date, method=entry.voucher_type, reference=entry.voucher_no, amount=0),
		)
		payment.amount -= flt(entry.amount)  # payments reduce the receivable: negative in the ledger
		if entry.voucher_type == "Payment Entry":
			mode, reference = frappe.db.get_value("Payment Entry", entry.voucher_no, ["mode_of_payment", "reference_no"])
			payment.method = mode or payment.method
			payment.reference = reference or payment.reference
	return [payment for payment in payments.values() if payment.amount]


def company_info(company, address=None):
	"""Contact details for a document's header / footer: the given (or the company's default) address
	as lines, its city, and the company's phone, email and website."""
	info = frappe.db.get_value("Company", company, ["company_name", "phone_no", "email", "website"], as_dict=True) or frappe._dict()
	if not address:
		from erpnext.setup.doctype.company.company import get_default_company_address

		address = get_default_company_address(company)
	lines, info.city = [], None
	if address:
		addr = frappe.db.get_value(
			"Address", address, ["address_line1", "address_line2", "city", "pincode", "country"], as_dict=True
		)
		if addr:
			info.city = addr.city
			city = " ".join(filter(None, [addr.city, addr.pincode]))
			lines = [addr.address_line1, addr.address_line2, ", ".join(filter(None, [city, addr.country]))]
	info.address_lines = [line for line in lines if line]
	return info


def address_parts(address):
	"""An Address split for forms: street (lines + city), postal code and phone."""
	if not address:
		return frappe._dict(street="", pincode="", phone="")
	addr = frappe.db.get_value(
		"Address", address, ["address_line1", "address_line2", "city", "pincode", "phone"], as_dict=True
	) or frappe._dict()
	street = ", ".join(filter(None, [addr.address_line1, addr.address_line2, addr.city]))
	return frappe._dict(street=street, pincode=addr.pincode or "", phone=addr.phone or "")


def payment_purpose(payment):
	"""What a Payment Entry pays for, for the receipt ("Untuk pembayaran"): the cars (or else the items) of
	the invoices / orders it is allocated to, and those documents' numbers.
	Car: title "TOYOTA AGYA 1.2 G BENSIN-AT", plate "B 2726 FOI", extra "WHITE, 2024"."""
	lines, invoices, orders = [], [], []
	for ref in payment.get("references") or []:
		if ref.reference_doctype not in ("Sales Invoice", "Sales Order"):
			continue
		(invoices if ref.reference_doctype == "Sales Invoice" else orders).append(ref.reference_name)
		for row in frappe.get_all(
			f"{ref.reference_doctype} Item", {"parent": ref.reference_name}, ["item_code", "item_name"], order_by="idx"
		):
			car = car_details(row.item_code)
			if car:
				name = car.vehicle_type or row.item_name
				# the transmission once: type names often carry it already ("Avanza 1.5 G CVT")
				transmission = car.transmission if car.transmission and car.transmission not in name.split() else None
				line = frappe._dict(
					title=" ".join(filter(None, [name, "-".join(filter(None, [car.fuel_type, transmission]))])).upper(),
					plate=(car.license_plate or "").upper(),
					extra=", ".join(str(v) for v in [(car.color or "").upper(), car.production_year] if v),
					is_car=True,
				)
			else:
				line = frappe._dict(title=(row.item_name or row.item_code).upper(), plate="", extra="", is_car=False)
			if line not in lines:
				lines.append(line)
	# cars first: accessories / services sold with them are not what the receipt is for
	cars = [line for line in lines if line.is_car]
	return frappe._dict(lines=cars or lines, invoices=list(dict.fromkeys(invoices)), orders=list(dict.fromkeys(orders)))
