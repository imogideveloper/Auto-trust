// Copyright (c) 2026, Auto Trust and contributors
// For license information, please see license.txt

frappe.ui.form.on("Purchase Team", {
	setup(frm) {
		// active employees only; the leader is not offered again as a member
		frm.set_query("team_leader", () => ({ filters: { status: "Active" } }));
		frm.set_query("team_members", () => ({
			filters: { status: "Active", name: ["!=", frm.doc.team_leader || ""] },
		}));
	},
	refresh(frm) {
		auto_trust.align_label_column(frm);
		show_member_names(frm);
	},
	team_members: show_member_names,
});

// Team Members chips with the employees' names (a chip shows the cached link title, known only for employees
// picked from the dropdown in this session): from each row's Employee Name, fetched if not there yet
async function show_member_names(frm) {
	const rows = frm.doc.team_members || [];
	const missing = rows.filter((row) => row.employee && !row.employee_name).map((row) => row.employee);
	if (missing.length) {
		const names = await frappe.db.get_list("Employee", {
			filters: { name: ["in", missing] },
			fields: ["name", "employee_name"],
		});
		for (const { name, employee_name } of names) {
			rows.filter((row) => row.employee === name).forEach((row) => (row.employee_name = employee_name));
		}
	}
	for (const row of rows) {
		if (row.employee && row.employee_name) frappe.utils.add_link_title("Employee", row.employee, row.employee_name);
	}
	frm.refresh_field("team_members");
}
