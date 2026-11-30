// Vehicle Log (user, 2026-11-09: "field2 masing2 section gak simetris posisinya"):
// - one label column for the whole form (its widest label, align_label_column), so the inputs of every section
//   (Vehicle, Odometer Reading, Refuelling Details, Service Details) and of both columns start at the same x
// - every input one width (the widest it needs: a value shown, at least INPUT_MIN), so they end at the same x too,
//   instead of each sized by its own value (form_field_fit.js) or, read-only, the whole column (Model, Make)
// - the fuel by its receipt: Total Struk typed, Harga per Liter (HRMS's price, read-only) = Total Struk ÷ Fuel Qty as
//   they are typed (worked out again on save: auto_trust/vehicle_log.py)
// In the bundle (not a doctype_js), as company_form.js. Vehicle Log only: every rule is scoped to its form.
(() => {
	const DOCTYPE = "Vehicle Log";
	const INPUT_MIN = 240;
	const INPUT_EXTRA = 44; // the input's padding and a link's open / clear buttons
	const SHOWN_EMPTY = ["model", "make", "last_odometer", "price"];
	const SKIP = ["Check", "Table", "HTML", "Code", "Text Editor", "Small Text", "Text", "Section Break", "Column Break"];

	function equal_inputs(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const canvas = (auto_trust._vl_canvas ||= document.createElement("canvas")).getContext("2d");
		let widest = INPUT_MIN;
		for (const field of Object.values(frm.fields_dict)) {
			if (!field?.df || SKIP.includes(field.df.fieldtype) || field.df.hidden) continue;
			const el = field.$wrapper?.get(0);
			if (!el?.matches(".form-column > form > .frappe-control")) continue;
			const input = el.querySelector("input, select, .control-value, .like-disabled-input");
			if (!input) continue;
			const style = getComputedStyle(input);
			canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			const shown = el.querySelector(".control-value")?.textContent?.trim() || "";
			const text = [String(frm.doc[field.df.fieldname] ?? ""), shown].reduce((a, b) => (b.length > a.length ? b : a), "");
			widest = Math.max(widest, canvas.measureText(text).width + INPUT_EXTRA);
		}
		wrapper.style.setProperty("--at-vl-input", `${Math.ceil(widest)}px`);
	}

	$(document).on("form-refresh", (e, frm) => {
		if (frm?.doctype !== DOCTYPE) return;
		// the fields filled from the plate (Model, Make, Last Odometer Value) shown also before one is chosen, as
		// on a saved log (user, 2026-11-09): Frappe hides read-only fields while empty
		auto_trust.keep_empty_fields(frm, SHOWN_EMPTY);
		SHOWN_EMPTY.forEach((fieldname) => frm.fields_dict[fieldname]?.refresh());
		frm.layout?.refresh_sections?.();
		auto_trust.align_label_column(frm);
		setTimeout(() => equal_inputs(frm), 0);
		if (!frm._at_vl_dirty) {
			frm._at_vl_dirty = true;
			$(frm.wrapper).on("dirty", frappe.utils.debounce(() => equal_inputs(frm), 150));
		}
	});

	// Harga per Liter from Total Struk ÷ Fuel Qty
	const set_price = (frm) => {
		const qty = flt(frm.doc.fuel_qty);
		const price = qty ? flt(flt(frm.doc.at_fuel_total) / qty, precision("price", frm.doc)) : 0;
		if (flt(frm.doc.price) !== price) frm.set_value("price", price);
	};
	frappe.ui.form.on(DOCTYPE, { fuel_qty: set_price, at_fuel_total: set_price });
})();
