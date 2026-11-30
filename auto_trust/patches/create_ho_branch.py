import frappe


def execute():
	"""The Head Office branch (once a fixture, which every migrate re-imported over what was set on the branch since,
	e.g. its check-in location): created where missing, never overwritten."""
	if frappe.db.exists("Branch", "Head Office"):
		return
	branch = frappe.new_doc("Branch")
	branch.branch = "Head Office"
	if frappe.db.exists("Cost Center", "000 - Head Office - AT"):
		branch.cost_center = "000 - Head Office - AT"
	if frappe.db.exists("Warehouse", "000 - Head Office - AT"):
		branch.warehouse = "000 - Head Office - AT"
	branch.insert(ignore_permissions=True)
