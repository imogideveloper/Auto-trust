// Leave Application (user, 2026-11-09: "pakai Tab aja yah biar propper"): the form in tabs, Details · Allocated
// Leaves · Connections (custom Tab Breaks; Connections shows the form's dashboard). HRMS draws the employee's leave
// balance ("Allocated Leaves", make_dashboard) as a section of that dashboard, drawn again as the employee, the
// dates or the leave type change: each time moved into the Allocated Leaves tab (its HTML field). In the bundle, as
// vehicle_log_form.js.
(() => {
	const DOCTYPE = "Leave Application";
	const SECTION = ".form-dashboard-section.custom";

	function move_balance(frm) {
		const target = frm.fields_dict.at_allocated_leaves_html?.$wrapper;
		const $section = $(frm.dashboard?.parent).find(SECTION); // (HRMS adds it to the dashboard's parent)
		if (!target || !$section?.length) return;
		target.empty().append($section);
	}

	$(document).on("form-refresh", (e, frm) => {
		if (frm?.doctype !== DOCTYPE) return;
		// (HRMS draws the balance on a draft only: a submitted / cancelled one's tab drawn too)
		if (frm.doc.docstatus !== 0 && frm.doc.employee) frm.trigger("make_dashboard");
		move_balance(frm);
		if (frm._at_balance_observer) return;
		const wrapper = $(frm.dashboard?.parent).get(0);
		if (!wrapper) return;
		frm._at_balance_observer = new MutationObserver(() => move_balance(frm));
		frm._at_balance_observer.observe(wrapper, { childList: true, subtree: true });
	});
})();
