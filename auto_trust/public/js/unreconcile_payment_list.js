// Unreconcile Payment list (ERPNext has no list settings for it): which payment, whose, the invoices it was
// unlinked from, how much and the payment's date; a submitted one "Dilepas" (its payment unlinked) (wrapped: list
// scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Unreconcile Payment"] ||= {});

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["voucher_no", "party_name", "invoices"],
		column_order: ["total_amount", "payment_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			return [__("Dilepas"), "blue", "docstatus,=,1"];
		},

		formatters: {
			...(settings.formatters || {}),
			// the payment's number without its "ACC-"
			voucher_no: (value) => frappe.utils.escape_html(String(value || "").replace(/^ACC-/, "")),
			// the first invoice and how many more (all of them on hover)
			invoices(value) {
				const names = (value || "").split(", ").filter(Boolean);
				if (names.length < 2) return frappe.utils.escape_html(value || "");
				return `<span title="${frappe.utils.escape_html(value)}">${frappe.utils.escape_html(names[0])} <span class="text-muted">+${names.length - 1}</span></span>`;
			},
		},
	});
})();
