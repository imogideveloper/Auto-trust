frappe.ui.form.on("Item", {
	setup(frm) {
		frm.set_query("vehicle_model", () => ({
			filters: { disabled: 0, ...(frm.doc.brand ? { brand: frm.doc.brand } : {}) },
		}));
		frm.set_query("vehicle_type", () => ({
			filters: {
				disabled: 0,
				...(frm.doc.vehicle_model
					? { vehicle_model: frm.doc.vehicle_model }
					: frm.doc.brand
					? { brand: frm.doc.brand }
					: {}),
			},
		}));
	},
	// The stored value is set on save (see item.py); recount it for today without dirtying the form.
	refresh(frm) {
		frm.toggle_enable(["item_name", "item_code"], !frm.doc.is_car);
		// no Standard Selling Rate (user 2026-11-16: shown on a new item only, gone once saved; prices are kept in
		// Item Price, from the Connections tab). Hidden by a property setter too, but ERPNext's refresh shows it again
		// to whoever can create an Item Price.
		frm.toggle_display("standard_rate", false);
		show_stnk_days(frm);
		show_unit_history(frm);
		auto_trust.show_when_empty(frm, [
			"hybris_sync_date", "hybris_sync_message", "hybris_sync_log",
			"m88_sync_date", "m88_sync_message", "m88_product_code", "m88_display_status", "m88_sync_log",
			"qontak_id", "qontak_sync_date", "qontak_sync_message", "qontak_sync_log", "qontak_sync_payload",
		]);
		// Qontak's Sync is the tab's main action (a solid button, unlike the Resync ones)
		frm.fields_dict.qontak_sync_button?.$input?.removeClass("btn-default").addClass("btn-primary");
	},
	stnk_term(frm) {
		show_stnk_days(frm);
	},
	async brand(frm) {
		if (!frm.doc.vehicle_model) return;
		const { message } = await frappe.db.get_value("Vehicle Model", frm.doc.vehicle_model, "brand");
		if (message?.brand !== frm.doc.brand) frm.set_value("vehicle_model", "");
	},
	async vehicle_model(frm) {
		if (frm.doc.vehicle_type) {
			const { message } = await frappe.db.get_value("Vehicle Type", frm.doc.vehicle_type, "vehicle_model");
			if (message?.vehicle_model !== frm.doc.vehicle_model) frm.set_value("vehicle_type", "");
		}
		if (!frm.doc.vehicle_model || frm.doc.brand) return;
		const { message } = await frappe.db.get_value("Vehicle Model", frm.doc.vehicle_model, "brand");
		if (message?.brand) frm.set_value("brand", message.brand);
	},
	// Placeholders until the API connections exist: say so instead of silently doing nothing.
	hybris_resync() {
		integration_not_configured("Hybris");
	},
	m88_resync() {
		integration_not_configured("Mobil 88");
	},
	qontak_sync_button() {
		integration_not_configured("Qontak");
	},
	async vehicle_type(frm) {
		if (!frm.doc.vehicle_type || frm.doc.vehicle_model) return;
		const { message } = await frappe.db.get_value("Vehicle Type", frm.doc.vehicle_type, "vehicle_model");
		if (message?.vehicle_model) frm.set_value("vehicle_model", message.vehicle_model);
	},
});

// a car's other stays in stock (the same Chassis Number: bought back, a new item each time), linked
async function show_unit_history(frm) {
	frm.set_intro("");
	if (frm.is_new() || !frm.doc.is_car || !frm.doc.chassis_number) return;
	const units = await frappe.xcall("auto_trust.item.get_unit_history", { item_code: frm.doc.name });
	if (!units?.length || frm.doc.name !== cur_frm?.doc?.name) return;
	const day = (value) => (value ? frappe.datetime.str_to_user(value) : null);
	const lines = units.map((unit) => {
		const when = unit.in_stock > 0
			? __("in stock")
			: [day(unit.bought) && __("bought {0}", [day(unit.bought)]), day(unit.sold) && __("sold {0}", [day(unit.sold)])].filter(Boolean).join(", ");
		return `${frappe.utils.get_form_link("Item", unit.item_code, true)}${when ? ` (${when})` : ""}`;
	});
	frm.set_intro(__("The same car (Chassis Number) as: {0}", [lines.join("; ")]), "blue");
}

