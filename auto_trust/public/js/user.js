// Impersonate in one click (user 2026-11-11: only the admin uses it, no reason to type): frappe's button (its reason
// prompt) swapped for ours, the same conditions (Administrator or the "impersonate" permission, another user, saved)
// and the same IP-restriction stop; the server still logs it (Activity Log) and tells the user, with a fixed reason.
// The form's buttons in one dropdown (user 2026-11-11: "Permissions", "Password", "Create User Email", "Impersonate"
// side by side were too many): every custom button of this form goes into "Actions", in frappe's order.
const ACTIONS = () => __("Actions");

frappe.ui.form.on("User", {
	refresh(frm) {
		// Roles & Permissions: Branches, Role Profiles and Module Profile on one label column (user 2026-11-11
		// "simetris"; CSS: auto_trust.bundle.css "User form")
		auto_trust.align_label_column(frm, { per_tab: true });
	},
	setup(frm) {
		if (frm._at_one_dropdown) return;
		frm._at_one_dropdown = true;
		const add = frm.add_custom_button.bind(frm);
		frm.add_custom_button = (label, click) => add(label, click, ACTIONS());
	},
	setup_impersonation(frm) {
		frm.remove_custom_button(__("Impersonate"), ACTIONS());
		const can = (frappe.session.user === "Administrator" || frm.has_perm("impersonate")) &&
			frm.doc.name !== frappe.session.user && !frm.is_new();
		if (!can) return;
		frm.add_custom_button(__("Impersonate"), () => {
			if (frm.doc.restrict_ip) {
				frappe.msgprint({
					title: __("IP restriction is enabled"),
					message: __("There's IP restriction for this user, you can not impersonate as this user."),
				});
				return;
			}
			frappe
				.xcall("frappe.core.doctype.user.user.impersonate", { user: frm.doc.name, reason: __("Pengecekan oleh admin") })
				.then(() => window.location.reload());
		});
	},
});
