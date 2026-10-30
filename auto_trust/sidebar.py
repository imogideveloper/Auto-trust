import frappe

# (workspace sidebar, existing link to insert after, new link, link type, label)
SIDEBAR_LINKS = [
	("Stock", "Brand", "Vehicle Model", "DocType", "Vehicle Model"),
	("Stock", "Vehicle Model", "Vehicle Type", "DocType", "Vehicle Type"),
	("Selling", "Item Group", "Brand", "DocType", "Brand"),
	("Selling", "Brand", "Vehicle Model", "DocType", "Vehicle Model"),
	("Selling", "Vehicle Model", "Vehicle Type", "DocType", "Vehicle Type"),
	# a Sales Order's type and, for B2B, its channel (Auto Trust's own masters), with the customer setup
	("Selling", "Customer Group", "Sales Type", "DocType", "Sales Type"),
	("Selling", "Sales Type", "Sales Channel", "DocType", "Sales Channel"),
	("Buying", "Supplier Group", "Purchase Type", "DocType", "Purchase Type"),
	("Buying", "Purchase Type", "Purchase Team", "DocType", "Purchase Team"),
	("Buying", "Purchase Team", "Purchase Commission Rate", "DocType", "Purchase Commission Rate"),
	# who approves (imogi_finance): the purchases (Request for Quotation, else its Purchase Order) among the rest
	("Buying", "Purchase Commission Rate", "Approval Setting", "DocType", "Approval Setting"),
	# money paid / received without an invoice (imogi_finance), beside the Payment Entry
	("Payments", "Payment Entry", "Administrative Payment Voucher", "DocType", "Payment Voucher"),
	# next to the Profit and Loss Statement it compares by cost center: same sidebar and breadcrumb
	(
		"Financial Reports",
		"Profit and Loss Statement",
		"Profit and Loss per Cost Center",
		"Report",
		"P&L per Cost Center",
	),
]


# (workspace sidebar, link to drop): ERPNext features Auto Trust doesn't use. Auto Trust buys straight from the
# Request for Quotation to the Purchase Order, without Supplier Quotations.
SIDEBAR_HIDDEN = [
	("Buying", "Supplier Quotation"),
	("Buying", "Supplier Quotation Comparison"),
	# no Point of Sale (see SIDEBAR_HIDDEN_SECTIONS)
	("ERPNext Settings", "POS Settings"),
]

# (workspace sidebar, section label): a whole section dropped, its heading and every link under it. Auto Trust
# sells used cars, not over a counter: no Point of Sale (POS, its profiles / invoices / opening and closing
# entries / settings, and the loyalty program that goes with it).
SIDEBAR_HIDDEN_SECTIONS = [
	("Selling", "POS"),
]


# (workspace sidebar, ERPNext's link type, its link, our link type, ours): a link pointed elsewhere. The Assets
# sidebar's Dashboard opens Auto Trust's "Aset Tetap" page (page/asset_overview: book value, what needs action,
# depreciation, per category / branch, the assets): ERPNext's standard "Asset" dashboard can't be edited, and a
# dashboard's widgets can't be laid out as this. (A site migrated before it pointed to the "Aset" dashboard.)
SIDEBAR_RELINKS = [
	("Assets", "Dashboard", "Asset", "Page", "asset-overview"),
	("Assets", "Dashboard", "Aset", "Page", "asset-overview"),
]


# Desktop icons (modules) Auto Trust doesn't use, hidden from the desktop / app switcher: a used-car dealer
# makes nothing, runs no projects and subcontracts nothing. The doctypes stay (a link to them still opens).
HIDDEN_DESKTOP_ICONS = ["Projects", "Manufacturing", "Subcontracting"]


