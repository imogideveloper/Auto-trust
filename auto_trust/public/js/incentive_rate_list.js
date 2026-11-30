// Incentive Rate list (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Incentive Rate"] ||= {});

	Object.assign(settings, {
		// the Job Title (also the document name) first, then its rate ("Rp 500.000" / "2,5%", set on save)
		subject_field: "job_title",
		hide_name_filter: true,
		hide_name_column: true,
		add_fields: [...new Set([...(settings.add_fields || []), "disabled", "rate_type"])],
		get_indicator(doc) {
			return doc.disabled ? [__("Disabled"), "gray", "disabled,=,1"] : [__("Enabled"), "green", "disabled,=,0"];
		},
		formatters: {
			// plain text, not a filter link
			rate_display: (value) => `<span>${frappe.utils.escape_html(value || "")}</span>`,
		},
	});
})();
