// Vehicle Log list (user, 2026-11-09): when, which car, who drove, what the log was, the odometer and what it cost.
// Columns: ID · Kendaraan (the plate and model: "B 1234 ATR · Innova Zenix 2.0 G"; the plate alone under 1680px) · Pengemudi · Tanggal (the list's
// sort, newest first: a property setter) · Keterangan (what the car was used for, typed by the user in Keperluan, user
// 2026-11-09; what the log bought on hover: "BBM 45 L", "Servis · Engine Oil +1") · Odometer ("20.570 km", the km
// since the last log on hover) · Biaya (whole rupiah) · Status (Draft gray). The bought summary / Biaya kept on the
// log by auto_trust/vehicle_log.py (wrapped: list scripts run as global <script>s and may run again)
(() => {
	const settings = (frappe.listview_settings["Vehicle Log"] ||= {});
	const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
	const km = (value) => `${format_number(cint(value), null, 0)} km`;

	Object.assign(settings, {
		subject_field: "name",
		after_subject: ["license_plate", "employee", "date", "at_purpose", "odometer", "at_total_cost"],
		column_labels: { license_plate: __("Kendaraan"), employee: __("Pengemudi"), date: __("Tanggal"),
			at_purpose: __("Keterangan"), odometer: __("Odometer"), at_total_cost: __("Biaya") },
		add_fields: [...new Set([...(settings.add_fields || []), "model", "last_odometer", "at_summary", "docstatus"])],
		has_indicator_for_draft: true,

		get_indicator(doc) {
			if (doc.docstatus === 2) return [__("Cancelled"), "red", "docstatus,=,2"];
			if (doc.docstatus === 1) return [__("Submitted"), "blue", "docstatus,=,1"];
			return [__("Draft"), "gray", "docstatus,=,0"];
		},

		group_by_levels: {
			fields: ["license_plate", "employee", "supplier", "date"],
			sum_field: "at_total_cost",
		},

		// in an element: the list reads a formatter's HTML with jQuery
		formatters: {
			...(settings.formatters || {}),
			license_plate: (value, df, doc) => {
				// (the model left out under 1680px, auto_trust.bundle.css: Keterangan's room)
				const text = doc.model ? `${value} · ${doc.model}` : value;
				const model = doc.model ? `<span class="at-vl-model"> · ${esc(doc.model)}</span>` : "";
				return `<span title="${esc(text)}">${esc(value)}${model}</span>`;
			},
			at_purpose: (value, df, doc) => {
				const tip = [value, doc.at_summary].filter(Boolean).join(" · ");
				return value ? `<span title="${esc(tip)}">${esc(value)}</span>` : `<span class="text-muted" title="${esc(tip)}">–</span>`;
			},
			odometer: (value, df, doc) => {
				const driven = cint(value) - cint(doc.last_odometer);
				const tip = doc.last_odometer ? `+${km(driven)} (${km(doc.last_odometer)} → ${km(value)})` : "";
				return `<div style="text-align: right" title="${esc(tip)}">${esc(km(value))}</div>`;
			},
			at_total_cost: (value) => `<div style="text-align: right">${format_currency(value, null, 0)}</div>`,
		},
	});
})();