# Sidebar labels too long for one line at the sidebar's width (260px, auto_trust.bundle.css): a short label in
# the sidebar only, the report / doctype keeps its name. {label: short label}
SIDEBAR_LABELS = {
	"Sales Partner Target Variance Based On Item Group": "Partner Target Variance",
	"Sales Person Target Variance Based On Item Group": "Sales Person Target Variance",
	"Employee Hours Utilization Based On Timesheet": "Employee Hours Utilization",
	"Territory Target Variance Based On Item Group": "Territory Target Variance",
	"Customers Without Any Sales Transactions": "Customers Without Sales",
	"Cheques and Deposits Incorrectly cleared": "Incorrectly Cleared Cheques",
	"Dimension-wise Accounts Balance Report": "Dimension-wise Balance",
	"General and Payment Ledger Comparison": "GL vs Payment Ledger",
	"Sales Person-wise Transaction Summary": "Sales Person Transactions",
	"Pending SO Items For Purchase Request": "SO Items to Request",
	"Payment Period Based On Invoice Date": "Payment Period (Invoice)",
	"Itemwise Recommended Reorder Level": "Recommended Reorder Level",
	"Requested Items to Order and Receive": "Requested Items to Order",
	"Prospects Engaged But Not Converted": "Prospects Not Converted",
	"Opportunity Summary by Sales Stage": "Opportunity by Sales Stage",
	"First Response Time for Opportunity": "Opportunity Response Time",
	"Requested Items To Be Transferred": "Items To Be Transferred",
	"Repost Accounting Ledger Settings": "Repost Ledger Settings",
	"Database Storage Usage By Tables": "Database Storage Usage",
	"Customer Addresses And Contacts": "Customer Addresses",
	"Employee Leave Balance Summary": "Leave Balance Summary",
	"Asset Depreciations and Balances": "Asset Depreciation",
	"Consolidated Financial Statement": "Consolidated Statement",
	"Supplier Addresses And Contacts": "Supplier Addresses",
	"Employee Performance Feedback": "Performance Feedback",
	"Customer Acquisition and Loyalty": "Customer Acquisition",
	"Available Stock for Packing Items": "Stock for Packing Items",
	"Work Order Consumed Materials": "Consumed Materials",
	"Serial No and Batch Traceability": "Serial & Batch Traceability",
	"Employees Working on a Holiday": "Working on Holidays",
	"Employees working on a holiday": "Working on Holidays",
	"Process Payment Reconciliation": "Process Reconciliation",
	"Warehouse Wise Stock Balance": "Warehouse Stock Balance",
	"Profit and Loss per Cost Center": "P&L per Cost Center",
	"Deferred Revenue and Expense": "Deferred Revenue/Expense",
	"Accounts Receivable Summary": "Receivable Summary",
	"First Response Time for Issues": "Issue Response Time",
	"Bank Reconciliation Statement": "Bank Recon Statement",
	"Calculated Discount Mismatch": "Discount Mismatch",
	"Permitted Documents For User": "Permitted Documents",
	"Appointment Booking Settings": "Appointment Settings",
}


def add_sidebar_links():
	"""Put our DocTypes and reports into ERPNext's standard workspace sidebars.

	Runs after every migrate: the sidebars are synced from ERPNext's JSON, so an
	upgrade that ships a newer file would otherwise drop links added by hand.
	"""
	for sidebar, after, link_to, link_type, label in SIDEBAR_LINKS:
		if not frappe.db.exists("Workspace Sidebar", sidebar) or not frappe.db.exists(link_type, link_to):
			continue

		doc = frappe.get_doc("Workspace Sidebar", sidebar)
		if any(row.link_to == link_to for row in doc.items):
			continue

		anchor = next((row for row in doc.items if row.link_to == after), None)
		position = doc.items.index(anchor) + 1 if anchor else len(doc.items)
		row = doc.append(
			"items",
			{
				"type": "Link",
				"link_type": link_type,
				"link_to": link_to,
				"label": label,
				"child": anchor.child if anchor else 0,
				"collapsible": 1,
				"indent": anchor.indent if anchor else 0,
			},
		)
		doc.items.remove(row)
		doc.items.insert(position, row)
		for idx, item in enumerate(doc.items, start=1):
			item.idx = idx
		doc.save(ignore_permissions=True)
	remove_sidebar_links()
	relink_sidebar_links()
	shorten_sidebar_labels()
	hide_desktop_icons()


