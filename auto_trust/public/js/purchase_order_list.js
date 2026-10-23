// extends ERPNext's frappe.listview_settings["Purchase Order"] (purchase_order_list.js), loaded before this file
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Purchase Order"] ||= {});
	if (settings._at_approval) return;
	settings._at_approval = true;
	const get_indicator = settings.get_indicator;

	Object.assign(settings, {
		add_fields: [...new Set([...(settings.add_fields || []), "approval_status"])],
		// not approved yet / rejected (imogi_finance's purchase approval): that first, ERPNext's status after
		get_indicator(doc) {
			if (doc.docstatus === 1 && doc.approval_status === "Pending Approval")
				return [__("Pending Approval"), "orange", "approval_status,=,Pending Approval"];
			if (doc.docstatus === 1 && doc.approval_status === "Rejected") return [__("Rejected"), "red", "approval_status,=,Rejected"];
			return get_indicator?.call(this, doc);
		},
	});
})();
