// Buying a used car (Purchase Type Acquisition, user 2026-11-12): from a person mostly, so its Tax Category starts
// at Non PPN (no PPN); a PKP seller's is picked by hand: PPN Mobil Bekas (1.1%, into the car's cost). Only when the
// category is still empty: one chosen stays. Also on save (purchase_order.py set_acquisition_tax_category).
(() => {
	const DEFAULTS = { Acquisition: "Non PPN" };
	for (const doctype of ["Request for Quotation", "Purchase Order", "Purchase Invoice"]) {
		frappe.ui.form.on(doctype, {
			purchase_type(frm) {
				const category = DEFAULTS[frm.doc.purchase_type];
				if (category && !frm.doc.tax_category && frm.doc.docstatus === 0) frm.set_value("tax_category", category);
			},
		});
	}
})();
