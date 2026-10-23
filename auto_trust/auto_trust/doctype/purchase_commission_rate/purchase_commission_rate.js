// Copyright (c) 2026, Auto Trust and contributors
// For license information, please see license.txt

// the tier columns of the chosen basis (Amount: Rp, Target Achievement: %); the other pair is hidden
const BASIS_FIELDS = {
	Amount: ["amount_start", "amount_end"],
	"Target Achievement": ["target_start", "target_end"],
};

frappe.ui.form.on("Purchase Commission Rate", {
	refresh(frm) {
		show_basis_columns(frm);
	},
	based_on(frm) {
		show_basis_columns(frm);
	},
});

function show_basis_columns(frm) {
	const grid = frm.fields_dict.rates?.grid;
	if (!grid) return;
	const shown = BASIS_FIELDS[frm.doc.based_on || "Amount"];
	for (const fieldname of Object.values(BASIS_FIELDS).flat()) {
		grid.update_docfield_property(fieldname, "hidden", shown.includes(fieldname) ? 0 : 1);
	}
	// rebuild the header and every row from the docfields (refresh alone keeps the rows already drawn with the
	// old columns, so header and rows went out of step)
	grid.reset_grid();
}
