// Employee list: each row with the employee's photo (or initials), see list_avatar.js; Department, Branch and
// Cost Center shown short so the row fits (the company suffix " - AT" and the brand "Toyota Trust " left out; the full
// name on hover). HRMS sets the rest of these settings, so they are added to, not replaced.
(() => {
	const settings = (frappe.listview_settings["Employee"] = frappe.listview_settings["Employee"] || {});
	settings.avatar = { title_field: "employee_name" };
	// the Personal Email right after the name (list_view_columns.js)
	settings.column_order = ["employee_name", "personal_email", "department", "designation", "branch", "payroll_cost_center"];
	// the Payroll Cost Center (Salary tab) headed short; its company suffix left out like the Department's
	settings.column_labels = { ...settings.column_labels, payroll_cost_center: __("Cost Center") };

	const short = (value, text) =>
		`<span title="${frappe.utils.escape_html(value)}">${frappe.utils.escape_html(text)}</span>`;
	settings.formatters = {
		...settings.formatters,
		department: (value) => (value ? short(value, value.replace(/ - [^-]+$/, "")) : ""),
		payroll_cost_center: (value) => (value ? short(value, value.replace(/ - [^-]+$/, "")) : ""),
		branch: (value) => (value ? short(value, value.replace(/^Toyota Trust /, "")) : ""),
	};
})();
