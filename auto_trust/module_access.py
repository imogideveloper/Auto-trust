"""Module Access on the User form (user 2026-12-01: "samain dengan otoexpert"; ported from otoexpert's
otobitz_integration menu_block / user_branch_access).

Frappe access is the union of a user's Roles, so one menu (DocType) can't be taken from one user without unticking a
whole Role, nor opened for one user without a Role. The User form's "Module Access" card (public/js/user_module_access.js)
switches each menu on or off for that user only, saved with the User like the Roles:

    open = (menus from the user's Roles - custom_blocked_menus) + custom_granted_menus

- custom_blocked_menus (JSON list, permlevel 1): enforced here through Frappe's wildcard hooks - has_permission["*"]
  (a document can't be opened), permission_query_conditions["*"] (lists, link search and reports show nothing) and
  extend_bootinfo (the menu leaves the sidebar, search bar and "New");
- custom_granted_menus (JSON list, permlevel 1): synced on Save to read permission (Custom DocPerm) of the user's own
  Role "Akses Individual - <user>", held by that user only.

Administrator is never blocked, and the DocTypes in PROTECTED can't be blocked (own profile, check-in, overtime).
"""

import json

import frappe
from frappe import _

FIELD = "custom_blocked_menus"
GRANT_FIELD = "custom_granted_menus"
CACHE_KEY = "auto_trust_blocked_menus"
DEDICATED_ROLE_PREFIX = "Akses Individual - "

# Needed for the desk / mobile app to work at all for an employee or supervisor (user_module_access.js keeps the same).
PROTECTED = frozenset({"User", "Employee", "Employee Checkin", "Overtime"})

# frappe.utils.user.UserPermissions lists that feed the desk UI (sidebar, search, new).
_BOOT_LISTS = (
	"can_create",
	"can_select",
	"can_read",
	"can_write",
	"can_submit",
	"can_cancel",
	"can_delete",
	"can_search",
	"can_get_report",
	"can_import",
	"can_export",
	"can_print",
	"can_email",
	"all_read",
)


def parse(value) -> list[str]:
	"""JSON list stored on the User -> clean, sorted list of DocType names."""
	if not value:
		return []
	try:
		items = json.loads(value) if isinstance(value, str) else value
	except ValueError:
		return []
	if not isinstance(items, list):
		return []
	return sorted({str(d).strip() for d in items if d and str(d).strip()})


# ---- Blocked menus ------------------------------------------------------------------------------------------------


def get_blocked_menus(user: str | None = None) -> frozenset[str]:
	user = user or frappe.session.user
	if not user or user in ("Administrator", "Guest"):
		return frozenset()

	local_cache = getattr(frappe.local, "auto_trust_blocked_menus", None)
	if local_cache is None:
		local_cache = frappe.local.auto_trust_blocked_menus = {}
	if user in local_cache:
		return local_cache[user]

	def load():
		# (the Custom Field not there yet, e.g. fixtures not synced: no blocks, not an "Unknown column" on every check)
		if not frappe.get_meta("User").has_field(FIELD):
			return []
		return parse(frappe.db.get_value("User", user, FIELD))

	blocked = frozenset(frappe.cache.hget(CACHE_KEY, user, load) or [])
	local_cache[user] = blocked
	return blocked


def is_blocked(doctype: str, user: str | None = None) -> bool:
	return bool(doctype) and doctype not in PROTECTED and doctype in get_blocked_menus(user)


def has_permission(doc, ptype=None, user=None, debug=False):
	"""has_permission["*"]: True when there's no objection (Frappe takes any falsy return, None too, as a denial)."""
	try:
		if is_blocked(doc.doctype, user):
			return False
	except Exception:
		# never let a fault here lock every user out of every document
		frappe.log_error(title="auto_trust module_access.has_permission")
	return True


def permission_query_conditions(user=None, doctype=None):
	"""permission_query_conditions["*"]: nothing listed for a blocked DocType."""
	try:
		if doctype and is_blocked(doctype, user):
			return "1=0"
	except Exception:
		frappe.log_error(title="auto_trust module_access.permission_query_conditions")
	return ""


