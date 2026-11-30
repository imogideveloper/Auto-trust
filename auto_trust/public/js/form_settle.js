// A form's first paint, settled (user 2026-11-12: "kedipan" on opening an RFQ). Frappe draws the fields first, then
// runs the refresh handlers one after another (ERPNext, imogi_finance, auto_trust), some waiting on the server: so
// the form showed raw for a moment, then changed (ERPNext hides Company / shows Series on its refresh, the label
// column is set once the longest names came...). On a form's first load its fields stay out of sight (their room
// kept) until those handlers are done (onload_post_render, the step after them), then show once, settled; at most
// SETTLE_MS, so a handler that fails never leaves the form blank. And what ERPNext's refresh will do to Company /
// Series (erpnext.hide_company, erpnext.toggle_naming_series), done before the fields are drawn: no jump even when
// the server is slow.
(() => {
	const SETTLE_MS = 3000;
	const CLASS = "at-form-settling";

	const reveal = (frm) => {
		clearTimeout(frm._at_settle_timer);
		frm.layout?.wrapper?.removeClass(CLASS);
	};

	$(document).on("form-refresh", (e, frm) => {
		if (!frm?.cscript?.is_onload || frm.meta?.istable || !frm.layout?.wrapper) return;
		frm.layout.wrapper.addClass(CLASS);
		settle_erpnext_fields(frm);
		clearTimeout(frm._at_settle_timer);
		frm._at_settle_timer = setTimeout(() => reveal(frm), SETTLE_MS);
	});

	// (as ERPNext's TransactionController.refresh does them: same result, only earlier)
	const settle_erpnext_fields = (frm) => {
		if (!window.erpnext?.TransactionController || !(frm.cscript instanceof erpnext.TransactionController)) return;
		if (frm.fields_dict.company && Object.keys(locals[":Company"] || {}).length === 1) {
			frm.toggle_display("company", false);
		}
		if (frm.fields_dict.naming_series && frm.meta.naming_rule == 'By "Naming Series" field') {
			frm.toggle_display("naming_series", !!frm.doc.__islocal);
		}
	};

	const patch = () => {
		const proto = frappe.ui?.form?.Form?.prototype;
		if (!proto || proto._at_settle_patched) return;
		proto._at_settle_patched = true;
		const onload_post_render = proto.onload_post_render;
		proto.onload_post_render = function () {
			const out = onload_post_render.apply(this, arguments);
			reveal(this);
			return out;
		};
	};
	patch();
	$(patch);
})();
