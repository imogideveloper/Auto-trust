// extends ERPNext's frappe.listview_settings["Purchase Order"] (purchase_order_list.js), loaded before this file:
// who, what kind (GA / Repair / Acquisition), which branch, what is ordered, how much, how far it is received and
// billed, when it is needed, and its status; one waiting for approval says for whom (imogi_finance's purchase
// approval) (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Purchase Order"] ||= {});
	if (settings._at_approval) return;
	settings._at_approval = true;
	const get_indicator = settings.get_indicator;

	const TYPES = { Acquisition: "purple", Repair: "blue", GA: "gray" };
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
	// an approver's first name ("Rina"), the user's ID when not known
	const first_name = (user) => (frappe.user.full_name(user) || user || "").split(" ")[0];
	// pending approval: its numbers mean nothing yet
	const pending = (doc) => doc.docstatus === 1 && doc.approval_status === "Pending Approval";

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["supplier_name", "purchase_type", "operating_unit", "item_summary"],
		column_order: ["grand_total", "per_received", "schedule_date"],
		column_labels: { purchase_type: __("Tipe"), operating_unit: __("Cabang"), item_summary: __("Item"),
			per_received: __("Terima · Tagih"), schedule_date: __("Butuh") },
		add_fields: [...new Set([...(settings.add_fields || []), "approval_status", "current_level", "level_1_user",
			"level_2_user", "level_3_user", "per_billed", "per_received", "currency", "docstatus"])],
		has_indicator_for_draft: true,

		// waiting for its approver (named) / rejected (imogi_finance's purchase approval) first, a draft gray,
		// ERPNext's status after
		get_indicator(doc) {
			if (doc.docstatus === 0) return [__("Draft"), "gray", "docstatus,=,0"];
			if (pending(doc)) {
				const level = cint(doc.current_level) || 1;
				const approver = doc[`level_${level}_user`];
				const label = approver ? __("Menunggu {0} (L{1})", [first_name(approver), level]) : __("Pending Approval");
				return [label, "orange", "approval_status,=,Pending Approval"];
			}
			if (doc.docstatus === 1 && doc.approval_status === "Rejected") return [__("Rejected"), "red", "approval_status,=,Rejected"];
			return get_indicator?.call(this, doc);
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			purchase_type: (value) => (value ? `<span class="indicator-pill ${TYPES[value] || "gray"}">${esc(__(value))}</span>` : ""),
			// the branch without its brand ("Bintaro", not "Toyota Trust Bintaro")
			operating_unit: (value) => `<span title="${esc(value)}">${esc((value || "").replace(/^Toyota Trust /, ""))}</span>`,
			// the first item and how many more, all of them on hover
			item_summary(value) {
				const names = (value || "").split(", ").filter(Boolean);
				const more = names.length > 1 ? ` <span class="text-muted">+${names.length - 1}</span>` : "";
				return `<span title="${esc(names.join(", "))}">${esc(names[0] || "")}${more}</span>`;
			},
			grand_total: (value, df, doc) => `<div style="text-align: right">${format_currency(value, doc.currency, 0)}</div>`,
			// received · billed, in numbers; a dash while not approved / a draft
			per_received(value, df, doc) {
				if (doc.docstatus !== 1 || pending(doc)) return `<span class="text-muted">–</span>`;
				const part = (v) => `<span class="${flt(v) >= 100 ? "" : "text-warning"}">${format_number(flt(v, 0), null, 0)}%</span>`;
				return `<span>${part(value)} · ${part(doc.per_billed)}</span>`;
			},
			// when it is needed: red once past and not all received, orange within 3 days
			schedule_date(value, df, doc) {
				if (!value) return "";
				const text = frappe.datetime.str_to_user(value);
				const open = doc.docstatus === 1 && flt(doc.per_received) < 100;
				const days = frappe.datetime.get_day_diff(value, frappe.datetime.get_today());
				const cls = open && days < 0 ? "text-danger" : open && days <= 3 ? "text-warning" : "";
				const tip = open && days < 0 ? __("Lewat {0} hari", [-days]) : open && days <= 3 ? __("{0} hari lagi", [days]) : "";
				return `<span class="${cls}" title="${esc(tip)}">${text}</span>`;
			},
		},
	});
})();
