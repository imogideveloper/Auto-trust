// Pick List list (replaces ERPNext's indicator): why it picks, what, from where and for what; the status by what
// is left to do, a draft gray, an open one (to be picked) blue (wrapped: list scripts run as global <script>s and
// may run again)
(() => {
	const settings = (frappe.listview_settings["Pick List"] ||= {});

	const STATUS = {
		Open: "blue",
		"Partly Delivered": "yellow",
		"Partially Transferred": "yellow",
		Completed: "green",
	};
	const PURPOSE = {
		Delivery: ["Delivery", "green"],
		"Material Transfer": ["Transfer", "blue"],
		"Material Transfer for Manufacture": ["Manufacture", "purple"],
	};

	// in an element: the list reads a formatter's HTML with jQuery
	const first_and_more = (value, shorten = (name) => name) => {
		const names = (value || "").split(", ").filter(Boolean).map(shorten);
		const first = frappe.utils.escape_html(names[0] || "");
		const more = names.length > 1 ? ` <span class="text-muted">+${names.length - 1}</span>` : "";
		return `<span title="${frappe.utils.escape_html(names.join(", "))}">${first}${more}</span>`;
	};

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["purpose", "item_summary", "warehouse_summary", "reference_summary"],
		add_fields: [...new Set([...(settings.add_fields || []), "status", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			return [__(doc.status), STATUS[doc.status] || "gray", `status,=,${doc.status}`];
		},

		formatters: {
			...(settings.formatters || {}),
			// the ID without its "STO-" (whole on hover, as a link)
			name: (value, df, doc) => String(doc.name || value || "").replace(/^STO-/, ""),
			purpose(value) {
				const [label, color] = PURPOSE[value] || [value, "gray"];
				return value ? `<span class="indicator-pill ${color}">${__(label)}</span>` : "";
			},
			item_summary: (value) => first_and_more(value),
			// the warehouses without the company's abbreviation ("AAT-001 Bintaro")
			warehouse_summary: (value) => first_and_more(value, (name) => name.replace(/ - [^-]+$/, "")),
			// a request / an order without its "MAT-" / "SAL-"
			reference_summary: (value) => first_and_more(value, (name) => name.replace(/^(MAT|SAL)-/, "")),
		},
	});
})();
