// Company (user, 2026-10-29/30: "field2nya banyak yg gak simetris"):
// - one label column per tab (its widest label), so the inputs of every section on a tab, and of both its columns,
//   start at the same x; per tab, so the Accounts tab's long labels don't widen the Details tab's column; the
//   checkboxes (settings worded as sentences) left out of it
// - every input on a tab as wide as the widest it needs (its value, "1131.0010 - Piutang Dagang - AT"), so they
//   end at the same x too, instead of each sized by its own value (form_field_fit.js)
// - a tab whose widest value doesn't fit in half the width in one column (at-company-one-column), so the values
//   show whole (a fixed 1440px breakpoint cut "5510.009 - Selisih Pembayaran Customer - AT" at 1550px)
// - FILL_TABS: a tab of a few short values (a date, a role), its inputs to their column's end, so the space between
//   its two columns is the gutter, not half the screen
// In the bundle (not a doctype_js): the browser keeps a doctype's own scripts cached with its meta, and an older
// copy left the form unaligned; the bundle is fetched anew with every build.
(() => {
	$(document).on("form-refresh", (e, frm) => {
		if (frm?.doctype !== "Company") return;
		auto_trust.align_label_column(frm, { per_tab: true, skip_checks: true });
		setTimeout(() => equal_inputs(frm), 0);
		if (!frm._at_company_resize) {
			frm._at_company_resize = frappe.utils.debounce(() => equal_inputs(frm), 150);
			window.addEventListener("resize", frm._at_company_resize);
		}
	});

	const INPUT_MIN = 200;
	const INPUT_EXTRA = 44; // the input's padding and a link's open / clear buttons
	const LABEL_GAP = 12; // between a label and its input
	const COLUMN_GAP = 30; // between the two columns
	const FILL_TABS = ["accounts_closing_tab"];

	function equal_inputs(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const canvas = document.createElement("canvas").getContext("2d");
		// the sections' width, from one shown (the panes not shown have none)
		const body = [...wrapper.querySelectorAll(".section-body")].find((el) => el.offsetParent);
		const width = body?.getBoundingClientRect().width || 0;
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
			const label = parseFloat(getComputedStyle(pane).getPropertyValue("--at-label-width")) || 0;
			const room = (width - COLUMN_GAP) / 2 - label - LABEL_GAP;
			const fill = FILL_TABS.some((tab) => pane.id.endsWith(`-${tab}`));
			pane.style.setProperty("--at-company-input", fill ? "none" : `${Math.ceil(widest)}px`);
			pane.classList.toggle("at-company-one-column", !!width && widest > room);
		}
	}
})();
