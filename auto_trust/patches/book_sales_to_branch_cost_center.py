import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_field

from auto_trust.cost_center import CHILD_TABLES, branch_cost_center, source_branch

# Branch (Operating Unit) -> its Cost Center
BRANCH_COST_CENTERS = {
	"HO": "Head Office - AT",
	"Toyota Trust Bintaro": "AAT-001 Bintaro - AT",
	"Toyota Trust Kalimalang": "AAT-002 Kalimalang - AT",
	"Toyota Trust Cibinong": "AAT-003 Cibinong - AT",
	"Toyota Trust Bandung Cibiru": "AAT-004 Bandung Cibiru - AT",
	"Toyota Trust Karawang": "AAT-005 Karawang - AT",
	"Toyota Trust Surabaya": "AAT-006 Surabaya - AT",
	"Toyota Trust Medan": "AAT-007 Medan - AT",
	"Toyota Trust Bumi Serpong Damai": "AAT-008 BSD - AT",
	"Toyota Trust Balikpapan MT Haryono": "AAT-009 Balikpapan - AT",
}


def execute():
	"""Give each Branch its Cost Center, then book the sales documents made so far (still on the
	company's default Cost Center) to their branch, including their posted GL entries."""
	# the fixture adds it too, but fixtures sync after patches
	create_custom_field(
		"Branch",
		{
			"fieldname": "cost_center",
			"label": "Cost Center",
			"fieldtype": "Link",
			"options": "Cost Center",
			"insert_after": "branch",
			"module": "Auto Trust",
		},
	)

	for branch, cost_center in BRANCH_COST_CENTERS.items():
		if frappe.db.exists("Branch", branch) and frappe.db.exists("Cost Center", cost_center):
			if not frappe.db.get_value("Branch", branch, "cost_center"):
				frappe.db.set_value("Branch", branch, "cost_center", cost_center, update_modified=False)

	for doctype in ("Sales Order", "Delivery Note", "Sales Invoice"):
		for name in frappe.get_all(doctype, filters={"docstatus": ["<", 2]}, pluck="name"):
			rebook(frappe.get_doc(doctype, name))


def rebook(doc):
	cost_center = branch_cost_center(source_branch(doc))
	if not cost_center:
		return

	doc.db_set("cost_center", cost_center, update_modified=False)
	for table in CHILD_TABLES:
		for row in doc.get(table) or []:
			row.db_set("cost_center", cost_center, update_modified=False)

	# rows posted without a Cost Center (receivable, stock) stay without one
	for ledger in ("GL Entry", "Payment Ledger Entry"):
		frappe.db.sql(
			f"""update `tab{ledger}` set cost_center = %s
			where voucher_type = %s and voucher_no = %s and ifnull(cost_center, '') != ''""",
			(cost_center, doc.doctype, doc.name),
		)
