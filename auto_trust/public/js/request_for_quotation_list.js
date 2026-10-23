// Request for Quotation list (no ERPNext list script for it)
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Request for Quotation"] ||= {});

	Object.assign(settings, {
		// ID, then the Vendor (title, kept after the ID by list_view_columns.js), the unit and what it costs;
		// No. Polisi / Unit / Total are filled from the items on save (set_list_fields in
		// request_for_quotation.py). Sized in auto_trust.bundle.css.
		subject_field: "name",
		hide_name_filter: true,
		after_subject: ["purchase_vendor", "license_plate", "item_description", "purchase_type", "operating_unit"],
		column_order: ["transaction_date", "total_amount"],
		add_fields: [...new Set([...(settings.add_fields || []), "po_created", "docstatus", "status", "license_plate", "approval_status"])],

		get_indicator(doc) {
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			// not approved yet / rejected (imogi_finance's purchase approval)
			if (doc.approval_status === "Pending Approval") return [__("Pending Approval"), "orange", "approval_status,=,Pending Approval"];
			if (doc.approval_status === "Rejected") return [__("Rejected"), "red", "approval_status,=,Rejected"];
			if (doc.po_created) return [__("PO Created"), "blue", "po_created,=,1"];
			return [__("Approved"), "green", "docstatus,=,1|po_created,=,0"];
		},

		formatters: {
			...(settings.formatters || {}),
			// the car's name without its plate, which has its own column
			item_description(value, df, doc) {
				let text = value || "";
				if (doc.license_plate && text.startsWith(doc.license_plate)) text = text.slice(doc.license_plate.length).trim();
				return `<span title="${frappe.utils.escape_html(value || "")}">${frappe.utils.escape_html(text)}</span>`;
			},
			// whole rupiahs, as the Item Price list
			total_amount(value) {
				return value ? format_currency(value, frappe.defaults.get_default("currency"), 0) : "";
			},
		},
	});
})();
