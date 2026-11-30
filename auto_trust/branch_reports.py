"""Financial reports by branch (user 2026-11-11): the ledger-based reports (General Ledger, Trial Balance, Profit
and Loss, Balance Sheet, Cash Flow, Accounts Receivable / Payable and their summaries...) read the GL / Payment
Ledger, not the transactions, so a user's branches (and the branch they work in) do not reach them by User
Permission: they are given the branches' cost centers as their Cost Center filter instead (hooks.py
override_whitelisted_methods: run, export).

- a user restricted to branches: always their branches' cost centers (the branch they work in, if picked); a Cost
  Center they chose kept only within them;
- a user who sees every branch (HO, Administrator): the branch they work in, unless they chose cost centers
  themselves; "Semua Cabang": unfiltered."""

import frappe

from auto_trust.branch_access import active_branch, allowed_branches

REPORTS = {
	"General Ledger",
	"Trial Balance",
	"Profit and Loss Statement",
	"Balance Sheet",
	"Cash Flow",
	"Accounts Receivable",
	"Accounts Payable",
	"Accounts Receivable Summary",
	"Accounts Payable Summary",
	"Profit and Loss per Cost Center",
}


def branch_cost_centers(branches):
	"""The cost centers of branches: each one's group (Customer Receipt Settings' mapping), else its own."""
	groups = {}
	if frappe.db.exists("DocType", "Customer Receipt Branch"):
		for row in frappe.get_all("Customer Receipt Branch", {"branch": ["in", list(branches)]}, ["branch", "cost_center"]):
			groups.setdefault(row.branch, row.cost_center)
	out = []
	for branch in branches:
		cc = groups.get(branch) or frappe.db.get_value("Branch", branch, "cost_center")
		if cc:
			out.append(cc)
	return out


def within(cost_center, allowed):
	"""Whether a cost center is one of the allowed or under one of them."""
	bounds = frappe.db.get_value("Cost Center", cost_center, ["lft", "rgt"], as_dict=True)
	if not bounds:
		return False
	for name in allowed:
		top = frappe.db.get_value("Cost Center", name, ["lft", "rgt"], as_dict=True)
		if top and top.lft <= bounds.lft and bounds.rgt <= top.rgt:
			return True
	return False


def scope(report_name, filters):
	"""A report's filters with the user's branches' cost centers (see the module's note)."""
	if report_name not in REPORTS or frappe.session.user == "Administrator" and not active_branch():
		return filters
	parsed = frappe.parse_json(filters) if isinstance(filters, str) else (filters or {})
	parsed = frappe._dict(parsed or {})
	branches, see_all = allowed_branches()
	active = active_branch()
	target = [active] if active else (None if see_all else [b.name for b in branches])
	if not target:
		return filters
	allowed = branch_cost_centers(target)
	if not allowed:
		return filters
	given = parsed.get("cost_center") or []
	if isinstance(given, str):
		given = frappe.parse_json(given) if given.startswith("[") else [given]
	if given and see_all:
		return filters
	kept = [cc for cc in given if within(cc, allowed)]
	parsed.cost_center = kept or allowed
	return frappe.as_json(parsed) if isinstance(filters, str) else parsed


@frappe.whitelist()
def run(**kwargs):
	from frappe.desk.query_report import run as frappe_run

	kwargs.pop("cmd", None)
	kwargs["filters"] = scope(kwargs.get("report_name"), kwargs.get("filters"))
	kwargs["js_filters"] = multi_cost_center(kwargs["filters"], kwargs.get("js_filters"))
	return frappe_run(**kwargs)


def multi_cost_center(filters, js_filters):
	"""A report whose Cost Center filter is a single Link (P&L per Cost Center), given the branches' cost centers
	(a list): told it's a list, else Frappe's filter check (validate_filters_permissions) reads the list as one
	document. Those cost centers are the user's own (scope), so nothing is let through."""
	if not js_filters:
		return js_filters
	parsed = frappe.parse_json(filters) if isinstance(filters, str) else (filters or {})
	if not isinstance((parsed or {}).get("cost_center"), list):
		return js_filters
	fields = frappe.parse_json(js_filters) if isinstance(js_filters, str) else js_filters
	for field in fields:
		if field.get("fieldname") == "cost_center" and field.get("fieldtype") == "Link":
			field["fieldtype"] = "MultiSelectList"
	return frappe.as_json(fields) if isinstance(js_filters, str) else fields


@frappe.whitelist()
def export_query():
	from frappe.desk.query_report import export_query as frappe_export

	form = frappe.local.form_dict
	form["filters"] = scope(form.get("report_name"), form.get("filters"))
	return frappe_export()
