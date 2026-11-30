"""Branch access (user 2026-11-11): a user given branches sees, makes, changes and deletes only the transactions of
those branches; who may see every branch is set per user by hand, never by role ("Access All Branches" on the
User); Administrator always sees all.

- Every transaction has a Branch field: the ones that had one already (Sales Order, Quotation, Purchase Order /
  Invoice, Request for Quotation: Operating Unit; Payment Entry, Customer Receipt: Branch) and those given one here
  (NEW_FIELDS), filled in by itself when empty (resolve: the documents it comes from, its cost centers, its
  warehouses, else the user's own branch) and filled in backwards on the existing ones (patch).
- The restriction is Frappe's own User Permission on Branch (all doctypes: read, create, write, delete, amend),
  set from one place on the User (Branch Access: Access All Branches, else Branches, several): their Employee's
  branch there by itself and moving with it, more added by hand; the User Permissions follow on save (sync_user). Masters linking a Branch (an Item's owner branch, an
  Employee's...) are not restricted by it (MASTER_LINKS): only the transactions are.
- Nothing is restricted until it is switched on (activate): until then the fields are filled in, nothing else."""

import frappe
from frappe import _

# transaction doctypes given a Branch field here: (doctype, field to put it after)
NEW_FIELDS = [
	("Sales Invoice", "company"),
	("Delivery Note", "company"),
	("Purchase Receipt", "company"),
	("Material Request", "company"),
	("Stock Entry", "company"),
	("Stock Reconciliation", "company"),
	("Journal Entry", "company"),
	("Expense Request", "company"),
	("Administrative Payment Voucher", "company"),
]

# every transaction's branch field
BRANCH_FIELD = {
	"Sales Order": "operating_unit",
	"Quotation": "operating_unit",
	"Purchase Order": "operating_unit",
	"Purchase Invoice": "operating_unit",
	"Request for Quotation": "operating_unit",
	"Payment Entry": "branch",
	"Customer Receipt": "branch",
	**{doctype: "branch" for doctype, _after in NEW_FIELDS},
}

# masters (and tools) linking a Branch: not restricted by a user's branches
MASTER_LINKS = [
	("Item", "showroom"),
	("Employee", "branch"),
	("Employee Internal Work History", "branch"),
	("Letter Template", "branch"),
	("Customer Receipt Settings", "default_branch"),
	("Customer Receipt Branch", "branch"),
	("Item Commission Detail", "branch"),
]

ACTIVE_KEY = "at_branch_access_active"


def is_active():
	return frappe.db.get_default(ACTIVE_KEY) == "1"


# ---- a document's branch -------------------------------------------------------------------------------------------
def branch_of_cost_center(cost_center):
	try:
		from imogi_finance.customer_receipt import branch_of_cost_center as of
	except ImportError:
		of = None
	if of:
		return of(cost_center)
	return frappe.db.get_value("Branch", {"cost_center": cost_center}, "name") if cost_center else None


def branch_of_warehouse(warehouse):
	"""The branch whose warehouse is this one or one of its groups above it."""
	if not warehouse:
		return None
	bounds = frappe.db.get_value("Warehouse", warehouse, ["lft", "rgt"], as_dict=True)
	if not bounds:
		return None
	by_warehouse = {w: b for b, w in frappe.get_all("Branch", {"warehouse": ["is", "set"]}, ["name", "warehouse"], as_list=True)}
	for name in frappe.get_all(
		"Warehouse", {"lft": ["<=", bounds.lft], "rgt": [">=", bounds.rgt]}, pluck="name", order_by="lft desc"
	):
		if name in by_warehouse:
			return by_warehouse[name]
	return None


def user_branch(user=None):
	user = user or frappe.session.user
	if user in ("Administrator", "Guest"):
		return None
	return frappe.db.get_value("Employee", {"user_id": user, "status": "Active"}, "branch")


def resolve(doc):
	"""Where a document belongs: the documents it comes from, else its cost centers, else its warehouses, else the
	user's own branch."""
	rows = list(doc.get("items") or []) + list(doc.get("accounts") or [])
	sources = [
		("sales_order", "Sales Order"),
		("against_sales_order", "Sales Order"),
		("purchase_order", "Purchase Order"),
		("material_request", "Material Request"),
	]
	for field, doctype in sources:
		name = next((row.get(field) for row in rows if row.get(field)), None)
		if name:
			branch = frappe.db.get_value(doctype, name, BRANCH_FIELD[doctype])
			if branch:
				return branch
	# (a payment: the invoices / orders it pays; a journal: the documents its lines are against)
	refs = [(row.get("reference_doctype"), row.get("reference_name")) for row in doc.get("references") or []]
	refs += [(row.get("reference_type"), row.get("reference_name")) for row in doc.get("accounts") or []]
	for doctype, name in refs:
		if doctype in BRANCH_FIELD and name and frappe.get_meta(doctype).has_field(BRANCH_FIELD[doctype]):
			branch = frappe.db.get_value(doctype, name, BRANCH_FIELD[doctype])
			if branch:
				return branch
	for cost_center in [doc.get("cost_center")] + [row.get("cost_center") for row in rows]:
		branch = branch_of_cost_center(cost_center)
		if branch:
			return branch
	warehouses = [doc.get(f) for f in ("set_warehouse", "set_from_warehouse", "set_target_warehouse", "from_warehouse", "to_warehouse")]
	warehouses += [row.get(f) for row in rows for f in ("warehouse", "s_warehouse", "t_warehouse")]
	for warehouse in warehouses:
		branch = branch_of_warehouse(warehouse)
		if branch:
			return branch
	if doc.get("party_type") == "Employee" and doc.get("party"):
		branch = frappe.db.get_value("Employee", doc.party, "branch")
		if branch:
			return branch
	if doc.doctype in ("Expense Request", "Administrative Payment Voucher") and doc.get("requested_by"):
		branch = user_branch(doc.requested_by)
		if branch:
			return branch
	# (none of these: the branch the user is working in, else their own)
	return (active_branch() if doc.is_new() else None) or user_branch(doc.owner if not doc.is_new() else None)


