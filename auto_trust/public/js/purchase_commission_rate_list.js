// Purchase Commission Rate list (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Purchase Commission Rate"] ||= {});

	Object.assign(settings, {
		// the Job Title (also the document name) first, then a summary of its tiers (filled on save, see
		// set_summary in purchase_commission_rate.py)
		subject_field: "job_title",
		hide_name_filter: true,
		// the ID is the Job Title too
		hide_name_column: true,
		add_fields: [...new Set([...(settings.add_fields || []), "disabled"])],
		get_indicator(doc) {
			return doc.disabled ? [__("Disabled"), "gray", "disabled,=,1"] : [__("Enabled"), "green", "disabled,=,0"];
		},
	});
})();
