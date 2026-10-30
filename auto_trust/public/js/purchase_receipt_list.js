// extends ERPNext's frappe.listview_settings["Purchase Receipt"] (purchase_receipt_list.js), loaded before this
// file: who, from which purchase order, into which warehouse, how many, how much, how much billed and when; the
// status by ERPNext's rules in the colours of the other lists, a draft gray, a partly returned one told (wrapped:
// list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Purchase Receipt"] ||= {});
	const get_indicator = settings.get_indicator;

	// the first of a list ("PO-2026-00003, PO-2026-00004") and how many more, all of them on hover (in an element:
	// the list reads a formatter's HTML with jQuery, plain "100%" is no selector)
	const first_and_more = (value, shorten = (name) => name) => {
		const names = (value || "").split(", ").filter(Boolean).map(shorten);
		const first = frappe.utils.escape_html(names[0] || "");
		const more = names.length > 1 ? ` <span class="text-muted">+${names.length - 1}</span>` : "";
		return `<span title="${frappe.utils.escape_html(names.join(", "))}">${first}${more}</span>`;
	};

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["supplier_name", "purchase_orders", "warehouses", "total_qty"],
		column_order: ["grand_total", "per_billed", "posting_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "per_returned", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			if (cint(doc.is_return) && doc.status === "Return") return [__("Return"), "purple", "is_return,=,1"];
			if (doc.status === "Closed") return [__("Closed"), "gray", "status,=,Closed"];
			if (flt(doc.per_returned, 2) >= 100) return [__("Return Issued"), "purple", "per_returned,=,100|docstatus,=,1"];
			if (flt(doc.per_returned, 2) > 0) return [__("Partly Returned"), "purple", "per_returned,>,0|docstatus,=,1"];
			return get_indicator ? get_indicator(doc) : null;
		},

		formatters: {
			...(settings.formatters || {}),
			// the ID without its "MAT-" (whole on hover, as a link)
			name: (value, df, doc) => String(doc.name || value || "").replace(/^MAT-/, ""),
			purchase_orders: (value) => first_and_more(value),
			// the warehouses without the company's abbreviation ("AAT-001 Bintaro")
			warehouses: (value) => first_and_more(value, (name) => name.replace(/ - [^-]+$/, "")),
			// the share billed as a number (not a bar), orange while not all of it is
			per_billed(value) {
				const percent = flt(value, 0);
				const text = `${format_number(percent, null, 0)}%`;
				return `<span class="${percent >= 100 ? "" : "text-warning"}">${text}</span>`;
			},
		},
	});
})();
