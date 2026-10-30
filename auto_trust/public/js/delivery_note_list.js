// extends ERPNext's frappe.listview_settings["Delivery Note"] (delivery_note_list.js), loaded before this file: the
// customer (number, name), what was delivered, when and against which order; the status by ERPNext's rules in the
// colours of the other lists, a draft gray (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Delivery Note"] ||= {});
	const get_indicator = settings.get_indicator;

	// in an element: the list reads a formatter's HTML with jQuery
	const first_and_more = (value) => {
		const names = (value || "").split(", ").filter(Boolean);
		const first = frappe.utils.escape_html(names[0] || "");
		const more = names.length > 1 ? ` <span class="text-muted">+${names.length - 1}</span>` : "";
		return `<span title="${frappe.utils.escape_html(names.join(", "))}">${first}${more}</span>`;
	};

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["customer_no", "customer_name", "item_summary"],
		add_fields: [...new Set([...(settings.add_fields || []), "docstatus"])],
		has_indicator_for_draft: true,
		// set by the Sales Order's "Delivery Note" smart button: only for that visit (see list_transient_filters.js)
		transient_filters: ["against_sales_order"],

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			if (cint(doc.is_return) && doc.status === "Return") return [__("Return"), "purple", "is_return,=,1"];
			if (doc.status === "Return Issued") return [__("Return Issued"), "purple", "status,=,Return Issued"];
			if (doc.status === "Closed") return [__("Closed"), "gray", "status,=,Closed"];
			return get_indicator ? get_indicator(doc) : null;
		},

		formatters: {
			...(settings.formatters || {}),
			// the ID without its "MAT-" (whole on hover, as a link)
			name: (value, df, doc) => String(doc.name || value || "").replace(/^MAT-/, ""),
			item_summary: (value) => first_and_more(value),
			source_document: (value) => first_and_more(value),
			// when the goods went out: none yet on a draft (its default is the time it was made)
			effective_date: (value, df, doc) =>
				`<span>${doc.docstatus === 1 && value ? frappe.datetime.str_to_user(value) : ""}</span>`,
		},
	});
})();