def relink_sidebar_links():
	"""SIDEBAR_RELINKS (again after every migrate, as ERPNext's sidebars are re-synced). On the rows directly, as
	remove_sidebar_links."""
	for sidebar, link_type, theirs, our_type, ours in SIDEBAR_RELINKS:
		if not frappe.db.exists(our_type, ours):
			continue
		rows = frappe.get_all(
			"Workspace Sidebar Item",
			filters={"parenttype": "Workspace Sidebar", "parent": sidebar, "link_type": link_type, "link_to": theirs},
			pluck="name",
		)
		for row in rows:
			frappe.db.set_value("Workspace Sidebar Item", row, {"link_type": our_type, "link_to": ours}, update_modified=False)
		if rows:
			frappe.clear_document_cache("Workspace Sidebar", sidebar)


def hide_desktop_icons():
	"""HIDDEN_DESKTOP_ICONS hidden (again after every migrate: ERPNext's icons are re-synced from its JSON). On
	the rows directly: saving an icon exports it to its app's files."""
	icons = frappe.get_all("Desktop Icon", filters={"name": ("in", HIDDEN_DESKTOP_ICONS), "hidden": 0}, pluck="name")
	for icon in icons:
		frappe.db.set_value("Desktop Icon", icon, "hidden", 1, update_modified=False)
	if icons:
		frappe.cache.delete_key("desktop_icons")
		frappe.cache.delete_key("bootinfo")


def remove_sidebar_links():
	"""Drop SIDEBAR_HIDDEN and SIDEBAR_HIDDEN_SECTIONS from ERPNext's sidebars (again after every migrate, as
	they are re-synced)."""
	hidden = {}
	for sidebar, link_to in SIDEBAR_HIDDEN:
		hidden.setdefault(sidebar, {"links": set(), "sections": set()})["links"].add(link_to)
	for sidebar, section in SIDEBAR_HIDDEN_SECTIONS:
		hidden.setdefault(sidebar, {"links": set(), "sections": set()})["sections"].add(section)

	for sidebar, drop in hidden.items():
		if not frappe.db.exists("Workspace Sidebar", sidebar):
			continue
		doc = frappe.get_doc("Workspace Sidebar", sidebar)
		rows, in_section = [], False
		for row in doc.items:
			if row.type == "Section Break":
				in_section = row.label in drop["sections"]
			if in_section or row.link_to in drop["links"]:
				rows.append(row)
		if not rows:
			continue
		# on the rows directly, not by saving the sidebar: that validates its links, and ERPNext's link a few
		# doctypes missing on a site (ERPNext Settings: Repost Accounting Ledger Settings)
		dropped = {row.name for row in rows}
		frappe.db.delete("Workspace Sidebar Item", {"name": ("in", list(dropped))})
		for idx, item in enumerate((row for row in doc.items if row.name not in dropped), start=1):
			if item.idx != idx:
				frappe.db.set_value("Workspace Sidebar Item", item.name, "idx", idx, update_modified=False)
		frappe.clear_document_cache("Workspace Sidebar", sidebar)


def shorten_sidebar_labels():
	"""SIDEBAR_LABELS on every sidebar (again after every migrate, as ERPNext's are re-synced). Set on the rows
	directly: saving a whole sidebar validates its links, and ERPNext's link a few doctypes missing on a site."""
	rows = frappe.get_all(
		"Workspace Sidebar Item",
		filters={"parenttype": "Workspace Sidebar", "label": ["in", list(SIDEBAR_LABELS)]},
		fields=["name", "label", "parent"],
	)
	for row in rows:
		frappe.db.set_value("Workspace Sidebar Item", row.name, "label", SIDEBAR_LABELS[row.label], update_modified=False)
	for parent in {row.parent for row in rows}:
		frappe.clear_document_cache("Workspace Sidebar", parent)


def shorten_boot_sidebar_labels(bootinfo):
	"""extend_bootinfo: SIDEBAR_LABELS also on the sidebars Frappe builds from a module at boot (Accounts, HR,
	Core...), which have no Workspace Sidebar rows to rename."""
	for sidebar in (bootinfo.get("workspace_sidebar_item") or {}).values():
		for item in sidebar.get("items") or []:
			short = SIDEBAR_LABELS.get(item.get("label"))
			if short:
				item["label"] = short
