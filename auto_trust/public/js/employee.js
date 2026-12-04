// The Employee form as the boss's ERPNext (user 2026-12-04: "samain persis ... bentuk dan ukuran dan layoutnya"):
// auto_trust's own layout only. imogi_payroll restyles this form (a 180px label column, inputs as wide as the column,
// its BPJS switches moved into a row of their own - imogi_payroll_employee_form.js): its refresh / onload handler is
// not registered. It is loaded after this script, and Frappe wraps every handler (nothing to tell it by later), so
// frappe.ui.form.on skips it as it comes. Layout only: imogi_payroll's payroll logic is server side.
if (!frappe.ui.form.on._at_skip_imogi_employee_layout) {
	const on = frappe.ui.form.on;
	const skip = (doctype, fn) => doctype === "Employee" && fn?.name === "imogi_payroll_refresh";
	frappe.ui.form.on = frappe.ui.form.on_change = function (doctype, fieldname, handler) {
		if ($.isPlainObject(fieldname) && !handler) {
			fieldname = Object.fromEntries(Object.entries(fieldname).filter(([, fn]) => !skip(doctype, fn)));
		} else if (skip(doctype, handler)) {
			return;
		}
		return on.call(this, doctype, fieldname, handler);
	};
	frappe.ui.form.on._at_skip_imogi_employee_layout = true;
}

// Upah Minimum (user 2026-12-04, as the boss's form): beside UMP Region, the minimum wage BPJS is based on and where
// it comes from ("Upah minimum berlaku (dari Branch Surabaya) / KOTA SURABAYA RUNGKUT 2026 · Rp 5.032.635"); an
// empty UMP Region takes the Branch's as soon as the branch is chosen (imogi_payroll does the same on save).
function at_show_minimum_wage(frm) {
	const field = frm.fields_dict.at_ump_note;
	if (!field) return;
	frappe
		.xcall("auto_trust.employee.get_minimum_wage", { branch: frm.doc.branch, ump_region: frm.doc.ump_region })
		.then((wage) => {
			const from = {
				employee: __("dipilih di karyawan ini"),
				branch: __("dari Branch {0}", [frappe.utils.escape_html(frm.doc.branch || "")]),
				default: __("default Imogi Payroll Settings"),
			}[wage?.source];
			const html = !wage?.source
				? `<div class="text-muted">${__("Upah minimum belum diatur: pilih UMP Region atau isi UMP Region di Branch.")}</div>`
				: `<div class="text-muted">${__("Upah minimum berlaku")} (${from})</div>
					<div class="bold">${frappe.utils.escape_html(wage.region)}${wage.year ? ` ${wage.year}` : ""}
					· ${wage.amount != null ? format_currency(wage.amount, "IDR", 0) : __("nilai belum diisi")}</div>`;
			field.$wrapper.html(`<div class="at-ump-note">${html}</div>`);
		});
}

frappe.ui.form.on("Employee", {
	refresh(frm) {
		// one label column for the whole form, so every section's (and tab's) inputs start at the same x
		auto_trust.align_label_column(frm);
		// Kategori TER: its empty box shown too, as the boss's form (Tax Status starts empty on a new employee)
		auto_trust.show_when_empty(frm, ["at_ter_category"]);
		at_show_minimum_wage(frm);
	},
	async branch(frm) {
		// UMP Region follows the Branch (user 2026-12-04: "berdasarkan branch"): choosing / changing the branch sets the
		// branch's region; a branch without one leaves the current region as it is
		if (frm.doc.branch && frm.fields_dict.ump_region) {
			const { message } = await frappe.db.get_value("Branch", frm.doc.branch, "ump_region");
			if (message?.ump_region && message.ump_region !== frm.doc.ump_region)
				await frm.set_value("ump_region", message.ump_region);
		}
		at_show_minimum_wage(frm);
	},
	ump_region: at_show_minimum_wage,
	// Kategori TER follows Tax Status (PTKP) at once (set again on save: auto_trust.employee.set_ter_category)
	async tax_status(frm) {
		if (!frm.fields_dict.at_ter_category) return;
		const category = await frappe.xcall("auto_trust.employee.get_ter_category", { tax_status: frm.doc.tax_status });
		frm.set_value("at_ter_category", category || "");
	},
});