def set_branch(doc, method=None):
	"""(before_validate) An empty Branch filled in; then an empty Cost Center from it (the header's, and a journal's
	lines'), so the ledger entries carry their branch's cost center (the financial reports by branch,
	branch_reports.py, filter on it)."""
	field = BRANCH_FIELD.get(doc.doctype)
	if not field or not doc.meta.has_field(field):
		return
	if not doc.get(field):
		doc.set(field, resolve(doc))
	cost_center = frappe.db.get_value("Branch", doc.get(field), "cost_center") if doc.get(field) else None
	if not cost_center:
		return
	if doc.meta.has_field("cost_center") and not doc.get("cost_center"):
		doc.cost_center = cost_center
	if doc.doctype == "Journal Entry":
		for row in doc.get("accounts") or []:
			if not row.get("cost_center"):
				row.cost_center = cost_center


# ---- the branch a user is working in (Sidebar > Cabang) -----------------------------------------------------------
# user 2026-11-11: HO / Administrator (and a user of several branches) pick the branch they work in; their new
# transactions are of it and their lists show it (a filter they can clear); "Semua Cabang": no branch picked. A user
# of one branch works in it. Kept per user (a user default).
ACTIVE_BRANCH_KEY = "at_active_branch"


def allowed_branches(user=None):
	"""The enabled branches a user may work in: every one for Administrator / Access All Branches / no branch
	restriction, else their Branches; and whether they may see them all."""
	user = user or frappe.session.user
	enabled = frappe.get_all("Branch", {"disabled": 0}, ["name", "branch_code"], order_by="branch_code, name")
	if user == "Administrator" or frappe.db.get_value("User", user, "at_all_branches") or not is_active():
		return enabled, True
	mine = set(frappe.get_all("User Permission", {"user": user, "allow": "Branch"}, pluck="for_value"))
	if not mine:
		return enabled, True
	# (theirs even when disabled: a user still placed in a closed branch stays restricted to it)
	return frappe.get_all("Branch", {"name": ["in", list(mine)]}, ["name", "branch_code"], order_by="branch_code, name"), False


def active_branch(user=None):
	"""The branch a user works in: the one they picked (if still theirs), else their only one; none: all."""
	user = user or frappe.session.user
	if user == "Guest":
		return None
	branches, _all = allowed_branches(user)
	names = [b.name for b in branches]
	picked = frappe.defaults.get_user_default(ACTIVE_BRANCH_KEY, user)
	if picked in names:
		return picked
	return names[0] if len(names) == 1 else None


def branch_context(bootinfo):
	"""(extend_bootinfo) frappe.boot.at_branch: the branch the user works in, the ones they may pick, and every
	transaction's branch field (branch_switcher.js)."""
	if frappe.session.user == "Guest":
		return
	branches, see_all = allowed_branches()
	bootinfo["at_branch"] = {
		"active": active_branch(),
		"branches": [{"name": b.name, "code": b.branch_code} for b in branches],
		"see_all": see_all,
		"fields": BRANCH_FIELD,
	}


@frappe.whitelist()
def set_active_branch(branch: str | None = None):
	"""The branch the user works in from now on (one of theirs; none: all of theirs)."""
	branches, _all = allowed_branches()
	if branch and branch not in [b.name for b in branches]:
		frappe.throw(_("You can't work in {0}.").format(branch))
	frappe.defaults.set_user_default(ACTIVE_BRANCH_KEY, branch or "")
	return active_branch()


