// Every form (user, 2026-11-09: "connection bikin tab aja ... global yah"): a doctype's Connections (its dashboard:
// linked documents, reports, and what an app adds there) in a tab of their own, "Connections" at the end, instead
// of above the form's first fields. Only where the doctype has connections and no tab shows the dashboard yet
// (Sales Invoice's own Connections tab, the custom ones of auto_trust): a Tab Break added to the form's layout in the
// browser, no field stored, so every doctype, a new one too, gets it. Frappe hides the tab while there is nothing in
// it (a new document).
(() => {
	const Layout = frappe.ui.form.Layout;
	if (!Layout || Layout.prototype._auto_trust_connections_tab) return;
	Layout.prototype._auto_trust_connections_tab = true;

	const FIELDNAME = "__at_connections_tab";
	const get_doctype_fields = Layout.prototype.get_doctype_fields;

	Layout.prototype.get_doctype_fields = function () {
		const fields = get_doctype_fields.call(this);
		if (!this.frm || this.doctype_layout) return fields;
		const dashboard = frappe.get_meta(this.doctype)?.__dashboard;
		const has_connections = (dashboard?.transactions || []).length || (dashboard?.reports || []).length;
		if (!has_connections) return fields;
		if (fields.some((df) => df?.fieldtype === "Tab Break" && cint(df.show_dashboard))) return fields;
		return [
			...fields,
			{ fieldname: FIELDNAME, fieldtype: "Tab Break", label: __("Connections"), show_dashboard: 1, parent: this.doctype },
		];
	};
})();
