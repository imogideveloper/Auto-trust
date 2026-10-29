import frappe
from frappe import _
from frappe.utils import date_diff, today


def set_stnk_days(doc, method=None):
	"""Days left until the STNK term (negative once it has lapsed)."""
	doc.stnk_days = date_diff(doc.stnk_term, today()) if doc.get("stnk_term") else 0


def car_name(doc):
	"""plate + brand + model + type + fuel + transmission + production year, skipping empty parts.
	Model and type use their own names (their doc names repeat the brand / model)."""
	vtype = model_doc = None
	model_link = doc.get("vehicle_model")
	if doc.get("vehicle_type"):
		vtype, type_model = frappe.db.get_value("Vehicle Type", doc.vehicle_type, ["type_name", "vehicle_model"])
		# before_naming runs ahead of validate_vehicle_model, so the model / brand may still be empty
		model_link = model_link or type_model
	if model_link:
		model_doc = frappe.db.get_value("Vehicle Model", model_link, ["model_name", "brand"], as_dict=True)
	model = model_doc and model_doc.model_name
	brand = doc.get("brand") or (model_doc and model_doc.brand)
	parts = [doc.get("license_plate"), brand, model, vtype, doc.get("fuel_type"), doc.get("transmission"),
		doc.get("production_year") or None]
	return " ".join(str(part).strip() for part in parts if part)


def set_car_item_code(doc, method=None):
	"""A new car's Item Code (its document name): its plate when bought ("B 1845 PQR"), else its Chassis Number;
	kept when the plate changes later (License Plate History). An item is one stay of the car in stock, bought
	to sold: the same car bought back is a new item, its code then the plate it comes with, or the old one with
	"-2", "-3"... when taken. Neither plate nor chassis: its name (plate, brand, model...) as before."""
	if not (doc.get("is_car") and doc.is_new()):
		return
	base = " ".join((doc.get("license_plate") or "").upper().split()) or (doc.get("chassis_number") or "").strip().upper()
	if not base:
		doc.item_code = car_name(doc) or doc.item_code
		return
	code, n = base, 1
	while frappe.db.exists("Item", code):
		n += 1
		code = f"{base}-{n}"
	doc.item_code = code


def other_units(doc):
	"""The other items of the same car (Chassis Number): its earlier / later stays in stock."""
	chassis = (doc.get("chassis_number") or "").strip()
	if not (doc.get("is_car") and chassis):
		return []
	return frappe.get_all(
		"Item", {"is_car": 1, "chassis_number": chassis, "name": ["!=", doc.name or ""]}, pluck="name", order_by="creation"
	)


def stock_of(item_code):
	return frappe.db.sql("select coalesce(sum(actual_qty), 0) from tabBin where item_code = %s", item_code)[0][0]


def validate_chassis_in_stock(doc, method=None):
	"""One car in stock once: a new item (or one in stock) of a car another item still holds in stock is refused
	(the same car twice, a mistyped Chassis Number)."""
	if not doc.is_new() and stock_of(doc.name) <= 0:
		return
	held = [name for name in other_units(doc) if stock_of(name) > 0]
	if held:
		frappe.throw(
			_("Chassis Number {0} is in stock already as {1}: one item per car while in stock.").format(
				frappe.bold(doc.chassis_number), ", ".join(frappe.utils.get_link_to_form("Item", name) for name in held)
			),
			title=_("Car In Stock"),
		)


@frappe.whitelist()
def get_unit_history(item_code: str) -> list:
	"""The car's other stays in stock (same Chassis Number): each item with when it was bought and sold (its first
	stock in, its last stock out), for the Item form's note."""
	doc = frappe.get_doc("Item", item_code)
	doc.check_permission("read")
	history = []
	for name in other_units(doc):
		moves = frappe.db.sql(
			"""select min(case when actual_qty > 0 then posting_date end), max(case when actual_qty < 0 then posting_date end)
			from `tabStock Ledger Entry` where item_code = %s and is_cancelled = 0""",
			name,
		)[0]
		history.append({"item_code": name, "bought": moves[0], "sold": moves[1], "in_stock": stock_of(name)})
	return history


def set_car_item_name(doc, method=None):
	"""A car's Item Name = car_name(); kept in step on every save."""
	if not doc.get("is_car"):
		return

	name = car_name(doc)
	if not name or name == doc.item_name:
		return

	# keep a description that only repeated the old name in step with it
	if not doc.description or doc.description.strip() in (doc.item_name, f"<p>{doc.item_name}</p>"):
		doc.description = name
	doc.item_name = name


def set_total_commission(doc, method=None):
	"""Total Commission = sum of the Commission Detail rates, leaving out cancelled lines."""
	doc.total_commission = sum(row.rate or 0 for row in doc.get("commission_detail") or [] if row.state != "Cancelled")


def set_total_repair_cost(doc, method=None):
	"""Total Repair Cost = sum of the Repair Detail cost estimations."""
	doc.total_repair_cost = sum(row.cost_estimation or 0 for row in doc.get("repair_detail") or [])


def log_license_plate(doc, method=None):
	"""Add a License Plate History row whenever the plate differs from the latest one recorded."""
	plate = (doc.get("license_plate") or "").strip()
	if not plate:
		return

	history = doc.get("license_plate_history") or []
	latest = max(history, key=lambda row: (row.changed_on or "", row.idx), default=None)
	if latest and (latest.license_plate or "").strip().upper() == plate.upper():
		return

	doc.append(
		"license_plate_history",
		{
			"license_plate": plate,
			"license_area": doc.get("license_area"),
			"stnk_owner": doc.get("stnk_owner"),
			"changed_on": today(),
		},
	)


def validate_vehicle_model(doc, method=None):
	"""Type must belong to the Model and the Model to the Brand; empty parents are taken from below."""
	if doc.get("vehicle_type"):
		type_model = frappe.db.get_value("Vehicle Type", doc.vehicle_type, "vehicle_model")
		if not doc.get("vehicle_model"):
			doc.vehicle_model = type_model
		elif doc.vehicle_model != type_model:
			frappe.throw(
				_("Type {0} belongs to model {1}, not {2}.").format(
					frappe.bold(doc.vehicle_type), frappe.bold(type_model), frappe.bold(doc.vehicle_model)
				),
				title=_("Invalid Type"),
			)

	if not doc.get("vehicle_model"):
		return

	model_brand = frappe.db.get_value("Vehicle Model", doc.vehicle_model, "brand")
	if not doc.get("brand"):
		doc.brand = model_brand
	elif doc.brand != model_brand:
		frappe.throw(
			_("Model {0} belongs to brand {1}, not {2}.").format(
				frappe.bold(doc.vehicle_model), frappe.bold(model_brand), frappe.bold(doc.brand)
			),
			title=_("Invalid Model"),
		)
