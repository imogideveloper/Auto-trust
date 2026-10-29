// Form behaviour shared by the selling documents laid out alike (Quotation, Sales Order).
frappe.provide("auto_trust.selling");

// Frappe/ERPNext hide Series once the document is saved; keep it visible (read-only via
// set_only_once) and show the document number there, like the form title. Display
// only: the stored naming_series stays the pattern ERPNext needs (e.g. for amendments).
auto_trust.selling.keep_series_visible = function (Controller) {
	const refresh = Controller.prototype.refresh;
	Controller.prototype.refresh = function (...args) {
		const result = refresh.apply(this, args);
		show_name_in_series(this.frm);
		this.frm.toggle_display("naming_series", true);
		return result;
	};
};

// SAM Integration fields stay visible while empty (status ones are filled by the integration, and on a
// submitted document every empty field would otherwise disappear).
auto_trust.selling.SAM_FIELDS = [
	"tdms_opportunity_no", "sam_spk_id", "document_urls", "auto2000_branch", "salesman_auto2000", "supervisor_auto2000",
	"sam_spk_sync_date", "sam_spk_status_code", "sam_spk_sync_log", "sam_spk_payload",
];

// More Info > Shipping / Invoicing / Sales Information: the block keeps its layout on submitted documents
// (Heading included: without a value it would be hidden too).
auto_trust.selling.MORE_INFO_FIELDS = [
	"set_warehouse", "shipping_policy", "delivery_date", "do_date", "invoicing_heading", "order_date",
	"billing_date", "payment_date", "booking_no", "operating_unit_display", "sales_order_tags",
	"sales_team_group", "po_no", "cost_center",
];

// More Info > Commission & Sales Team: likewise.
auto_trust.selling.COMMISSION_FIELDS = [
	"commission_heading", "sales_partner", "commission_rate", "amount_eligible_for_commission", "total_commission", "sales_team",
];

// More Info > Other Settings: likewise.
auto_trust.selling.OTHER_SETTINGS_FIELDS = [
	"letter_head", "select_print_heading", "language", "group_same_items", "title", "utm_source", "utm_medium",
	"utm_campaign", "utm_content", "auto_repeat", "from_date", "to_date",
];

// Taxes and Charges: Tax Category / Tax Template / Shipping Rule keep their three columns on submitted
// documents (and on an invoice made from an order, where they are read-only), instead of the template left
// alone in the middle column.
auto_trust.selling.TAX_FIELDS = ["tax_category", "taxes_and_charges", "shipping_rule"];

// Keep the read-only Operating Unit copy in the More Info tab in step with the main field.
auto_trust.selling.operating_unit_events = {
	onload: sync_operating_unit,
	operating_unit: sync_operating_unit,
};

function show_name_in_series(frm) {
	const field = frm.fields_dict.naming_series;
	if (!field || field._auto_trust_show_name) return;
	field._auto_trust_show_name = true;

	const set_disp_area = field.set_disp_area;
	field.set_disp_area = function (value) {
		set_disp_area.call(this, value);
		if (!this.frm.doc.__islocal) $(this.disp_area).text(this.frm.doc.name);
	};
}

function sync_operating_unit(frm) {
	if (frm.doc.docstatus === 0 && frm.doc.operating_unit_display !== frm.doc.operating_unit) {
		frm.set_value("operating_unit_display", frm.doc.operating_unit);
	}
}

// ERPNext shows Customer Name whenever it differs from the Customer's ID. Customers are identified by their
// No. Customer now (patches/customer_id_is_customer_no.py) and the Customer field shows their name
// (show_title_field_in_link), so the two always differ and the name would be shown twice: keep it hidden.
// ERPNext builds a fresh SellingController each time a selling doctype's script loads
// (erpnext.sales_common.setup_selling_controller), so patch every class it builds.
(() => {
	const sales_common = erpnext.sales_common;
	if (!sales_common?.setup_selling_controller || sales_common._auto_trust_customer_name) return;
	sales_common._auto_trust_customer_name = true;

	const setup_selling_controller = sales_common.setup_selling_controller;
	sales_common.setup_selling_controller = function (...args) {
		const result = setup_selling_controller.apply(this, args);
		const SellingController = erpnext.selling.SellingController;
		const refresh = SellingController.prototype.refresh;
		SellingController.prototype.refresh = function (...refresh_args) {
			const out = refresh.apply(this, refresh_args);
			this.frm.toggle_display("customer_name", false);
			return out;
		};
		return result;
	};
})();
