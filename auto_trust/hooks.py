app_name = "auto_trust"
app_title = "Auto Trust"
app_publisher = "Auto Trust"
app_description = "Customizations for Auto Trust"
app_email = "imogi.indonesia@gmail.com"
app_license = "mit"

# Apps
# ------------------

# required_apps = []

# Each item in the list will be shown as an app in the apps page
# add_to_apps_screen = [
# 	{
# 		"name": "auto_trust",
# 		"logo": "/assets/auto_trust/logo.png",
# 		"title": "Auto Trust",
# 		"route": "/auto_trust",
# 		"has_permission": "auto_trust.api.permission.has_app_permission"
# 	}
# ]

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# (list_fit_columns: every list's columns sized to their content, as otoexpert; plain files, served without a build -
# ?v= raised with every change to them, or a browser keeps its cached copy)
app_include_css = ["auto_trust.bundle.css", "/assets/auto_trust/css/list_fit_columns.css?v=20261202c"]
app_include_js = ["auto_trust.bundle.js", "/assets/auto_trust/js/list_fit_columns.js?v=20261202c", "/assets/auto_trust/js/datepicker_edge.js?v=20261204a"]

# the Reset Data button (Administrator + imogi only): shown when on, see reset_data.py
boot_session = "auto_trust.reset_data.boot_session"

# include js, css files in header of web template
# web_include_css = "/assets/auto_trust/css/auto_trust.css"
# web_include_js = "/assets/auto_trust/js/auto_trust.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "auto_trust/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
doctype_js = {
	"Address": "public/js/address.js",
	"Branch": "public/js/branch.js",
	"Delivery Note": "public/js/delivery_note.js",
	"Designation": "public/js/designation.js",
	"Employee": "public/js/employee.js",
	"Expense Request": "public/js/expense_request.js",
	"Holiday List": "public/js/holiday_list.js",
	"Tax Invoice OCR Upload": "public/js/tax_invoice_ocr_upload.js",
	"Item": "public/js/item.js",
	"Item Price": "public/js/item_price.js",
	"Administrative Payment Voucher": "public/js/administrative_payment_voucher.js",
	"Customer Receipt": "public/js/customer_receipt.js",
	"Payment Entry": "public/js/payment_entry.js",
	"Purchase Invoice": "public/js/purchase_invoice.js",
	"Purchase Order": "public/js/purchase_order.js",
	"Quotation": "public/js/quotation.js",
	"Request for Quotation": "public/js/request_for_quotation.js",
	"Payment Order": "public/js/payment_order.js",
	"Payment Reconciliation": "public/js/payment_reconciliation.js",
	"Process Payment Reconciliation": "public/js/process_payment_reconciliation.js",
	"Unreconcile Payment": "public/js/unreconcile_payment.js",
	"Sales Invoice": "public/js/sales_invoice.js",
	"Sales Order": "public/js/sales_order.js",
	"Salary Component": "public/js/salary_component.js",
	"Supplier": "public/js/supplier.js",
	"User": ["public/js/user.js", "public/js/user_module_access.js"],
}
doctype_list_js = {
	"Asset Capitalization": "public/js/asset_capitalization_list.js",
	"Asset Depreciation Schedule": "public/js/asset_depreciation_schedule_list.js",
	"Customer": "public/js/customer_list.js",
	"Delivery Note": "public/js/delivery_note_list.js",
	"Employee": "public/js/employee_list.js",
	"Item": "public/js/item_list.js",
	"Item Price": "public/js/item_price_list.js",
	"Payment Entry": "public/js/payment_entry_list.js",
	"Payment Order": "public/js/payment_order_list.js",
	"Payment Request": "public/js/payment_request_list.js",
	"Repost Accounting Ledger": "public/js/repost_accounting_ledger_list.js",
	"Process Payment Reconciliation": "public/js/process_payment_reconciliation_list.js",
	"Stock Entry": "public/js/stock_entry_list.js",
	"Stock Reconciliation": "public/js/stock_reconciliation_list.js",
	"Unreconcile Payment": "public/js/unreconcile_payment_list.js",
	"Purchase Commission Rate": "public/js/purchase_commission_rate_list.js",
	"Incentive Rate": "public/js/incentive_rate_list.js",
	"Purpose of Travel": "public/js/purpose_of_travel_list.js",
	"Purchase Invoice": "public/js/purchase_invoice_list.js",
	"Pick List": "public/js/pick_list_list.js",
	"Purchase Order": "public/js/purchase_order_list.js",
	"Purchase Receipt": "public/js/purchase_receipt_list.js",
	"Quotation": "public/js/quotation_list.js",
	"Request for Quotation": "public/js/request_for_quotation_list.js",
	"Sales Invoice": "public/js/sales_invoice_list.js",
	"Sales Order": "public/js/sales_order_list.js",
	"Vehicle Log": "public/js/vehicle_log_list.js",
	"Leave Application": "public/js/leave_application_list.js",
	"Leave Policy Assignment": "public/js/leave_policy_assignment_list.js",
	"Payroll Entry": "public/js/payroll_entry_list.js",
}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "auto_trust/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# automatically load and sync documents of this doctype from downstream apps
# importable_doctypes = [doctype_1]

