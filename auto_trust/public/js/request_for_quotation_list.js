// Request for Quotation list (no ERPNext list script for it)
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Request for Quotation"] ||= {});

	Object.assign(settings, {
		// ID, then the Order Date, the Vendor (title), its Purchase Type, the unit and what it costs; No. Polisi /
		// Items / Total are filled from the items on save (set_list_fields in request_for_quotation.py). Sized in
		// auto_trust.bundle.css.
		subject_field: "name",
		hide_name_filter: true,
		after_subject: ["transaction_date", "purchase_vendor", "purchase_type", "license_plate", "item_description", "operating_unit"],
		column_order: ["total_amount"],
		add_fields: [...new Set([...(settings.add_fields || []), "po_created", "docstatus", "status", "license_plate", "approval_status", "vendor_name"])],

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
			// the Purchase Type as a coloured pill (as the PO and PI lists)
			purchase_type: (value) => auto_trust.purchase_type_formatter(value),
			// the car's name without its plate, which has its own column
			item_description: auto_trust.item_description_formatter,
			// the Vendor by its name (its ID on hover)
			purchase_vendor(value, df, doc) {
				const name = doc.vendor_name || value || "";
				return `<span title="${frappe.utils.escape_html(value || "")}">${frappe.utils.escape_html(name)}</span>`;
			},
			// the branch without the brand ("Toyota Trust Bintaro" -> "Bintaro"; the whole name on hover)
			operating_unit(value) {
				const short = String(value || "").replace(/^Toyota Trust /, "");
				return `<span title="${frappe.utils.escape_html(value || "")}">${frappe.utils.escape_html(short)}</span>`;
			},
			// whole rupiahs, as the Item Price list
			total_amount(value) {
				return value ? format_currency(value, frappe.defaults.get_default("currency"), 0) : "";
			},
		},
	});
})();
