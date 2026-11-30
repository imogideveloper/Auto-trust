// Leave Application list (user, 2026-11-09): who, which leave, when, how many days, why, and where it stands.
// Columns: ID · Karyawan (the department on hover) · Jenis Cuti · Periode ("23 – 27 Nov 2026", "12 Nov 2026 · ½ hari";
// the list's sort, the latest leave first: a property setter) · Hari ("5 hari", right-aligned, summed per group) ·
// Keterangan (the reason, whole on hover; left out under 1440px) · Status (HRMS's indicator). Wrapped: list
// scripts run as global <script>s and may run again.
(() => {
	const settings = (frappe.listview_settings["Leave Application"] ||= {});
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
	const days = (value) => `${format_number(flt(value), null, flt(value) % 1 ? 1 : 0)} ${__("hari")}`;

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["employee_name", "leave_type", "from_date", "total_leave_days", "description"],
		column_labels: {
			employee_name: __("Karyawan"),
			leave_type: __("Jenis Cuti"),
			from_date: __("Periode"),
			total_leave_days: __("Hari"),
			description: __("Keterangan"),
		},
		add_fields: [...new Set([...(settings.add_fields || []), "department", "half_day", "half_day_date", "to_date"])],

		group_by_levels: {
			fields: ["employee", "leave_type", "status", "department", "from_date"],
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			employee_name: (value, df, doc) => {
				const tip = [doc.employee, value, doc.department].filter(Boolean).join(" · ");
				return `<span title="${esc(tip)}">${esc(value)}</span>`;
			},
			from_date: (value, df, doc) => {
				let text = period(value, doc.to_date);
				if (cint(doc.half_day) && value === doc.to_date) text += ` · ½ ${__("hari")}`;
				else if (cint(doc.half_day) && doc.half_day_date) text += " · ½";
				const tip = cint(doc.half_day) && doc.half_day_date ? `½ ${__("hari")}: ${period(doc.half_day_date)}` : text;
				return `<span title="${esc(tip)}">${esc(text)}</span>`;
			},
			total_leave_days: (value) => `<div style="text-align: right">${esc(days(value))}</div>`,
			description: (value) =>
				value ? `<span title="${esc(value)}">${esc(value)}</span>` : `<span class="text-muted">–</span>`,
		},
	});
})();