# Jinja
# ----------

# add methods and filters to jinja environment
jinja = {
	"methods": [
		"auto_trust.jinja.tanggal",
		"auto_trust.jinja.terbilang",
		"auto_trust.jinja.car_details",
		"auto_trust.jinja.invoice_payments",
		"auto_trust.jinja.company_info",
		"auto_trust.jinja.address_parts",
		"auto_trust.jinja.payment_purpose",
		"auto_trust.handover.handover_data",
	],
}
# jinja = {
# 	"methods": "auto_trust.utils.jinja_methods",
# 	"filters": "auto_trust.utils.jinja_filters"
# }

# Installation
# ------------

# before_install = "auto_trust.install.before_install"
after_install = "auto_trust.install.after_install"
setup_wizard_complete = "auto_trust.install.after_setup_wizard"
after_migrate = "auto_trust.sidebar.add_sidebar_links"
extend_bootinfo = ["auto_trust.sidebar.shorten_boot_sidebar_labels", "auto_trust.sidebar.hide_boot_features", "auto_trust.branch_access.branch_context", "auto_trust.module_access.extend_bootinfo"]

# Uninstallation
# ------------

# before_uninstall = "auto_trust.uninstall.before_uninstall"
# after_uninstall = "auto_trust.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "auto_trust.utils.before_app_install"
# after_app_install = "auto_trust.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "auto_trust.utils.before_app_uninstall"
# after_app_uninstall = "auto_trust.utils.after_app_uninstall"

# Build
# ------------------
# To hook into the build process

# after_build = "auto_trust.build.after_build"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "auto_trust.notifications.get_notification_config"

# Awesome Bar
# -----------
# Extra search results: list of dicts with label, description, route, index.
# route: ["List", "ToDo"], "/desk/docs/some/page", or "https://example.com"
# awesomebar_search = ["auto_trust.search.awesomebar_results"]

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# Module Access: a menu switched off for one user lists nothing and opens nothing for them (module_access.py)
permission_query_conditions = {"*": "auto_trust.module_access.permission_query_conditions"}
has_permission = {"*": "auto_trust.module_access.has_permission"}

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
# 	}
# }

# Scheduled Tasks
# ---------------

# scheduler_events = {
# 	"all": [
# 		"auto_trust.tasks.all"
# 	],
# 	"daily": [
# 		"auto_trust.tasks.daily"
# 	],
# 	"hourly": [
# 		"auto_trust.tasks.hourly"
# 	],
# 	"weekly": [
# 		"auto_trust.tasks.weekly"
# 	],
# 	"monthly": [
# 		"auto_trust.tasks.monthly"
# 	],
# }

# Testing
# -------

# before_tests = "auto_trust.install.before_tests"

# Extend DocType Class
# ------------------------------
#
# Specify custom mixins to extend the standard doctype controller.
# extend_doctype_class = {
# 	"Task": "auto_trust.custom.task.CustomTaskMixin"
# }

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "auto_trust.event.get_events"
# }
# the ledger-based financial reports by the user's branches / the branch they work in (branch_reports.py)
override_whitelisted_methods = {
	"frappe.desk.query_report.run": "auto_trust.branch_reports.run",
	"frappe.desk.query_report.export_query": "auto_trust.branch_reports.export_query",
}
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "auto_trust.task.get_dashboard_data"
# }
override_doctype_dashboards = {
	"Request for Quotation": "auto_trust.request_for_quotation.get_dashboard_data",
	"Brand": "auto_trust.brand.get_dashboard_data",
	"Payment Entry": "auto_trust.payment_entry.get_dashboard_data",
}

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
# ERPNext report patches (report_patches.py: the Customer Name column in Accounts Receivable)
before_request = ["auto_trust.report_patches.apply", "auto_trust.payment_entry.apply_patches", "auto_trust.hrms_patches.apply"]
# after_request = ["auto_trust.utils.after_request"]

