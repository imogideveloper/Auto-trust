// Purpose of Travel list (user, 2026-11-09): the purposes A–Z (the doctype's sort, a property setter), the column
// headed "Tujuan Perjalanan" instead of "ID", and how many Travel Requests and Vehicle Logs (Keperluan) use each one
// ("3 request · 2 vehicle log", empty when none: those unused can be cleaned up), kept by auto_trust/purpose_of_travel.py
(() => {
	const settings = (frappe.listview_settings["Purpose of Travel"] ||= {});

	Object.assign(settings, {
		column_labels: { name: __("Tujuan Perjalanan"), at_request_count: __("Dipakai") },
		add_fields: [...new Set([...(settings.add_fields || []), "at_vehicle_log_count"])],
		formatters: {
			...(settings.formatters || {}),
			at_request_count: (value, df, doc) => {
				const parts = [];
				if (cint(value)) parts.push(__("{0} request", [cint(value)]));
				if (cint(doc.at_vehicle_log_count)) parts.push(__("{0} vehicle log", [cint(doc.at_vehicle_log_count)]));
				return `<div style="text-align: right">${parts.join(" · ")}</div>`;
			},
		},
	});
})();
