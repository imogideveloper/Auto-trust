// Payroll Entry (user, 2026-11-09: "field2 antar section tidak simetris"): one label column per tab (its widest
// label, align_label_column, the switches too: each on one line), so the inputs of every section
// on a tab, and of both its columns, start at the same x; every input on a tab as wide as the widest it needs (its
// value, at least INPUT_MIN), so they end at the same x too. In the bundle, as company_form.js.
(() => {
	const DOCTYPE = "Payroll Entry";
	const INPUT_MIN = 220;
	const INPUT_EXTRA = 44; // the input's padding and a link's open / clear buttons
	const SKIP = ["Check", "Table", "HTML", "Code", "Text Editor", "Small Text", "Text", "Button"];

	function equal_inputs(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const canvas = (auto_trust._pe_canvas ||= document.createElement("canvas")).getContext("2d");
		for (const pane of wrapper.querySelectorAll(".tab-pane")) {
			let widest = INPUT_MIN;
			for (const control of pane.querySelectorAll(".form-column > form > .frappe-control:not(.hide-control)")) {
				const field = frm.fields_dict[control.dataset.fieldname];
				if (!field || SKIP.includes(field.df.fieldtype)) continue;
				const input = control.querySelector("input, select, .control-value, .like-disabled-input");
				if (!input) continue;
				const style = getComputedStyle(input);
				canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
				const shown = control.querySelector(".control-value")?.textContent?.trim() || "";
				const text = [String(frm.doc[field.df.fieldname] ?? ""), shown].reduce((a, b) => (b.length > a.length ? b : a), "");
				const spacing = (parseFloat(style.letterSpacing) || 0) * text.length;
				widest = Math.max(widest, canvas.measureText(text).width + spacing + INPUT_EXTRA);
			}
			pane.style.setProperty("--at-pe-input", `${Math.ceil(widest)}px`);
		}
	}

	$(document).on("form-refresh", (e, frm) => {
		if (frm?.doctype !== DOCTYPE) return;
		auto_trust.align_label_column(frm, { per_tab: true });
		setTimeout(() => equal_inputs(frm), 0);
		if (!frm._at_pe_dirty) {
			frm._at_pe_dirty = true;
			$(frm.wrapper).on("dirty", frappe.utils.debounce(() => equal_inputs(frm), 150));
		}
	});
})();
