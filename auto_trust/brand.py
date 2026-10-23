def get_dashboard_data(data):
	"""Brand has no dashboard of its own: list its vehicle models, types and items under Connections."""
	data = data or {}
	data["fieldname"] = "brand"
	data.setdefault("transactions", []).append({"label": "Vehicles", "items": ["Vehicle Model", "Vehicle Type", "Item"]})
	return data