# ---- numbering by branch code -------------------------------------------------------------------------------------
# A transaction's number starts with its branch's code (user 2026-11-11): CODE-KIND-YEAR-#####, counted per branch and
# kind, e.g. 101-SINV-2026-00001; a branch without a code: the doctype's own naming. Amendments keep ERPNext's
# (the amended number with its suffix).
NUMBER_KIND = {
	"Quotation": "QTN",
	"Sales Order": "SO",
	"Delivery Note": "DN",
	"Sales Invoice": "SINV",
	"Request for Quotation": "RFQ",
	"Purchase Order": "PO",
	"Purchase Receipt": "PR",
	"Purchase Invoice": "PINV",
	"Payment Entry": "PAY",
	"Journal Entry": "JV",
	"Stock Entry": "STE",
	"Material Request": "MR",
	"Stock Reconciliation": "RECO",
	"Expense Request": "ER",
	"Administrative Payment Voucher": "APV",
	"Customer Receipt": "KWT",
}


def autoname(doc, method=None):
	"""(autoname, every doctype) A transaction named by its branch's code (NUMBER_KIND); its Branch filled in first."""
	kind = NUMBER_KIND.get(doc.doctype)
	if not kind or doc.get("amended_from") or doc.name and not doc.is_new():
		return
	set_branch(doc)
	branch = doc.get(BRANCH_FIELD.get(doc.doctype))
	code = frappe.db.get_value("Branch", branch, "branch_code") if branch else None
	if code:
		from frappe.model.naming import make_autoname

		doc.name = make_autoname(f"{code}-{kind}-.YYYY.-.#####", doc.doctype, doc)


# ---- users' branches -------------------------------------------------------------------------------------------------
# One place per user (user 2026-11-11: "jangan menambah akses di user permission ... bisa lebih dari 1 value"): User
# > Branch Access: Access All Branches, else Branches (several). Their Employee's branch is in Branches by itself
# (and moves with it: at_employee_branch, the one put there); the user's Branch User Permissions follow Branches on
# save (sync_user), never edited by hand.
def user_validate(doc, method=None):
	"""(User validate) Their Employee's branch in Branches (the one put there before replaced as it changed)."""
	if not is_active() or doc.name in ("Administrator", "Guest") or doc.get("at_all_branches"):
		return
	branch = user_branch(doc.name)
	before = doc.get("at_employee_branch")
	listed = [row.branch for row in doc.get("at_branches") or []]
	if before and before != branch and before in listed:
		doc.set("at_branches", [row for row in doc.at_branches if row.branch != before])
		listed.remove(before)
	if branch and branch not in listed:
		doc.append("at_branches", {"branch": branch})
	doc.at_employee_branch = branch


def sync_user(user):
	"""A user's Branch User Permissions as their Branches say: none for Administrator or Access All Branches; one per
	branch listed (their Employee's the default); those no longer listed removed."""
	if not user or user in ("Administrator", "Guest") or not frappe.db.exists("User", user):
		return
	all_branches = frappe.db.get_value("User", user, "at_all_branches")
	wanted = [] if all_branches else frappe.get_all(
		"User Branch Access", {"parent": user, "parenttype": "User"}, pluck="branch", order_by="idx"
	)
	default = frappe.db.get_value("User", user, "at_employee_branch")
	existing = {p.for_value: p for p in frappe.get_all("User Permission", {"user": user, "allow": "Branch"}, ["name", "for_value", "is_default"])}
	for value, perm in existing.items():
		if value not in wanted:
			frappe.delete_doc("User Permission", perm.name, ignore_permissions=True)
	for branch in dict.fromkeys(wanted):
		is_default = int(branch == default or (len(wanted) == 1))
		if branch in existing:
			if existing[branch].is_default != is_default:
				frappe.db.set_value("User Permission", existing[branch].name, "is_default", is_default)
			continue
		frappe.get_doc(
			{"doctype": "User Permission", "user": user, "allow": "Branch", "for_value": branch, "apply_to_all_doctypes": 1, "is_default": is_default}
		).insert(ignore_permissions=True)


def user_changed(doc, method=None):
	"""(User on_update) their User Permissions follow Access All Branches / Branches."""
	if is_active():
		sync_user(doc.name)


def employee_changed(doc, method=None):
	"""(Employee on_update) its user's Branches follow its branch / user (their User saved: user_validate, sync_user)."""
	if not is_active():
		return
	before = doc.get_doc_before_save()
	for user in {doc.user_id, before.user_id if before else None}:
		if user and user not in ("Administrator", "Guest") and frappe.db.exists("User", user):
			frappe.get_doc("User", user).save(ignore_permissions=True)


@frappe.whitelist()
def activate(all_branches: str | list | None = None):
	"""Switch the restriction on (System Manager): the given users get Access All Branches; every enabled desk user's
	Branches filled from their Employee and their User Permissions set (user_validate, sync_user)."""
	frappe.only_for("System Manager")
	for user in frappe.parse_json(all_branches) or []:
		frappe.db.set_value("User", user, "at_all_branches", 1)
	frappe.db.set_default(ACTIVE_KEY, "1")
	for user in frappe.get_all("User", {"enabled": 1, "user_type": "System User", "name": ["not in", ["Administrator", "Guest"]]}, pluck="name"):
		frappe.get_doc("User", user).save(ignore_permissions=True)
	return frappe.get_all("User Permission", {"allow": "Branch"}, ["user", "for_value"], order_by="user")
