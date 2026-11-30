// Holiday List: ERPNext's "Add to Holidays" buttons (weekly off, local holidays) skip the dates already in the
// table and say nothing, so a click on a day already added (Sunday, the default) looked dead (user 2026-11-19):
// same server methods, and an alert of how many dates were added, or that none were.
const DAY_NAMES = {
	Sunday: "Minggu",
	Monday: "Senin",
	Tuesday: "Selasa",
	Wednesday: "Rabu",
	Thursday: "Kamis",
	Friday: "Jumat",
	Saturday: "Sabtu",
};

frappe.ui.form.on("Holiday List", {
	get_weekly_off_dates(frm) {
		if (!frm.doc.weekly_off) {
			frappe.show_alert({ message: __("Pilih dulu hari di Weekly Off"), indicator: "orange" });
			return;
		}
		const day = DAY_NAMES[frm.doc.weekly_off] || frm.doc.weekly_off;
		add_holidays(frm, "get_weekly_off_dates", __("Semua hari {0} sudah ada di tabel Holidays, tidak ada yang ditambahkan", [day]));
	},
	get_local_holidays(frm) {
		if (!frm.doc.country) {
			frappe.show_alert({ message: __("Pilih dulu Country"), indicator: "orange" });
			return;
		}
		add_holidays(frm, "get_local_holidays", __("Semua libur nasional periode ini sudah ada di tabel Holidays, tidak ada yang ditambahkan"));
	},
});

async function add_holidays(frm, method, none_message) {
	const before = (frm.doc.holidays || []).length;
	await frm.call({ doc: frm.doc, method, btn: frm.fields_dict[method]?.$input });
	frm.refresh_fields();
	const added = (frm.doc.holidays || []).length - before;
	if (added > 0) {
		frm.dirty();
		frappe.show_alert({ message: __("{0} tanggal ditambahkan ke Holidays, klik Save untuk menyimpan", [added]), indicator: "green" }, 6);
	} else {
		frappe.show_alert({ message: none_message, indicator: "blue" }, 6);
	}
}
