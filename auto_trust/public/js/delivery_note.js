// Read-only, filled by the server (see delivery_note.py): shown even while still empty.
const SERVER_FILLED_FIELDS = [
	"source_document",
	"sam_sync_date", "sam_sync_success", "sam_status_code", "sam_sync_log", "sam_payload",
];

frappe.ui.form.on("Delivery Note", {
	setup(frm) {
		// only the Operation Types of the source warehouse
		frm.set_query("operation_type", () => ({
			filters: { disabled: 0, ...(frm.doc.set_warehouse ? { warehouse: frm.doc.set_warehouse } : {}) },
		}));
	},
	// Set Source Warehouse is filled for new notes (also on save, see delivery_note.py): the user's
	// default warehouse, else Stock Settings'. Notes made from a Sales Order keep the order's.
	async onload(frm) {
		if (!frm.doc.__islocal) return;
		if (!frm.doc.effective_date) frm.set_value("effective_date", frappe.datetime.now_datetime());
		if (!frm.doc.set_warehouse) {
			const warehouse =
				frappe.defaults.get_user_default("Warehouse") ||
				(await frappe.db.get_single_value("Stock Settings", "default_warehouse"));
			if (warehouse) frm.set_value("set_warehouse", warehouse);
		} else if (!frm.doc.operation_type) {
			frm.trigger("set_operation_type");
		}
	},
	refresh(frm) {
		auto_trust.show_when_empty(frm, SERVER_FILLED_FIELDS);
		// Resync is the SAM Integration tab's main action (a solid button)
		frm.fields_dict.resync_sam?.$input?.removeClass("btn-default").addClass("btn-primary");
		if (frm.doc.docstatus === 0) set_source_document(frm);
	},
	// Effective Date is the current time (reset on submit, see delivery_note.py) and can only be
	// changed once Edit Posting Date is ticked; unticking puts it back to now.
	set_posting_time(frm) {
		if (!frm.doc.set_posting_time) frm.set_value("effective_date", frappe.datetime.now_datetime());
	},
	// Placeholder until the SAM API connection exists: say so instead of silently doing nothing.
	resync_sam() {
		frappe.msgprint({
			title: "SAM",
			indicator: "orange",
			message: __("Integrasi SAM belum dikonfigurasi. Resync akan mengirim data Delivery Note ke SAM setelah koneksi API disiapkan."),
		});
	},
	set_warehouse(frm) {
		frm.trigger("set_operation_type");
	},
	is_return(frm) {
		frm.trigger("set_operation_type");
	},
	// the warehouse's Delivery Orders (or Returns) operation
	async set_operation_type(frm) {
		const { message } = await frappe.call("auto_trust.delivery_note.get_default_operation_type", {
			warehouse: frm.doc.set_warehouse,
			is_return: frm.doc.is_return,
		});
		frm.set_value("operation_type", message || null);
	},
});

frappe.ui.form.on("Delivery Note Item", {
	against_sales_order: set_source_document,
	items_remove: set_source_document,
});

// Source Document = the Sales Order(s) the items come from, shown right away (also set on save).
function set_source_document(frm) {
	const orders = [...new Set((frm.doc.items || []).map((row) => row.against_sales_order).filter(Boolean))];
	const value = orders.join(", ") || null;
	if ((frm.doc.source_document || null) !== value) frm.set_value("source_document", value);
}
