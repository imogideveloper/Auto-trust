// Payment Difference Type list: the type (its ID) whole, its account, how its amount is proposed and its limit;
// enabled / disabled as the indicator
frappe.listview_settings["Payment Difference Type"] = {
	add_fields: ["enabled"],
	// (the ID is the type: its title column, the same name again, left out; list_view_columns.js)
	drop_columns: ["type_name"],
	get_indicator(doc) {
		return doc.enabled ? [__("Enabled"), "green", "enabled,=,1"] : [__("Disabled"), "gray", "enabled,=,0"];
	},
};