function show_stnk_days(frm) {
	const days = frm.doc.stnk_term ? frappe.datetime.get_day_diff(frm.doc.stnk_term, frappe.datetime.get_today()) : 0;
	if (frm.doc.stnk_days !== days) {
		frm.doc.stnk_days = days;
		frm.refresh_field("stnk_days");
	}
}

function integration_not_configured(name) {
	frappe.msgprint({
		title: name,
		indicator: "orange",
		message: __("Integrasi {0} belum dikonfigurasi. Sync akan mengirim data item ke {0} setelah koneksi API disiapkan.", [name]),
	});
}

frappe.ui.form.on("Item Commission Detail", {
	// new lines start from the item's purchase order and plate, dated today
	commission_detail_add(frm, cdt, cdn) {
		frappe.model.set_value(cdt, cdn, {
			purchase_order: frm.doc.commission_purchase_order,
			nomor_polisi: frm.doc.license_plate,
			date: frappe.datetime.get_today(),
		});
	},
	commission_detail_remove: set_total_commission,
	rate: set_total_commission,
	state: set_total_commission,
});

// mirrors item.py set_total_commission so the total updates before saving
function set_total_commission(frm) {
	const total = (frm.doc.commission_detail || [])
		.filter((row) => row.state !== "Cancelled")
		.reduce((sum, row) => sum + flt(row.rate), 0);
	frm.set_value("total_commission", total);
}

frappe.ui.form.on("Item Repair Detail", {
	repair_detail_remove: set_total_repair_cost,
	cost_estimation: set_total_repair_cost,
});

// mirrors item.py set_total_repair_cost so the total updates before saving
function set_total_repair_cost(frm) {
	const total = (frm.doc.repair_detail || []).reduce((sum, row) => sum + flt(row.cost_estimation), 0);
	frm.set_value("total_repair_cost", total);
}

// A car's Item Name (and a new car's Item Code) is built from its registration and spec (also set on save, see item.py)
const CAR_NAME_FIELDS = ["is_car", "license_plate", "brand", "vehicle_model", "vehicle_type", "fuel_type", "transmission", "production_year"];

frappe.ui.form.on("Item", Object.fromEntries(CAR_NAME_FIELDS.map((f) => [f, set_car_item_name])));

async function set_car_item_name(frm) {
	frm.toggle_enable(["item_name", "item_code"], !frm.doc.is_car);
	if (!frm.doc.is_car) return;

	const title = async (doctype, name, field) =>
		name ? (await frappe.db.get_value(doctype, name, field)).message?.[field] : null;
	const parts = [
		frm.doc.license_plate,
		frm.doc.brand,
		await title("Vehicle Model", frm.doc.vehicle_model, "model_name"),
		await title("Vehicle Type", frm.doc.vehicle_type, "type_name"),
		frm.doc.fuel_type,
		frm.doc.transmission,
		frm.doc.production_year || null,
	];
	const name = parts.filter(Boolean).map((p) => String(p).trim()).join(" ");
	if (name && name !== frm.doc.item_name) frm.set_value("item_name", name);
	// a new car's Item Code (its document name) uses the same format (also set on save: set_car_item_code)
	if (name && frm.doc.__islocal && name !== frm.doc.item_code) frm.set_value("item_code", name);
}

// key fields in the record header (form_header.js)
frappe.provide("auto_trust.form_header_fields");
auto_trust.form_header_fields["Item"] = [
	"item_group",
	{
		label: "Category",
		value: (doc) =>
			[
				["is_car", "Car"],
				["is_service", "Service"],
				["is_accessory", "Accessory"],
				["is_bundle", "Bundle"],
			]
				.filter(([fieldname]) => doc[fieldname])
				.map(([, label]) => __(label))
				.join(", "),
	},
	"stock_uom",
	{
		label: "Status",
		value: (doc) =>
			doc.disabled
				? `<span class="indicator-pill red">${__("Disabled")}</span>`
				: `<span class="indicator-pill green">${__("Enabled")}</span>`,
	},
];