def extend_bootinfo(bootinfo):
	"""Blocked DocTypes out of the desk (permission lists and sidebars), from the user's next page load."""
	try:
		blocked = get_blocked_menus() - PROTECTED
		if not blocked:
			return
		user_info = bootinfo.get("user")
		if user_info:
			for key in _BOOT_LISTS:
				values = user_info.get(key)
				if isinstance(values, list):
					user_info[key] = [d for d in values if d not in blocked]
		sidebars = bootinfo.get("workspace_sidebar_item")
		if isinstance(sidebars, dict):
			for sidebar in sidebars.values():
				items = sidebar.get("items") if isinstance(sidebar, dict) else None
				if isinstance(items, list):
					sidebar["items"] = [
						i for i in items if not (i.get("link_type") == "DocType" and i.get("link_to") in blocked)
					]
	except Exception:
		# a fault here must never stop the desk from loading
		frappe.log_error(title="auto_trust module_access.extend_bootinfo")


# ---- User: validate / on_update ----------------------------------------------------------------------------------


def _only_system_manager(changed, message):
	if changed and frappe.session.user != "Administrator" and "System Manager" not in frappe.get_roles():
		frappe.throw(message, frappe.PermissionError)


def user_validate(doc, method=None):
	"""Both lists kept clean, changed by a System Manager only; a menu is either opened or turned off, not both."""
	if not doc.meta.has_field(FIELD):
		return
	new = parse(doc.get(FIELD))
	old = parse(doc.get_db_value(FIELD)) if not doc.is_new() else []
	_only_system_manager(new != old, _("Only a System Manager can change blocked menus."))

	protected = [d for d in new if d in PROTECTED]
	if protected:
		frappe.msgprint(_("These menus can't be blocked and were kept open: {0}").format(", ".join(protected)))
	cleaned = [d for d in new if d not in PROTECTED and frappe.db.exists("DocType", d)]

	granted = _validate_granted(doc)
	if granted:
		cleaned = [d for d in cleaned if d not in granted]
	doc.set(FIELD, json.dumps(cleaned) if cleaned else None)


def _validate_granted(doc) -> list[str] | None:
	"""custom_granted_menus empty = not managed from the card yet: nothing synced."""
	if not doc.meta.has_field(GRANT_FIELD) or doc.get(GRANT_FIELD) in (None, ""):
		return None
	new = parse(doc.get(GRANT_FIELD))
	old = parse(doc.get_db_value(GRANT_FIELD)) if not doc.is_new() else []
	_only_system_manager(new != old, _("Only a System Manager can change menu access."))

	granted = [d for d in new if frappe.db.exists("DocType", d)]
	doc.set(GRANT_FIELD, json.dumps(granted))  # ("[]" still means managed)
	if granted:
		role_name = dedicated_role_for(doc.name)
		if not frappe.db.exists("Role", role_name):
			frappe.get_doc({"doctype": "Role", "role_name": role_name, "desk_access": 1, "is_custom": 1}).insert(
				ignore_permissions=True
			)
		if not any(r.role == role_name for r in doc.get("roles") or []):
			doc.append("roles", {"role": role_name})
	return granted


def user_changed(doc, method=None):
	clear_user_cache(doc)
	sync_granted_menus(doc)


def clear_user_cache(doc, method=None):
	frappe.cache.hdel(CACHE_KEY, doc.name)
	getattr(frappe.local, "auto_trust_blocked_menus", {}).pop(doc.name, None)


def sync_granted_menus(doc, method=None):
	"""After Save: the user's own Role reads exactly the saved list."""
	if not doc.meta.has_field(GRANT_FIELD) or doc.get(GRANT_FIELD) in (None, ""):
		return
	role_name = dedicated_role_for(doc.name)
	if not frappe.db.exists("Role", role_name):
		return
	wanted = set(parse(doc.get(GRANT_FIELD)))
	current = set(
		frappe.get_all("Custom DocPerm", filters={"role": role_name, "permlevel": 0, "read": 1}, pluck="parent")
	)
	for doctype in sorted(wanted - current):
		set_doctype_read(role_name, doctype, True)
	for doctype in sorted(current - wanted):
		set_doctype_read(role_name, doctype, False)


