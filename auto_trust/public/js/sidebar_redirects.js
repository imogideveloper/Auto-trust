// The sidebar shown for a route (user, 2026-11-09): where Frappe would pick a sidebar whose desktop icon is hidden,
// the one the work is done from instead (frappe.boot.at_sidebar_redirects, auto_trust/sidebar.py
// SIDEBAR_REDIRECTS): Payroll Entry, Salary Slip... open in the Payroll Indonesia sidebar, not HRMS's Payroll (the
// sidebar of the doctype's own app, which Frappe prefers); and our doctypes placed in a standard sidebar
// (frappe.boot.at_entity_sidebars) open in it.
(() => {
	const Sidebar = frappe.ui.Sidebar;
	if (!Sidebar || Sidebar.prototype._auto_trust_redirects) return;
	Sidebar.prototype._auto_trust_redirects = true;

	const redirect = (name) => {
		const to = (frappe.boot.at_sidebar_redirects || {})[name];
		return to && frappe.boot.workspace_sidebar_item?.[to.toLowerCase()] ? to : name;
	};
	const resolve_sidebar = Sidebar.prototype.resolve_sidebar;
	Sidebar.prototype.resolve_sidebar = function (entity, ...args) {
		// one of ours placed in a standard sidebar (sidebar.py SIDEBAR_SECTIONS, e.g. Payment Difference Type in
		// Payments): that sidebar, not its own app's (Frappe narrows to the doctype's app first)
		const placed = (frappe.boot.at_entity_sidebars || {})[entity];
		if (placed && frappe.boot.workspace_sidebar_item?.[placed.toLowerCase()]) return placed;
		const name = resolve_sidebar.call(this, entity, ...args);
		return name ? redirect(name) : name;
	};
	const resolve_module_sidebar = Sidebar.prototype.resolve_module_sidebar;
	Sidebar.prototype.resolve_module_sidebar = function (...args) {
		const name = resolve_module_sidebar.apply(this, args);
		return name ? redirect(name) : name;
	};
})();
