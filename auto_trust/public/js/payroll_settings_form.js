// Payroll Settings (user, 2026-11-09: "field2nya tersusun tidak simetris"): one label column for the whole form
// (align_label_column, the switches too: each label on one line), so the inputs of every section and of both
// columns start at the same x; every input one width (the widest it needs, at least INPUT_MIN), so they end at the
// same x too; in one column when label and input don't fit in half the width (at-ps-one-column), as company_form.js.
(() => {
	const DOCTYPE = "Payroll Settings";
	const INPUT_MIN = 220;
	const INPUT_EXTRA = 44; // the input's padding and a link's open / clear buttons
	const LABEL_GAP = 12;
	const COLUMN_GAP = 30;
	const SKIP = ["Check", "Table", "HTML", "Code", "Text Editor", "Small Text", "Text", "Button"];

	function layout(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const canvas = (auto_trust._ps_canvas ||= document.createElement("canvas")).getContext("2d");
		let widest = INPUT_MIN;
		for (const control of wrapper.querySelectorAll(".form-column > form > .frappe-control:not(.hide-control)")) {
			const field = frm.fields_dict[control.dataset.fieldname];
			if (!field || SKIP.includes(field.df.fieldtype)) continue;
			const input = control.querySelector("input, select");
			if (!input) continue;
			const style = getComputedStyle(input);
			canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			const text = String(frm.doc[field.df.fieldname] ?? "");
			const spacing = (parseFloat(style.letterSpacing) || 0) * text.length;
			widest = Math.max(widest, canvas.measureText(text).width + spacing + INPUT_EXTRA);
		}
		wrapper.style.setProperty("--at-ps-input", `${Math.ceil(widest)}px`);
		// the switches' labels on one line: align_label_column reads a wrapped label as the column's width, so their
		// whole text measured here, the label column (on every section, over the form's) the widest of both
		let label = parseFloat(getComputedStyle(wrapper).getPropertyValue("--at-label-width")) || 0;
		for (const el of wrapper.querySelectorAll(
			'.form-column > form > .frappe-control[data-fieldtype="Check"]:not(.hide-control) label'
		)) {
			const text = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("").trim()
				|| el.querySelector(".label-area")?.textContent.trim() || "";
			if (!text) continue;
			const style = getComputedStyle(el.querySelector(".label-area") || el);
			canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			const spacing = (parseFloat(style.letterSpacing) || 0) * text.length;
			label = Math.max(label, Math.ceil(canvas.measureText(text).width + spacing) + 2);
		}
		for (const section of wrapper.querySelectorAll(".form-section")) section.style.setProperty("--at-label-width", `${label}px`);
		const body = [...wrapper.querySelectorAll(".section-body")].find((el) => el.offsetParent);
		const width = body?.getBoundingClientRect().width || 0;
		const room = (width - COLUMN_GAP) / 2 - label - LABEL_GAP;
		wrapper.classList.toggle("at-ps-one-column", !!width && widest > room);
	}

	$(document).on("form-refresh", (e, frm) => {
		if (frm?.doctype !== DOCTYPE) return;
		auto_trust.align_label_column(frm);
		// (after the label column is measured: it decides one column or two)
		setTimeout(() => layout(frm), 50);
		if (!frm._at_ps_events) {
			frm._at_ps_events = true;
			const again = frappe.utils.debounce(() => layout(frm), 150);
			$(frm.wrapper).on("dirty", again);
			window.addEventListener("resize", again);
		}
	});
})();