def dedicated_role_for(user: str) -> str:
	return f"{DEDICATED_ROLE_PREFIX}{user}"


def set_doctype_read(role_name: str, doctype: str, enabled: bool) -> None:
	"""role_name's read on doctype, as the Permission Manager does it (Custom DocPerm); an existing row looked up
	directly, since add_permission's "already there" ignores a row left at read=0."""
	from frappe.core.page.permission_manager.permission_manager import remove as remove_doc_permission
	from frappe.permissions import add_permission

	existing = frappe.db.get_value(
		"Custom DocPerm", {"parent": doctype, "role": role_name, "permlevel": 0, "if_owner": 0}
	)
	if enabled:
		if existing:
			frappe.db.set_value("Custom DocPerm", existing, "read", 1)
		else:
			add_permission(doctype, role_name, 0, "read")
	elif existing:
		try:
			remove_doc_permission(doctype, role_name, 0)
		except frappe.ValidationError:
			# ("There must be at least one permission rule": the doctype's only rule left is this one, kept)
			pass
	frappe.clear_cache(doctype=doctype)


# ---- For the card ---------------------------------------------------------------------------------------------------


@frappe.whitelist()
def get_workspace_access_map() -> dict[str, dict]:
	"""{module (Workspace): {roles: the Workspace's Roles, links: [{label, doctype, roles that read it}]}}: what the
	card shows per menu. A DocType with any Custom DocPerm row uses those only (as Frappe does); only permlevel 0
	decides whether it opens; links to DocTypes not installed are left out."""
	frappe.only_for("System Manager")

	custom_rows = frappe.get_all("Custom DocPerm", fields=["parent", "role", "read", "permlevel"])
	base_rows = frappe.get_all("DocPerm", fields=["parent", "role", "read", "permlevel"])
	custom_doctypes = {row.parent for row in custom_rows}
	roles_by_doctype: dict[str, set[str]] = {}
	for row in base_rows:
		if row.read and not row.permlevel and row.parent not in custom_doctypes:
			roles_by_doctype.setdefault(row.parent, set()).add(row.role)
	for row in custom_rows:
		if row.read and not row.permlevel:
			roles_by_doctype.setdefault(row.parent, set()).add(row.role)

	existing_doctypes = set(frappe.get_all("DocType", pluck="name"))
	workspaces = frappe.get_all(
		"Workspace", filters={"public": 1, "is_hidden": 0}, fields=["name", "title"], order_by="title"
	)
	result = {}
	for ws in workspaces:
		ws_roles = frappe.get_all("Has Role", filters={"parent": ws.name, "parenttype": "Workspace"}, pluck="role")
		link_rows = frappe.get_all(
			"Workspace Link",
			filters={"parent": ws.name, "parenttype": "Workspace", "type": "Link", "link_type": "DocType"},
			fields=["label", "link_to"],
			order_by="idx",
		)
		links, seen = [], set()
		for row in link_rows:
			doctype = row.link_to
			if not doctype or doctype in seen or doctype not in existing_doctypes:
				continue
			seen.add(doctype)
			links.append(
				{"label": row.label or doctype, "doctype": doctype, "roles": sorted(roles_by_doctype.get(doctype, []))}
			)
		result[ws.title or ws.name] = {"roles": ws_roles, "links": links}
	return result


@frappe.whitelist()
def get_role_profiles() -> list[dict]:
	"""Role Profiles with their Roles, for the quick-pick chips."""
	frappe.only_for("System Manager")
	return [
		{
			"name": name,
			"roles": frappe.get_all(
				"Has Role", filters={"parent": name, "parenttype": "Role Profile"}, pluck="role", order_by="idx"
			),
		}
		for name in frappe.get_all("Role Profile", pluck="name", order_by="name")
	]
