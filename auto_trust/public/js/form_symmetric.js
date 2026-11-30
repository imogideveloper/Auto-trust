// Forms laid out symmetrically (user, 2026-11-09: "layout fieldnya banyak tidak simetris"), for the doctypes in
// FORMS: one label column for the whole form (align_label_column; the switches' labels measured whole, each on one
// line), so the inputs of every section and of both columns start at the same x; every input one width (the widest
// it needs, at least input_min), so they end at the same x too; in one column (at-sym-one-column) when label and
// input don't fit in half the width. CSS: auto_trust.bundle.css "Symmetric forms" (and the form-wide label-column
// rule, which lists the doctype's route). Payroll Settings: payroll_settings_form.js, the same before this was shared.
(() => {
	const FORMS = {
		"Salary Structure Assignment": { input_min: 220 },
	};
	const INPUT_EXTRA = 44; // the input's padding and a link's open / clear buttons
	const LABEL_GAP = 12;
	const COLUMN_GAP = 30;
	const SKIP = ["Check", "Table", "HTML", "Code", "Text Editor", "Small Text", "Text", "Button"];
	const canvas = document.createElement("canvas").getContext("2d");
	const text_width = (text, el) => {
		const style = getComputedStyle(el);
		canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		return canvas.measureText(text).width + (parseFloat(style.letterSpacing) || 0) * text.length;
	};

	function layout(frm, { input_min }) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		wrapper.classList.add("at-sym");
		let widest = input_min;
		for (const control of wrapper.querySelectorAll(".form-column > form > .frappe-control:not(.hide-control)")) {
			const field = frm.fields_dict[control.dataset.fieldname];
			if (!field || SKIP.includes(field.df.fieldtype)) continue;
			const input = control.querySelector("input, select, .control-value, .like-disabled-input");
			if (!input) continue;
			const shown = control.querySelector(".control-value")?.textContent?.trim() || "";
			const value = frm.doc[field.df.fieldname];
			const text = [value == null ? "" : String(value), shown].reduce((a, b) => (b.length > a.length ? b : a), "");
			widest = Math.max(widest, text_width(text, input) + INPUT_EXTRA);
		}
		wrapper.style.setProperty("--at-sym-input", `${Math.ceil(widest)}px`);
		// the switches' labels whole (align_label_column reads a wrapped label as the column's width): the label column,
		// on every section over the form's, the widest of both
		let label = parseFloat(getComputedStyle(wrapper).getPropertyValue("--at-label-width")) || 0;
		for (const el of wrapper.querySelectorAll(
			'.form-column > form > .frappe-control[data-fieldtype="Check"]:not(.hide-control) .label-area'
		)) {
			const text = el.textContent.trim();
			if (text) label = Math.max(label, Math.ceil(text_width(text, el)) + 2);
		}
		for (const section of wrapper.querySelectorAll(".form-section")) section.style.setProperty("--at-label-width", `${label}px`);
		const body = [...wrapper.querySelectorAll(".section-body")].find((el) => el.offsetParent);
		const width = body?.getBoundingClientRect().width || 0;
		const room = (width - COLUMN_GAP) / 2 - label - LABEL_GAP;
		wrapper.classList.toggle("at-sym-one-column", !!width && widest > room);
	}

	$(document).on("form-refresh", (e, frm) => {
		const config = FORMS[frm?.doctype];
		if (!config) return;
		auto_trust.align_label_column(frm);
		// (after the label column is measured: it decides one column or two)
		setTimeout(() => layout(frm, config), 50);
		if (!frm._at_sym_events) {
			frm._at_sym_events = true;
			const again = frappe.utils.debounce(() => layout(frm, config), 150);
			$(frm.wrapper).on("dirty", again);
			window.addEventListener("resize", again);
		}
	});
})();
