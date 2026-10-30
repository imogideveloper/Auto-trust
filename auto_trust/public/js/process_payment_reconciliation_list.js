// extends ERPNext's frappe.listview_settings["Process Payment Reconciliation"], loaded before this file: whose, which
// account and how far; a draft by its own indicator (ERPNext's showed none) (wrapped: list scripts run as global
// <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Process Payment Reconciliation"] ||= {});

	const STATUS = {
		Queued: "orange",
		Running: "blue",
		Paused: "gray",
		Completed: "green",
		"Partially Reconciled": "yellow",
		Failed: "red",
		Cancelled: "red",
	};

	Object.assign(settings, {
		subject_field: "name",
		// (the party type left out: the account tells it, Piutang a customer's, Hutang a supplier's)
		after_subject: ["party_name", "receivable_payable_account"],
		add_fields: [...new Set([...(settings.add_fields || []), "status", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			return [__(doc.status || "Queued"), STATUS[doc.status] || "orange", `status,=,${doc.status}`];
		},

		formatters: {
			...(settings.formatters || {}),
			// the ID without its "ACC-"
			name: (value, df, doc) => String(doc.name || value || "").replace(/^ACC-/, ""),
			// the account without the company's abbreviation ("1131.0010 - Piutang Dagang")
			receivable_payable_account: (value) => frappe.utils.escape_html((value || "").replace(/ - [^-]+$/, "")),
		},
	});
})();
