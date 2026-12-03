// Employee form (user 2026-12-03: "kotaknya diratain, gaada yang gede kecil"): every box the same width
// (form_uniform_width.css). A section of three columns leaves less room than one of two, so the width is the narrowest
// room any box has (never past 280px), measured on the form and set as --at-uniform-input; measured again when the
// form is drawn, a tab is opened or the window resized. Loaded outside the bundle (hooks: app_include_js).
(() => {
	const DOCTYPES = ["Employee"];
	const MAX = 280;
	const SKIP = ["Check", "Table", "Table MultiSelect", "HTML", "Button", "Small Text", "Text", "Long Text", "Text Editor", "Attach", "Attach Image"];

	function measure(frm) {
		const form = frm?.layout?.wrapper?.get(0);
		if (!form || !DOCTYPES.includes(frm.doctype) || window.innerWidth < 768) return;
		form.style.setProperty("--at-uniform-input", "100000px"); // (each box at its full room while measuring)
		let room = MAX;
		for (const field of Object.values(frm.fields_dict)) {
			const el = field.$wrapper?.get(0);
			if (!el || SKIP.includes(field.df.fieldtype) || !el.matches(".form-column > form > .frappe-control")) continue;
			const box = el.querySelector(".control-input-wrapper");
			const width = box?.getBoundingClientRect().width;
			if (width) room = Math.min(room, Math.floor(width)); // (a hidden tab's boxes: width 0, not counted)
		}
		form.style.setProperty("--at-uniform-input", `${room}px`);
	}

	const later = (frm) => setTimeout(() => measure(frm), 50);
	$(document).on("form-refresh", (e, frm) => later(frm));
	$(document).on("shown.bs.tab", () => later(window.cur_frm));
	$(document).on("click", ".form-tabs .nav-link", () => later(window.cur_frm));
	let timer;
	window.addEventListener("resize", () => {
		clearTimeout(timer);
		timer = setTimeout(() => measure(window.cur_frm), 150);
	});
})();
