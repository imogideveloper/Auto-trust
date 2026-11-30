// Leave Policy Assignment list (user, 2026-11-09): who got which leave policy, for when, and where it stands.
// Columns: ID · Karyawan (NIK · name on hover) · Kebijakan (the policy's title: Leave Policy shows its title in links,
// a property setter) · Periode ("1 Jan – 31 Des 2026", the Leave Period on hover) · Status (Draft gray, Submitted
// blue, Cancelled red). HRMS's own "Bulk Leave Policy Assignment" button kept (its onload). Wrapped: list scripts
// run as global <script>s and may run again.
(() => {
	const settings = (frappe.listview_settings["Leave Policy Assignment"] ||= {});
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
	const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
	const parts = (value) => {
		const [y, m, d] = String(value || "").split("-").map(Number);
		return { y, m: MONTHS[m - 1], d };
	};
	function period(from, to) {
		const a = parts(from);
		const b = parts(to || from);
		if (!a.y) return "";
		if (from === to || !to) return `${a.d} ${a.m} ${a.y}`;
		if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
		if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
		return `${a.d} – ${b.d} ${b.m} ${b.y}`;
	}

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["employee_name", "leave_policy", "effective_from"],
		column_labels: { employee_name: __("Karyawan"), leave_policy: __("Kebijakan"), effective_from: __("Periode") },
		add_fields: [...new Set([...(settings.add_fields || []), "employee", "effective_to", "leave_period", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			if (doc.docstatus === 1) return [__("Submitted"), "blue", "docstatus,=,1"];
			return [__("Draft"), "gray", "docstatus,=,0"];
		},

		group_by_levels: {
			fields: ["leave_policy", "employee", "leave_period", "company"],
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			employee_name: (value, df, doc) => {
				const tip = [doc.employee, value].filter(Boolean).join(" · ");
				return `<span title="${esc(tip)}">${esc(value)}</span>`;
			},
			effective_from: (value, df, doc) => {
				const text = period(value, doc.effective_to);
				const tip = [doc.leave_period, text].filter(Boolean).join(" · ");
				return `<span title="${esc(tip)}">${esc(text)}</span>`;
			},
		},
	});
})();
