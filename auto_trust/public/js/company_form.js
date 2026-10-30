// Company (user, 2026-10-29/30: "field2nya banyak yg gak simetris"):
// - one label column per tab (its widest label), so the inputs of every section on a tab, and of both its columns,
//   start at the same x; per tab, so the Accounts tab's long labels don't widen the Details tab's column; the
//   checkboxes (settings worded as sentences) left out of it
// - every input on a tab as wide as the widest it needs (its value, "1131.0010 - Piutang Dagang - AT"), so they
//   end at the same x too, instead of each sized by its own value (form_field_fit.js)
// - below 1440px the tabs but Details in one column (auto_trust.bundle.css), so those values fit whole
// In the bundle (not a doctype_js): the browser keeps a doctype's own scripts cached with its meta, and an older
// copy left the form unaligned; the bundle is fetched anew with every build.
(() => {
	$(document).on("form-refresh", (e, frm) => {
		if (frm?.doctype !== "Company") return;
		auto_trust.align_label_column(frm, { per_tab: true, skip_checks: true });
		setTimeout(() => equal_inputs(frm), 0);
	});

	const INPUT_MIN = 200;
	const INPUT_EXTRA = 44; // the input's padding and a link's open / clear buttons

	function equal_inputs(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const canvas = document.createElement("canvas").getContext("2d");
		for (const pane of wrapper.querySelectorAll(".tab-pane")) {
			let widest = INPUT_MIN;
			for (const control of pane.querySelectorAll(".form-column > form > .frappe-control:not(.hide-control)")) {
				const field = frm.fields_dict[control.dataset.fieldname];
				if (!field || ["Check", "Table", "HTML", "Code", "Text Editor", "Small Text", "Text"].includes(field.df.fieldtype)) continue;
				const input = control.querySelector("input, select");
				if (!input) continue;
				const style = getComputedStyle(input);
				canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
				const text = String(frm.doc[field.df.fieldname] ?? "");
				widest = Math.max(widest, canvas.measureText(text).width + INPUT_EXTRA);
			}
			pane.style.setProperty("--at-company-input", `${Math.ceil(widest)}px`);
		}
	}
})();
