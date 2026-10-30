// Payment Order list (ERPNext has no list settings for it): who is paid, from which account, how many transfers,
// how much and when; the status by the payment (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Payment Order"] ||= {});

	// a submitted order by its payment (payment_order.py: its journal / payment entries); a draft / cancelled one
	// by its docstatus
	const PAYMENT = {
		"To Pay": ["Menunggu Bayar", "orange"],
		"Partly Paid": ["Sebagian Dibayar", "yellow"],
		Paid: ["Dibayar", "green"],
	};

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["supplier_names", "company_bank_account"],
		column_order: ["transfer_count", "total_amount", "posting_date"],
		add_fields: [...new Set([...(settings.add_fields || []), "payment_status", "docstatus"])],
		has_indicator_for_draft: true,

		formatters: {
			...(settings.formatters || {}),
			// the first supplier and how many more (all of them on hover)
			supplier_names(value) {
				const names = (value || "").split(", ").filter(Boolean);
				if (names.length < 2) return frappe.utils.escape_html(value || "");
				return `<span title="${frappe.utils.escape_html(value)}">${frappe.utils.escape_html(names[0])} <span class="text-muted">+${names.length - 1}</span></span>`;
			},
			// the account without its bank ("BCA Operasional", not "BCA Operasional - BCA")
			company_bank_account: (value) => frappe.utils.escape_html((value || "").replace(/ - [^-]+$/, "")),
		},

		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			const [label, color] = PAYMENT[doc.payment_status] || PAYMENT["To Pay"];
			return [__(label), color, `payment_status,=,${doc.payment_status || "To Pay"}`];
		},
	});
})();