# Job Events
# ----------
before_job = ["auto_trust.report_patches.apply", "auto_trust.payment_entry.apply_patches", "auto_trust.hrms_patches.apply"]
# after_job = ["auto_trust.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"auto_trust.auth.validate"
# ]

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }

# Translation
# ------------
# List of apps whose translatable strings should be excluded from this app's translations.
# ignore_translatable_strings_from = []


fixtures = [
	{"dt": "Custom Field", "filters": [["module", "=", "Auto Trust"]]},
	{"dt": "Property Setter", "filters": [["module", "=", "Auto Trust"]]},
	# the "Aset" dashboard (Assets sidebar, see sidebar.SIDEBAR_RELINKS), its cards and charts
	{"dt": "Number Card", "filters": [["module", "=", "Auto Trust"]]},
	{"dt": "Dashboard Chart", "filters": [["module", "=", "Auto Trust"]]},
	{"dt": "Dashboard", "filters": [["name", "in", ["Aset"]]]},
	{"dt": "Print Format", "filters": [["name", "in", ["Invoice Auto Trust", "Print out SPK", "OKK", "Bukti Penerimaan", "Slip Gaji"]]]},
]

doc_events = {
	# every transaction's Branch filled in when empty, and users' branches following their Employee / Access All
	# Branches (branch_access.py)
	"*": {
		"before_validate": "auto_trust.branch_access.set_branch",
		# (a transaction's number starts with its branch's code: 101-SINV-2026-00001)
		"autoname": "auto_trust.branch_access.autoname",
	},
	"User": {
		"validate": [
			"auto_trust.branch_access.user_validate",
			"auto_trust.user_info.user_validate",
			"auto_trust.module_access.user_validate",
		],
		"on_update": ["auto_trust.branch_access.user_changed", "auto_trust.module_access.user_changed"],
	},
	"Address": {
		"before_naming": "auto_trust.address.set_address_title",
	},
	"Asset": {
		"on_update": "auto_trust.asset_depreciation_schedule.refresh_of_asset",
		"on_update_after_submit": "auto_trust.asset_depreciation_schedule.refresh_of_asset",
	},
	"Asset Capitalization": {
		"validate": "auto_trust.asset_capitalization.set_summary",
	},
	"Vehicle Log": {
		"validate": "auto_trust.vehicle_log.set_summary",
		"on_update": "auto_trust.purpose_of_travel.refresh_of_request",
		"on_submit": "auto_trust.purpose_of_travel.refresh_of_request",
		"on_cancel": "auto_trust.purpose_of_travel.refresh_of_request",
		"on_trash": "auto_trust.purpose_of_travel.refresh_of_request",
	},
	"Travel Request": {
		"on_update": "auto_trust.purpose_of_travel.refresh_of_request",
		"on_submit": "auto_trust.purpose_of_travel.refresh_of_request",
		"on_cancel": "auto_trust.purpose_of_travel.refresh_of_request",
		"on_trash": "auto_trust.purpose_of_travel.refresh_of_request",
	},
	"Stock Entry": {
		"validate": "auto_trust.stock_entry.set_summary",
	},
	"Asset Depreciation Schedule": {
		"validate": "auto_trust.asset_depreciation_schedule.set_summary",
	},
	"Asset Movement": {
		"on_submit": "auto_trust.asset_depreciation_schedule.refresh_of_asset_movement",
		"on_cancel": "auto_trust.asset_depreciation_schedule.refresh_of_asset_movement",
	},
	"Branch": {
		"validate": "auto_trust.branch.set_location",
		"on_update": "auto_trust.branch.sync_shift_location",
	},
	"Customer": {
		"before_insert": "auto_trust.customer.set_customer_no",
	},
	"Employee Checkin": {
		"validate": "auto_trust.branch.validate_checkin_location",
	},
	"Employee": {
		"validate": ["auto_trust.employee.validate_identity_numbers", "auto_trust.employee.set_ter_category"],
		"on_update": ["auto_trust.branch_access.employee_changed", "auto_trust.user_info.employee_changed"],
	},
	"Shift Assignment": {
		"before_validate": "auto_trust.branch.set_shift_location",
	},
	"Delivery Note": {
		"before_validate": [
			"auto_trust.delivery_note.set_default_source_warehouse",
			"auto_trust.delivery_note.set_default_operation_type",
		],
		"validate": [
			"auto_trust.delivery_note.set_source_document",
			"auto_trust.delivery_note.set_item_summary",
			"auto_trust.cost_center.set_from_branch",
		],
		"on_submit": "auto_trust.delivery_note.set_effective_date",
	},
	"Purchase Invoice": {
		"before_validate": [
			"auto_trust.cost_center.set_tax_cost_center",
			"auto_trust.purchase_invoice.set_purchase_details",
			"auto_trust.purchase_invoice.set_purchase_orders",
			"auto_trust.purchase_order.set_acquisition_tax_category",
		],
	},
	"Purchase Order": {
		"before_insert": "auto_trust.request_for_quotation.set_operating_unit",
		"before_validate": [
			"auto_trust.request_for_quotation.check_one_purchase_order",
			"auto_trust.request_for_quotation.set_item_warehouses",
			"auto_trust.request_for_quotation.set_item_cost_centers",
			"auto_trust.cost_center.set_tax_cost_center",
			"auto_trust.purchase_order.set_deliver_to",
			"auto_trust.purchase_order.set_scheduled_date",
			"auto_trust.purchase_order.set_item_summary",
			"auto_trust.purchase_order.check_appraiser",
			"auto_trust.purchase_order.set_acquisition_tax_category",
		],
		"on_submit": [
			"auto_trust.purchase_order.set_approval_date",
			"auto_trust.request_for_quotation.update_po_created",
		],
		# approved by its last approver (imogi_finance's purchase approval)
		"on_approved": "auto_trust.purchase_order.set_approval_date",
		"on_cancel": "auto_trust.request_for_quotation.update_po_created",
		"onload": "auto_trust.purchase_order.onload",
	},
	"Supplier Quotation": {
		"before_validate": "auto_trust.request_for_quotation.set_rates_from_rfq",
	},
	"Request for Quotation": {
		"before_insert": "auto_trust.request_for_quotation.set_operating_unit",
		"before_validate": [
			"auto_trust.request_for_quotation.set_suppliers_from_vendor",
			"auto_trust.request_for_quotation.set_item_required_dates",
			"auto_trust.request_for_quotation.set_item_warehouses",
			"auto_trust.purchase_order.set_deliver_to",
			"auto_trust.purchase_order.set_scheduled_date",
			"auto_trust.request_for_quotation.set_item_cost_centers",
			"auto_trust.request_for_quotation.set_item_rates",
			"auto_trust.request_for_quotation.set_list_fields",
			"auto_trust.request_for_quotation.calculate_taxes",
			"auto_trust.request_for_quotation.set_received_billed_qty",
			"auto_trust.purchase_order.check_appraiser",
			"auto_trust.purchase_order.set_acquisition_tax_category",
		],
		"onload": [
			"auto_trust.request_for_quotation.set_received_billed_qty",
			"auto_trust.purchase_order.set_purchase_status",
			"auto_trust.request_for_quotation.set_purchase_order_onload",
		],
		"on_submit": "auto_trust.purchase_order.set_approval_date",
		"on_approved": "auto_trust.purchase_order.set_approval_date",
	},
	"Sales Invoice": {
		"before_validate": "auto_trust.sales_invoice.set_taxes_from_sales_order",
		"validate": [
			"auto_trust.selling_discount.sync_discount",
			"auto_trust.sales_invoice.set_sales_order",
			"auto_trust.cost_center.set_from_branch",
			"auto_trust.sales_order.set_car_fields",
			"auto_trust.sales_invoice.set_items_summary",
		],
	},
	"Item": {
		"before_naming": "auto_trust.item.set_car_item_code",
		"validate": [
			"auto_trust.item.set_stnk_days",
			"auto_trust.item.validate_vehicle_model",
			"auto_trust.item.set_car_item_name",
			"auto_trust.item.validate_chassis_in_stock",
			"auto_trust.item.log_license_plate",
			"auto_trust.item.set_total_commission",
			"auto_trust.item.set_total_repair_cost",
		],
	},
	"Quotation": {
		"validate": [
			"auto_trust.selling_discount.sync_discount",
			"auto_trust.sales_order.validate_salesperson",
			"auto_trust.sales_order.clear_channel",
			"auto_trust.sales_order.sync_operating_unit",
			"auto_trust.quotation.set_customer_no",
			"auto_trust.sales_order.set_car_fields",
			"auto_trust.cost_center.set_from_branch",
			"auto_trust.quotation.calculate_commission",
		],
	},
	"Payment Order": {
		"before_validate": [
			"auto_trust.payment_order.set_company",
			"auto_trust.payment_order.set_suppliers",
			"auto_trust.payment_order.set_totals",
		],
		"before_submit": "auto_trust.payment_order.set_to_pay",
	},
	"Pick List": {
		"before_validate": "auto_trust.pick_list.set_summary",
	},
	"Stock Reconciliation": {
		"before_validate": "auto_trust.stock_reconciliation.set_summary",
	},
	"Purchase Receipt": {
		"before_validate": "auto_trust.purchase_receipt.set_summary",
	},
	"Repost Accounting Ledger": {
		"before_validate": "auto_trust.repost_accounting_ledger.set_summary",
	},
	"Process Payment Reconciliation": {
		"before_validate": "auto_trust.process_payment_reconciliation.set_party_name",
	},
	"Unreconcile Payment": {
		"before_validate": "auto_trust.unreconcile_payment.set_summary",
	},
	"Journal Entry": {
		"on_submit": [
			"auto_trust.payment_order.update_payment_status",
			"auto_trust.asset_depreciation_schedule.refresh_of_journal_entry",
			"auto_trust.payroll_entry.refresh_of_journal_entry",
		],
		"on_cancel": [
			"auto_trust.payment_order.update_payment_status",
			"auto_trust.asset_depreciation_schedule.refresh_of_journal_entry",
			"auto_trust.payroll_entry.refresh_of_journal_entry",
		],
	},
	# the Payroll Entry list's totals and stage (auto_trust/payroll_entry.py)
	"Payroll Entry": {
		"on_update": "auto_trust.payroll_entry.refresh_of_payroll_entry",
		"on_submit": "auto_trust.payroll_entry.refresh_of_payroll_entry",
		"on_cancel": "auto_trust.payroll_entry.refresh_of_payroll_entry",
	},
	"Salary Slip": {
		"after_insert": "auto_trust.payroll_entry.refresh_of_salary_slip",
		"on_submit": "auto_trust.payroll_entry.refresh_of_salary_slip",
		"on_cancel": "auto_trust.payroll_entry.refresh_of_salary_slip",
		"after_delete": "auto_trust.payroll_entry.refresh_of_salary_slip",
	},
	"Payment Request": {
		"before_validate": [
			"auto_trust.payment_request.set_party_name",
			"auto_trust.payment_request.set_transaction_date",
		],
	},
	"Payment Entry": {
		"before_validate": [
			"auto_trust.payment_entry.set_transaction_reference",
			"auto_trust.payment_entry.set_customer_no",
		],
		# a customer's payment settles its differences only through the Payment Difference Types
		"validate": "auto_trust.payment_entry.validate_differences",
		# (its PPh 23 deductions in imogi_finance's Bukti Potong register, In)
		"on_submit": ["auto_trust.payment_order.update_payment_status", "auto_trust.payment_entry.sync_bupot"],
		"on_cancel": ["auto_trust.payment_order.update_payment_status", "auto_trust.payment_entry.sync_bupot"],
	},
	"Sales Order": {
		"before_validate": "auto_trust.sales_order.set_item_delivery_dates",
		"validate": [
			"auto_trust.selling_discount.sync_discount",
			"auto_trust.sales_order.validate_salesperson",
			"auto_trust.sales_order.sync_operating_unit",
			"auto_trust.sales_order.set_car_fields",
			"auto_trust.cost_center.set_from_branch",
		],
	},
}
