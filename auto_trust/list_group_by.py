"""Server side of the list view's hierarchical Group By (public/js/list_group_by.js)."""

import calendar
from datetime import date

import frappe
from frappe import _
from frappe.model import default_fields
from frappe.query_builder import CustomFunction, DocType, Order
from frappe.query_builder.functions import Count, Sum
from frappe.query_builder.terms import SubQuery

GROUP_LIMIT = 500


def _check_field(meta, fieldname):
	if not (meta.has_field(fieldname) or fieldname in default_fields):
		frappe.throw(_("Field {0} does not belong to {1}").format(fieldname, meta.name))


DATE_PARTS = ("year", "quarter", "month", "week", "day")


def _split_level(meta, level):
	"""A level: a field, or a Date / Datetime field by part ("posting_date:year" / ":month" / ":day")."""
	fieldname, _sep, part = level.partition(":")
	_check_field(meta, fieldname)
	if part:
		df = meta.get_field(fieldname)
		fieldtype = df.fieldtype if df else ("Datetime" if fieldname in ("creation", "modified") else None)
		if part not in DATE_PARTS or fieldtype not in ("Date", "Datetime"):
			frappe.throw(_("{0} cannot be grouped by {1}").format(fieldname, part))
	return fieldname, part or None


def _is_date(meta, fieldname):
	df = meta.get_field(fieldname)
	return bool(df and df.fieldtype in ("Date", "Datetime")) or fieldname in ("creation", "modified")


def _group_filters(meta, doctype, level, value):
	"""The records of a group: its value, or the range of its year / month / day."""
	fieldname, part = _split_level(meta, level)
	if value in (None, ""):
		return [[doctype, fieldname, "is", "not set"]]
	if not part:
		return [[doctype, fieldname, "=", value]]
	text = str(value)
	if part == "year":
		start, end = f"{text}-01-01", f"{text}-12-31"
	elif part == "quarter":
		year, quarter = int(text[:4]), int(text[-1])
		first = 3 * quarter - 2
		start, end = f"{year}-{first:02d}-01", f"{year}-{first + 2:02d}-{calendar.monthrange(year, first + 2)[1]:02d}"
	elif part == "month":
		year, month = (int(x) for x in text.split("-")[:2])
		start, end = f"{text}-01", f"{text}-{calendar.monthrange(year, month)[1]:02d}"
	elif part == "week":
		year, week = int(text[:4]), int(text.split("W")[-1])
		start, end = (date.fromisocalendar(year, week, day).isoformat() for day in (1, 7))
	else:
		start = end = text[:10]
	datetime = (meta.get_field(fieldname) or frappe._dict(fieldtype="Datetime")).fieldtype == "Datetime"
	return [
		[doctype, fieldname, ">=", f"{start} 00:00:00" if datetime else start],
		[doctype, fieldname, "<=", f"{end} 23:59:59.999999" if datetime else end],
	]


@frappe.whitelist()
def get_groups(
	doctype: str, field: str, filters=None, parents=None, sum_field: str | None = None, sum_fields=None, or_filters=None
) -> list[dict]:
	"""The distinct values of field (with their record count and the sums of sum_fields, each group's
	`totals`, sum_field's also as its `total`) among the records matching the list's filters and the values
	of the enclosing groups (parents: a list of [level, value] pairs, a null value meaning "not set"), and any of
	or_filters (the list's search in all columns, list_search.js). A date
	field by part ("<field>:year" / ":quarter" / ":month" / ":week" / ":day") groups by its year (2026),
	quarter ("2026-Q4"), month ("2026-10"), ISO week ("2026-W42") or day; date groups come newest first."""
	meta = frappe.get_meta(doctype)
	filters = list(frappe.parse_json(filters) or [])
	# (an unset argument comes as "": the request's form encoding of null)
	or_filters = (frappe.parse_json(or_filters) if or_filters else None) or None
	for parent_level, value in frappe.parse_json(parents) or []:
		filters.extend(_group_filters(meta, doctype, parent_level, value))

	fieldname, part = _split_level(meta, field)
	sums = list(dict.fromkeys([*(frappe.parse_json(sum_fields) or []), *([sum_field] if sum_field else [])]))
	for sum_name in sums:
		_check_field(meta, sum_name)

	if part:
		rows = _date_part_groups(doctype, fieldname, part, filters, sums, or_filters)
	else:
		fields = [f"{fieldname} as value", {"COUNT": "*", "as": "count"}]
		fields += [{"SUM": sum_name, "as": f"sum_{i}"} for i, sum_name in enumerate(sums)]
		rows = frappe.get_list(
			doctype,
			filters=filters,
			or_filters=or_filters,
			fields=fields,
			group_by=fieldname,
			order_by=f"{fieldname} {'desc' if _is_date(meta, fieldname) else 'asc'}",
			limit=GROUP_LIMIT,
		)

	# "" and NULL are both "not set" (one group, matching the "is not set" filter used to open it)
	groups = {}
	for row in rows:
		value = None if row.value in (None, "") else row.value
		group = groups.setdefault(value, frappe._dict(value=value, count=0, total=0, totals={name: 0 for name in sums}))
		group.count += row.count
		for i, sum_name in enumerate(sums):
			group.totals[sum_name] += row.get(f"sum_{i}") or 0
		group.total = group.totals.get(sum_field, 0) if sum_field else 0
	# not set last
	return sorted(groups.values(), key=lambda group: group.value is None)


def _date_part_groups(doctype, fieldname, part, filters, sums=(), or_filters=None):
	"""Groups by a date's year / quarter / month / ISO week / day, among the records the user may read that
	match the filters."""
	table = DocType(doctype)
	column = table[fieldname]
	date_format = CustomFunction("DATE_FORMAT", ["d", "f"])
	if part == "year":
		expression = CustomFunction("YEAR", ["d"])(column)
	elif part == "quarter":
		expression = CustomFunction("CONCAT", ["y", "q", "n"])(CustomFunction("YEAR", ["d"])(column), "-Q", CustomFunction("QUARTER", ["d"])(column))
	elif part == "month":
		expression = date_format(column, "%Y-%m")
	elif part == "week":
		expression = date_format(column, "%x-W%v")
	else:
		expression = CustomFunction("DATE", ["d"])(column)
	records = frappe.qb.get_query(doctype, filters=filters, or_filters=or_filters, fields=["name"], ignore_permissions=False)
	query = (
		frappe.qb.from_(table)
		.select(expression.as_("value"), Count("*").as_("count"))
		.where(table.name.isin(SubQuery(records)))
		.groupby(expression)
		.orderby(expression, order=Order.desc)
		.limit(GROUP_LIMIT)
	)
	for i, sum_name in enumerate(sums):
		query = query.select(Sum(table[sum_name]).as_(f"sum_{i}"))
	rows = query.run(as_dict=True)
	for row in rows:
		if row.value is not None and part != "year":
			row.value = str(row.value)[:10]
	return rows
