// Location tab: the check-in point as coordinates and as a marker on the map, kept in step (see branch.py)
frappe.ui.form.on("Branch", {
	refresh(frm) {
		auto_trust.align_label_column(frm);
	},
	latitude: show_point_on_map,
	longitude: show_point_on_map,
	geolocation(frm) {
		const point = point_on_map(frm.doc.geolocation);
		if (!point) return;
		const [longitude, latitude] = point;
		if (latitude !== frm.doc.latitude) frm.set_value("latitude", latitude);
		if (longitude !== frm.doc.longitude) frm.set_value("longitude", longitude);
	},
	fetch_geolocation(frm) {
		if (!navigator.geolocation) {
			frappe.msgprint(__("Geolocation is not supported by your current browser"));
			return;
		}
		frappe.dom.freeze(__("Fetching your geolocation") + "...");
		navigator.geolocation.getCurrentPosition(
			async (position) => {
				await frm.set_value("latitude", position.coords.latitude);
				await frm.set_value("longitude", position.coords.longitude);
				frappe.dom.unfreeze();
			},
			(error) => {
				frappe.dom.unfreeze();
				frappe.msgprint({
					title: __("Geolocation Error"),
					indicator: "red",
					message: __("Unable to retrieve your location") + (error ? `<br><br>${error.message}` : ""),
				});
			}
		);
	},
});

function point_on_map(geolocation) {
	try {
		const features = JSON.parse(geolocation || "{}").features || [];
		const point = features.find((f) => f.geometry?.type === "Point");
		return point?.geometry.coordinates;
	} catch (e) {
		return null;
	}
}

function show_point_on_map(frm) {
	const { latitude, longitude } = frm.doc;
	if (!latitude && !longitude) return;
	const point = point_on_map(frm.doc.geolocation);
	if (point && point[0] === longitude && point[1] === latitude) return;
	frm.set_value(
		"geolocation",
		JSON.stringify({
			type: "FeatureCollection",
			features: [
				{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [longitude, latitude] } },
			],
		})
	);
}
