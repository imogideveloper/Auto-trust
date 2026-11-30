// Company (user, 2026-10-29/30: "field2nya banyak yg gak simetris"):
// - one label column per tab (its widest label), so the inputs of every section on a tab, and of both its columns,
//   start at the same x; per tab, so the Accounts tab's long labels don't widen the Details tab's column; the
//   checkboxes (settings worded as sentences) left out of it
// - every input on a tab as wide as the widest it needs (its value, "1131.0010 - Piutang Dagang - AT"), so they
//   end at the same x too, instead of each sized by its own value (form_field_fit.js)
// - a tab whose widest value doesn't fit in half the width in one column (at-company-one-column), so the values
//   show whole (a fixed 1440px breakpoint cut "5510.009 - Selisih Pembayaran Customer - AT" at 1550px)
// - a tab whose left column holds the long values and the right one short ones (Stock and Manufacturing: accounts
//   beside warehouses) kept in two columns (at-company-split): the left one as wide as its values, the right the rest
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
	// side by side (SIDE_BY_SIDE): each side's outer section and column padding (15 + 15) and its inner column padding
	// (10, auto_trust.bundle.css), and an input's own padding with a little room (a link's buttons show on hover only)
	const SIDE_PAD = 40;
	const SIDE_INPUT_EXTRA = 20;
	const FILL_TABS = ["accounts_closing_tab"];
	const SPLIT_TABS = ["stock_tab"]; // may keep two columns unequal (at-company-split)
	// sections shown side by side (user, 2026-11-09), {tab: [its left sections, its right ones]}: each side its own
	// label column and input width, the left as wide as it needs, so they sit side by side on smaller screens too
	const SIDE_BY_SIDE = {
		accounts_tab: [
			["default_settings", "advance_payments_section", "fixed_asset_defaults"],
			[
				"exchange_gain__loss_section",
				"round_off_section",
				"deferred_accounting_section",
				"exchange_rate_revaluation_settings_section",
				"budget_detail",
			],
		],
	};

	function equal_inputs(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const canvas = document.createElement("canvas").getContext("2d");
		// the sections' width, from one shown (the panes not shown have none)
		const body = [...wrapper.querySelectorAll(".section-body")].find((el) => el.offsetParent);
		const width = body?.getBoundingClientRect().width || 0;
		for (const pane of wrapper.querySelectorAll(".tab-pane")) {
			// the widest each column needs (its index in its section: 0 left, 1 right), and the tab's widest
			const widest = [INPUT_MIN, INPUT_MIN];
			for (const control of pane.querySelectorAll(".form-column > form > .frappe-control:not(.hide-control)")) {
				const field = frm.fields_dict[control.dataset.fieldname];
				if (!field || ["Check", "Table", "HTML", "Code", "Text Editor", "Small Text", "Text"].includes(field.df.fieldtype)) continue;
				const input = control.querySelector("input, select");
				if (!input) continue;
				const style = getComputedStyle(input);
				canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
				const text = String(frm.doc[field.df.fieldname] ?? "");
				const column = control.closest(".form-column");
				const index = column && column.previousElementSibling?.matches(".form-column") ? 1 : 0;
				widest[index] = Math.max(widest[index], canvas.measureText(text).width + INPUT_EXTRA);
			}
			const label = parseFloat(getComputedStyle(pane).getPropertyValue("--at-label-width")) || 0;
			const room = (width - COLUMN_GAP) / 2 - label - LABEL_GAP;
			const fill = FILL_TABS.some((tab) => pane.id.endsWith(`-${tab}`));
			const all = Math.max(...widest);
			// a column of long values (Stock: its accounts) beside one of short ones (its warehouses): the left one
			// as wide as its values, the right one the rest, still two columns (user, 2026-11-09: "kolom 2")
			const need = widest.map((w) => Math.ceil(label + LABEL_GAP + w + COLUMN_GAP));
			const split = !!width && SPLIT_TABS.some((tab) => pane.id.endsWith(`-${tab}`)) && all > room && need[0] + need[1] <= width;
			pane.style.setProperty("--at-company-input", fill ? "none" : `${Math.ceil(all)}px`);
			pane.style.setProperty("--at-company-input-0", `${Math.ceil(widest[0])}px`);
			pane.style.setProperty("--at-company-input-1", `${Math.ceil(widest[1])}px`);
			pane.style.setProperty("--at-company-column-0", `${need[0]}px`);
			pane.classList.toggle("at-company-split", split);
			pane.classList.toggle("at-company-one-column", !!width && all > room && !split);
			side_by_side(frm, pane, width, canvas);
		}
	}

	function side_by_side(frm, pane, width, canvas) {
		const sides = Object.entries(SIDE_BY_SIDE).find(([tab]) => pane.id.endsWith(`-${tab}`))?.[1];
		if (!sides) return;
		const sections = sides.map((names) =>
			names.map((name) => pane.querySelector(`:scope > .form-section[data-fieldname="${name}"]`)).filter(Boolean)
		);
		const need = sections.map((list) => {
			let label = 0;
			let input = INPUT_MIN;
			let first = INPUT_MIN; // the side's first section (Default Accounts) whole: what its inputs need
			for (const section of list) {
				for (const control of section.querySelectorAll(".form-column > form > .frappe-control:not(.hide-control)")) {
					const field = frm.fields_dict[control.dataset.fieldname];
					if (!field || field.df.fieldtype === "Check") continue;
					const label_el = control.querySelector(".control-label");
					if (label_el?.textContent.trim()) {
						const style = getComputedStyle(label_el);
						canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
						const text = label_el.textContent.trim();
						const spacing = (parseFloat(style.letterSpacing) || 0) * text.length;
						label = Math.max(label, canvas.measureText(text).width + spacing + 2);
					}
					const input_el = control.querySelector("input, select");
					if (!input_el || ["Table", "HTML", "Code", "Text Editor", "Small Text", "Text"].includes(field.df.fieldtype)) continue;
					const style = getComputedStyle(input_el);
					canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
					const text = String(frm.doc[field.df.fieldname] ?? "");
					const spacing = (parseFloat(style.letterSpacing) || 0) * text.length;
					input = Math.max(input, canvas.measureText(text).width + spacing + SIDE_INPUT_EXTRA);
				}
				if (section === list[0]) first = input;
			}
			return {
				label: Math.ceil(label),
				input: Math.ceil(input),
				width: Math.ceil(label + LABEL_GAP + input + SIDE_PAD),
				least: Math.ceil(first),
			};
		});
		// too narrow for both whole (user, 2026-11-09: "kepotong" allowed): the right side's inputs narrower first, down
		// to INPUT_MIN, then the left's, down to what its first section (Default Accounts) needs whole, their long
		// account names cut (whole on click); one under the other when still too narrow
		let short = need[0].width + need[1].width - width;
		for (const [side, least] of [[need[1], INPUT_MIN], [need[0], need[0].least]]) {
			const less = Math.max(0, Math.min(short, side.input - least));
			side.input -= less;
			side.width -= less;
			short -= less;
		}
		const fits = !!width && short <= 0;
		pane.classList.toggle("at-company-side-by-side", fits);
		pane.style.setProperty("--at-company-left", `${need[0].width}px`);
		sections.forEach((list, i) =>
			list.forEach((section) => {
				if (fits) {
					section.style.setProperty("--at-label-width", `${need[i].label}px`);
					section.style.setProperty("--at-company-input", `${need[i].input}px`);
				} else {
					section.style.removeProperty("--at-label-width");
					section.style.removeProperty("--at-company-input");
				}
			})
		);
	}
})();
