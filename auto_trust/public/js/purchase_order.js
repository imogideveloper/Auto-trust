// Purchase Order laid out as the Request for Quotation (same header, items and Other Information tab, see
// request_for_quotation.js): Auto Trust Branch from the user's Employee, and its warehouse, Cost Center and
// Deliver To (also set on save, see request_for_quotation.py / purchase_order.py).
frappe.ui.form.on("Purchase Order", {
	async onload(frm) {
		if (!frm.is_new() || frm.doc.operating_unit) return;
		const branch = await frappe.xcall("auto_trust.request_for_quotation.get_user_branch");
		if (branch && !frm.doc.operating_unit) frm.set_value("operating_unit", branch);
	},
	setup(frm) {
		// no "(IDR)" after the labels: Auto Trust buys in Rupiah only (another currency still gets its code)
		const set_currency_labels = frm.set_currency_labels.bind(frm);
		frm.set_currency_labels = (fields, currency, parentfield) =>
			currency === erpnext.get_currency(frm.doc.company) ? null : set_currency_labels(fields, currency, parentfield);
		frm.set_query("purchase_type", () => ({ filters: { disabled: 0 } }));
		frm.set_query("purchase_team", () => ({ filters: { disabled: 0 } }));
		// Appraiser: active employees with the Appraiser designation only (checked on save too, purchase_order.py)
		frm.set_query("appraiser", () => ({ filters: { designation: "Appraiser", status: "Active" } }));
		frm.set_query("deliver_to", () => ({ filters: { operation: "Receipts", disabled: 0 } }));
		frm.set_query("shipping_rule", () => ({ filters: { shipping_rule_type: "Buying", disabled: 0 } }));
		auto_trust.purchase_grid_formatters(frm, "Purchase Order Item", "rate");
	},
	// Tax Category -> Tax Template, as on the RFQ: the Tax Rule for the vendor, else the purchase template of that
	// category (ERPNext's own handler only looks for a Tax Rule)
	async tax_category(frm) {
		if (!frm.doc.tax_category) return;
		await new Promise((resolve) => frappe.after_ajax(resolve));
		const template = await frappe.xcall("auto_trust.request_for_quotation.get_tax_template", {
			company: frm.doc.company,
			tax_category: frm.doc.tax_category,
			supplier: frm.doc.supplier,
			date: frm.doc.transaction_date,
		});
		if (template && template !== frm.doc.taxes_and_charges) frm.set_value("taxes_and_charges", template);
	},
	refresh(frm) {
		auto_trust.show_when_empty(frm, [...auto_trust.PURCHASE_HEADER_FIELDS, ...auto_trust.OTHER_INFO_FIELDS, ...auto_trust.PURCHASE_TAX_FIELDS]);
		auto_trust.align_label_column(frm);
		// totals in line with the Rate column of the items / the Total column of the taxes
		auto_trust.align_totals_under_column(frm, [
			{ grid: "items", column: "rate", sections: ["sb_last_purchase"], raise_beside_footer: true },
			{ grid: "taxes", column: "total", sections: ["totals", "totals_section", "section_break_tnkm"] },
		]);
		add_handover_buttons(frm);
	},
	async operating_unit(frm) {
		const branch = await auto_trust.branch_defaults(frm);
		if (branch.warehouse) frm.set_value("set_warehouse", branch.warehouse);
		if (branch.receipts) frm.set_value("deliver_to", branch.receipts);
		if (!branch.cost_center) return;
		for (const row of frm.doc.items || []) {
			frappe.model.set_value(row.doctype, row.name, "cost_center", branch.cost_center);
		}
	},
});

// Handover documents of a car bought (Acquisition), as in Odoo (auto_trust/handover.py): once the order is
// submitted and approved, each printed from the Handover Documents menu (its PDF), or all sent to the seller by
// email, attached to the order and ticked in the email dialog
const HANDOVER_FORMATS = [
	"Tanda Terima Kendaraan",
	"Tanda Terima Surat Kendaraan",
	"Surat Pernyataan Used Car Tidak Dalam Sengketa",
	"Surat Pernyataan Alokasi Pembayaran Kendaraan",
	"Surat Kuasa Pengambilan BPKB",
	"Surat Kuasa Handover Kendaraan",
	"Order Tarik Kendaraan",
	"Kwitansi Kosong",
];

// the documents in a Handover Documents menu at the right end of the tab bar (by the Connections buttons), the
// email in the form's info panel (the top bar's sidebar button)
function add_handover_buttons(frm) {
	const doc = frm.doc;
	const ready =
		doc.docstatus === 1 &&
		doc.purchase_type === "Acquisition" &&
		!["Pending Approval", "Rejected"].includes(doc.approval_status) &&
		!["Closed", "Cancelled"].includes(doc.status);
	auto_trust.set_tab_bar_menu(frm, "handover", {
		label: __("Handover Documents"),
		icon: "file-text",
		items: ready
			? HANDOVER_FORMATS.map((print_format) => ({
					label: __(print_format),
					click: () => {
						const query = new URLSearchParams({ doctype: doc.doctype, name: doc.name, format: print_format, no_letterhead: 1 });
						window.open(`/api/method/frappe.utils.print_format.download_pdf?${query}`);
					},
			  }))
			: [],
	});
	auto_trust.set_panel_actions(
		frm,
		"handover",
		ready ? [{ label: __("Send Handover Docs by Email"), icon: "mail", click: () => send_handover_docs(frm) }] : []
	);
}

