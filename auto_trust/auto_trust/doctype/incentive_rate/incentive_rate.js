// Copyright (c) 2026, Auto Trust and contributors
// For license information, please see license.txt

// Incentive Rate: the team preparing a unit for resale, per Job Title: Rate (Rp) or Rate (%), by Rate Type
frappe.ui.form.on("Incentive Rate", {
	rate_type(frm) {
		// the other one is cleared on save (validate)
		frm.set_value(frm.doc.rate_type === "Percentage" ? "rate" : "rate_percentage", 0);
	},
});
