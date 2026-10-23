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
	"""A new car's Item Code (its document name) follows the same format as its Item Name."""
	if doc.get("is_car") and doc.is_new():
		doc.item_code = car_name(doc) or doc.item_code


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