// the email dialog opens at once; the documents are made meanwhile (made again: the order as it is now) and
// added ticked when ready, Send waiting for them
async function send_handover_docs(frm) {
	const doc = frm.doc;
	const supplier_email = doc.contact_email
		? null
		: frappe.db.get_value("Supplier", doc.supplier, "email_id").then((r) => r.message?.email_id || "");
	const composer = new frappe.views.CommunicationComposer({
		doc,
		frm,
		recipients: doc.contact_email || "",
		subject: `${__("Dokumen Handover")} ${doc.name}`,
		message: handover_message(doc),
	});
	const dialog = composer.dialog;
	// the To field's contact list not dropped open over the letter (the dialog wide: email_attachments.js)
	setTimeout(() => {
		const $to = dialog.fields_dict.recipients.$input;
		$to?.trigger("blur");
		$to?.get(0)?.awesomplete?.close();
		dialog.$wrapper.find(".awesomplete > ul").attr("hidden", true);
	}, 400);
	// no email for the vendor yet: say where it comes from, instead of an empty To
	const no_email = () => {
		// (a warning: under the field, not behind the info icon, form_description_icon.js)
		dialog.fields_dict.recipients.df.at_description_inline = 1;
		dialog.set_df_property("recipients", "description", __("Vendor {0} belum punya email: isi di Supplier, atau ketik alamatnya di sini.", [frappe.utils.escape_html(doc.supplier_name || doc.supplier || "")]));
	};
	if (supplier_email) {
		supplier_email.then((email) => {
			if (!email) no_email();
			else if (!dialog.get_value("recipients")) dialog.set_value("recipients", email);
		});
	}

	// the order's earlier copies, about to be replaced, out of the list; a note until the new ones are in
	const names = new Set(HANDOVER_FORMATS.map((format) => `${format} - ${doc.name}.pdf`));
	const $list = $(dialog.fields_dict.select_attachments.wrapper).find(".attach-list");
	const drop_old = () =>
		$list.children().each((_, row) => {
			if (names.has($(row).attr("title") || $(row).find("label").attr("title"))) $(row).remove();
		});
	drop_old();
	const $note = $(`<p class="text-muted small at-handover-note">${__("Menyiapkan dokumen handover...")}</p>`).prependTo($list);
	const $send = dialog.get_primary_btn().prop("disabled", true);

	try {
		const files = await frappe.xcall("auto_trust.handover.send_files", { name: doc.name });
		drop_old();
		for (const file of files) composer.render_attachment_rows(file);
		// the form's Attachments with the new copies (reloading the whole form froze the dialog for seconds)
		const docinfo = frm.get_docinfo();
		docinfo.attachments = (docinfo.attachments || []).filter((f) => !names.has(f.file_name)).concat(files);
		frm.attachments?.refresh();
	} catch (e) {
		$note.text(__("Dokumen handover gagal dibuat."));
		throw e;
	} finally {
		$send.prop("disabled", false);
	}
	$note.remove();
}

// the handover email, as a letter: the seller addressed, the order and its car, the handover schedule, a closing
// with the sender and the company (paragraphs apart: the editor and the email have no paragraph spacing)
const ID_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const ID_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function long_date(value) {
	if (!value) return "";
	const date = frappe.datetime.str_to_obj(value);
	const text = `${ID_DAYS[date.getDay()]}, ${date.getDate()} ${ID_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
	// a date and time: the time too, unless midnight
	const time = String(value).length > 10 && (date.getHours() || date.getMinutes()) ? `, ${__("pukul")} ${moment(date).format("HH:mm")}` : "";
	return text + time;
}

function handover_message(doc) {
	const esc = (value) => frappe.utils.escape_html(value || "");
	const gap = "<p><br></p>";
	const car = (doc.items || [])[0];
	const details = [
		[__("Nomor PO"), doc.name],
		[__("Kendaraan"), car?.item_name || car?.item_code],
		[__("Serah terima unit"), long_date(doc.planned_unit_handover)],
		[__("Serah terima SSK"), long_date(doc.planned_ssk_handover)],
	].filter(([, value]) => value);
	return [
		`<p>${__("Yth. Bapak/Ibu")} <strong>${esc(doc.seller_name || doc.supplier_name)}</strong>,</p>`,
		gap,
		`<p>${__("Dengan hormat,")}</p>`,
		`<p>${__("Bersama email ini kami lampirkan dokumen handover untuk pembelian kendaraan berikut:")}</p>`,
		`<ul>${details.map(([label, value]) => `<li>${label}: <strong>${esc(value)}</strong></li>`).join("")}</ul>`,
		gap,
		`<p>${__("Mohon dokumen terlampir diperiksa dan dikonfirmasi, serta serah terima dilakukan sesuai jadwal di atas.")}</p>`,
		gap,
		`<p>${__("Terima kasih atas kerja samanya.")}</p>`,
		gap,
		`<p>${__("Hormat kami,")}</p>`,
		`<p>${esc(frappe.session.user_fullname)}</p>`,
		`<p><strong>${esc(doc.company)}</strong></p>`,
	].join("");
}

frappe.ui.form.on("Purchase Order Item", {
	handover_datetime: auto_trust.set_scheduled_date,
	items_remove: auto_trust.set_scheduled_date,
	async items_add(frm, cdt, cdn) {
		const { cost_center } = await auto_trust.branch_defaults(frm);
		if (cost_center) frappe.model.set_value(cdt, cdn, "cost_center", cost_center);
	},
});
