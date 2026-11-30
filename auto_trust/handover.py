"""Handover documents of a car's Purchase Order (as Auto Trust had them in Odoo, user 2026-11-16): the papers the
seller signs when the car and its papers are handed over, between the order and its receipt. Each is a print
format of the Purchase Order (print_format/handover_*, its template in templates/print/handover/), printed one
by one from the order's Handover Documents menu, or all sent at once to the seller by email (send_files: the
PDFs attached to the order, then the email dialog with them ticked; the email keeps its own copies)."""

from concurrent.futures import ThreadPoolExecutor

import frappe
from frappe import _
from frappe.core.doctype.file.utils import get_content_hash
from frappe.utils import flt, getdate

from auto_trust.jinja import car_details, company_info

# print format -> file name of its PDF, in the order of the menu
FORMATS = (
	"Tanda Terima Kendaraan",
	"Tanda Terima Surat Kendaraan",
	"Surat Pernyataan Used Car Tidak Dalam Sengketa",
	"Surat Pernyataan Alokasi Pembayaran Kendaraan",
	"Surat Kuasa Pengambilan BPKB",
	"Surat Kuasa Handover Kendaraan",
	"Order Tarik Kendaraan",
	"Kwitansi Kosong",
)

# the car's equipment checked at pickup (Tanda Terima Kendaraan, Order Tarik Kendaraan) and its papers
# (Tanda Terima Surat Kendaraan)
EQUIPMENT = (
	"Buku Service & Buku Manual",
	"Ban Cadangan",
	"Toolkit + Dongkrak",
	"Segitiga Reflektor",
	"Kotak P3K",
	"Kunci Cadangan",
	"STNK",
)
PAPERS = ("BPKB", "STNK", "FAKTUR", "NIK", "FORM A", "KUITANSI", "FC KTP a/n STNK", "FC KTP Penjual", "Surat Kuasa", "Buku KIR")

DEFAULT_CITY = "Jakarta"


def date_text(value):
	return getdate(value).strftime("%d/%m/%Y") if value else ""


def upper(value):
	return str(value).upper() if value not in (None, "") else ""


def handover_data(doc):
	"""What the handover documents print of a Purchase Order: its seller, its car (the first car item) and dates."""
	row = next((row for row in doc.get("items") or [] if car_details(row.item_code)), None)
	car = (row and car_details(row.item_code)) or frappe._dict()
	bpkb_number = row and frappe.db.get_value("Item", row.item_code, "bpkb_number")
	brand, model, vtype = upper(car.brand), upper(car.model_name), upper(car.type_name)
	branch_address = doc.get("operating_unit") and frappe.db.get_value("Branch", doc.operating_unit, "branch_address")
	city = company_info(doc.company, branch_address).city if doc.get("company") else None
	return frappe._dict(
		company=upper(doc.get("company")),
		number=doc.name,
		date=date_text(doc.get("transaction_date")),
		pickup_date=date_text(doc.get("planned_unit_handover") or (row and row.get("handover_datetime"))),
		vendor=doc.get("supplier_name") or doc.get("supplier") or "",
		seller=doc.get("seller_name") or doc.get("supplier_name") or "",
		seller_id=doc.get("seller_id_no") or "",
		seller_address=doc.get("seller_address") or "",
		seller_phone=doc.get("seller_phone") or "-",
		stnk_owner=upper(doc.get("stnk_owner")),
		plate=upper(car.license_plate),
		year=car.production_year or "",
		color=upper(car.color),
		chassis=upper(car.chassis_number),
		engine=upper(car.engine_number),
		bpkb_number=upper(bpkb_number),
		# "AGYA 1.2 G AT" and "TOYOTA/AGYA/1.2 G AT"
		model_type=" ".join(filter(None, [model, vtype])),
		brand_model_type="/".join(filter(None, [brand, model, vtype])),
		price=flt(row.amount) if row else 0,
		city=city or DEFAULT_CITY,
		equipment=EQUIPMENT,
		papers=PAPERS,
	)


def check_order(doc):
	if doc.docstatus != 1 or doc.get("approval_status") in ("Pending Approval", "Rejected"):
		frappe.throw(_("The handover documents are made once the Purchase Order is submitted and approved."), title=_("Not Yet"))


def render_pdfs(doc, formats):
	"""The PDFs of these print formats of a document, rendered side by side (wkhtmltopdf one after another took
	~0.5 s each, user 2026-11-16: the email dialog was slow to open). As frappe.utils.pdf.get_pdf: the html and
	its options made here (they need the request), only wkhtmltopdf itself in the threads."""
	import pdfkit
	from frappe.utils.pdf import cleanup, get_wkhtmltopdf_version, prepare_options, scrub_urls
	from packaging.version import Version

	shrink = {} if Version(get_wkhtmltopdf_version()) <= Version("0.12.3") else {"disable-smart-shrinking": ""}
	jobs = []
	try:
		for print_format in formats:
			html = frappe.get_print(doc.doctype, doc.name, print_format, doc=doc, no_letterhead=1)
			html, options = prepare_options(scrub_urls(html), {})
			options.update({"disable-javascript": "", "disable-local-file-access": "", **shrink})
			jobs.append((html, options))
		with ThreadPoolExecutor(max_workers=len(jobs) or 1) as pool:
			return list(pool.map(lambda job: pdfkit.from_string(job[0], options=job[1], verbose=True), jobs))
	finally:
		for _html, options in jobs:
			cleanup(options)


@frappe.whitelist()
def send_files(name: str) -> list:
	"""The handover documents of a Purchase Order as PDFs attached to it (each made again: the order's figures as
	they are now), for the email dialog."""
	doc = frappe.get_doc("Purchase Order", name)
	doc.check_permission("read")
	check_order(doc)
	return [save_file(doc, f"{print_format} - {doc.name}.pdf", content) for print_format, content in zip(FORMATS, render_pdfs(doc, FORMATS))]


def save_file(doc, file_name, content):
	"""The PDF attached to the order: an earlier copy written over in place (deleting and attaching again put an
	"attachment removed / added" comment in the timeline for each document, every time they were sent)."""
	filters = {"attached_to_doctype": doc.doctype, "attached_to_name": doc.name, "file_name": file_name}
	old = frappe.get_all("File", filters, ["name", "file_url"], order_by="creation desc")
	# a copy whose file on disk no other File shares (Frappe reuses the file of the same content)
	if old and old[0].file_url and frappe.db.count("File", {"file_url": old[0].file_url}) == 1:
		file = frappe.get_doc("File", old[0].name)
		for extra in old[1:]:
			frappe.delete_doc("File", extra.name, ignore_permissions=True)
		with open(file.get_full_path(), "wb") as f:
			f.write(content)
		file.db_set({"file_size": len(content), "content_hash": get_content_hash(content)}, update_modified=False)
	else:
		for extra in old:
			frappe.delete_doc("File", extra.name, ignore_permissions=True)
		file = frappe.get_doc(
			{
				"doctype": "File",
				"file_name": file_name,
				"attached_to_doctype": doc.doctype,
				"attached_to_name": doc.name,
				"is_private": 1,
				"content": content,
			}
		).insert(ignore_permissions=True)
	return {"name": file.name, "file_name": file.file_name, "file_url": file.file_url, "is_private": 1}
