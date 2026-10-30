// Repost Accounting Ledger list (ERPNext has no list settings for it): which vouchers, how many and when; the status
// by its own colours, a draft gray (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Repost Accounting Ledger"] ||= {});

	const STATUS = {
		Queued: "orange",
		"In Progress": "blue",
		"Partially Reposted": "yellow",
		Completed: "green",
		Failed: "red",
	};

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["voucher_list", "voucher_count", "repost_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "status", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			return [__(doc.status || "Queued"), STATUS[doc.status] || "orange", `status,=,${doc.status}`];
		},

		formatters: {
			...(settings.formatters || {}),
			// the first voucher (without its "ACC-") and how many more, all of them on hover
			voucher_list(value) {
				const names = (value || "").split(", ").filter(Boolean).map((name) => name.replace(/^ACC-/, ""));
				const first = frappe.utils.escape_html(names[0] || "");
				if (names.length < 2) return first;
				return `<span title="${frappe.utils.escape_html(names.join(", "))}">${first} <span class="text-muted">+${names.length - 1}</span></span>`;
			},
		},
	});
})();
