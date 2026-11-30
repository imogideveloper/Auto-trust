// Payroll Entry list (user, 2026-11-09): which month, how many people, what it costs and pays, how far it has gone.
// Columns: ID · Periode (the month it pays, by its end date: "Oktober 2026"; its dates on hover; the list's sort,
// latest first: a property setter) · Karyawan ("6 orang") · Total Gross · Dibayar (net) · Tahap (Draft gray, Slip
// Dibuat orange, Slip Disubmit blue: waiting for the transfer, Dibayar green, Cancelled red). Totals and stage kept on
// the entry by auto_trust/payroll_entry.py. Wrapped: list scripts run as global <script>s and may run again.
(() => {
	const settings = (frappe.listview_settings["Payroll Entry"] ||= {});
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
	const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
	const SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
	const parts = (value) => String(value || "").split("-").map(Number);
	const day = (value) => {
		const [y, m, d] = parts(value);
		return y ? `${d} ${SHORT[m - 1]} ${y}` : "";
	};
	const STAGES = {
		Draft: "gray",
		"Slip Dibuat": "orange",
		"Slip Disubmit": "blue",
		Dibayar: "green",
		Cancelled: "red",
	};
	// (none yet, a draft: a dash, not "Rp 0")
	const money = (value) =>
		`<div style="text-align: right">${flt(value) ? format_currency(value, null, 0) : '<span class="text-muted">–</span>'}</div>`;

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["start_date", "number_of_employees", "at_gross", "at_net"],
		column_labels: {
			start_date: __("Periode"),
			number_of_employees: __("Karyawan"),
			at_gross: __("Total Gross"),
			at_net: __("Dibayar"),
		},
		add_fields: [...new Set([...(settings.add_fields || []), "end_date", "at_stage", "docstatus", "status"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			const stage = doc.at_stage || (doc.docstatus === 2 ? "Cancelled" : doc.docstatus === 1 ? "Slip Disubmit" : "Draft");
			return [__(stage), STAGES[stage] || "gray", `at_stage,=,${stage}`];
		},

		group_by_levels: {
			fields: ["end_date", "at_stage", "department", "branch"],
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			start_date: (value, df, doc) => {
				const [y, m] = parts(doc.end_date || value);
				const text = y ? `${MONTHS[m - 1]} ${y}` : "";
				const tip = `${day(value)} – ${day(doc.end_date)}`;
				return `<span title="${esc(tip)}">${esc(text)}</span>`;
			},
			number_of_employees: (value) => `<div style="text-align: right">${esc(cint(value))} ${__("orang")}</div>`,
			at_gross: money,
			at_net: money,
		},
	});
})();
