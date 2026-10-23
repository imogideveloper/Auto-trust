import frappe


def execute():
	"""The HO branch (once a fixture, which every migrate re-imported over what was set on the branch since,
	e.g. its check-in location): created where missing, never overwritten."""
	if frappe.db.exists("Branch", "HO"):
		return
	branch = frappe.new_doc("Branch")
	branch.branch = "HO"
	if frappe.db.exists("Cost Center", "Head Office - AT"):
		branch.cost_center = "Head Office - AT"
	if frappe.db.exists("Warehouse", "AAT-000 HO - AT"):
		branch.warehouse = "AAT-000 HO - AT"
	branch.insert(ignore_permissions=True)
