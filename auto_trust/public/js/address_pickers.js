// Address pickers (every form or quick entry dialog with Country + State / Province + City / Town, e.g.
// Address, Lead and the Customer quick entry): State lists the country's provinces and City the chosen
// province's cities (Province / City masters, see get_regions in address.py), shown on focus and narrowed
// while typing. The fields stay free text, so other countries and older addresses keep working.
(() => {
	const regions = {}; // country -> promise of { provinces, cities: { province: [city] } }

	function get_regions(country) {
		if (!country) return Promise.resolve(null);
		if (!regions[country]) {
			regions[country] = frappe.xcall("auto_trust.address.get_regions", { country }).catch(() => {
				delete regions[country];
				return null;
			});
		}
		return regions[country];
	}

	// fields: { country, state, city } controls; get / set read and write their values
	function setup(fields, get, set) {
		const { country, state, city } = fields;
		if (!country || !state || !city) return;
		if (state.df.fieldtype !== "Data" || city.df.fieldtype !== "Data") return;

		attach(state, async () => (await get_regions(get("country")))?.provinces || []);
		attach(city, async () => {
			const data = await get_regions(get("country"));
			if (!data) return [];
			return data.cities[get("state")] || Object.values(data.cities).flat().sort();
		});

		// a city picked first (Address shows City above State) fills in its province
		if (city.$input && !city._at_fill_state) {
			city._at_fill_state = true;
			city.$input.on("awesomplete-selectcomplete change", () =>
				setTimeout(async () => {
					const data = await get_regions(get("country"));
					const province = Object.keys(data?.cities || {}).find((p) => data.cities[p].includes(get("city")));
					if (province && province !== get("state")) set("state", province);
				}, 100)
			);
		}

		// a city of another province no longer fits once the province changes
		if (state.$input && !state._at_clear_city) {
			state._at_clear_city = true;
			state.$input.on("awesomplete-selectcomplete change", () =>
				setTimeout(async () => {
					const data = await get_regions(get("country"));
					const cities = data?.cities[get("state")];
					if (cities && get("city") && !cities.includes(get("city"))) set("city", "");
				}, 100)
			);
		}
	}

	function attach(control, get_list) {
		const input = control?.$input?.get(0);
		if (!input || input._at_picker) return;
		input._at_picker = true;

		const picker = new Awesomplete(input, { minChars: 0, maxItems: 1000, autoFirst: true, sort: false, list: [] });
		picker.container.classList.add("at-address-picker");
		const open = async () => {
			picker.list = await get_list();
			if (document.activeElement === input) picker.evaluate();
		};
		input.addEventListener("focus", open);
		input._at_open = open;
		// the control takes the picked value like a typed one
		input.addEventListener("awesomplete-selectcomplete", () => $(input).trigger("change"));
	}

	// set up when State / City is first focused, in a form (Address, Lead, ...) or a quick entry dialog (the
	// Customer's address fields use country_address): their inputs only exist once the fields are rendered.
	// A selector list: jQuery's selector engine has no :is().
	const INPUTS = '.frappe-control[data-fieldname="state"] input, .frappe-control[data-fieldname="city"] input';
	$(document).on("focusin", INPUTS, (e) => {
		const input = e.target;
		if (input._at_picker) return;
		const modal = input.closest(".modal");
		if (modal) {
			const dialog = cur_dialog;
			if (!dialog || dialog.$wrapper.get(0) !== modal) return;
			const fields = dialog.fields_dict;
			const country = fields.country_address ? "country_address" : "country";
			const name = (fieldname) => (fieldname === "country" ? country : fieldname);
			setup(
				{ country: fields[country], state: fields.state, city: fields.city },
				(fieldname) => dialog.get_value(name(fieldname)),
				(fieldname, value) => dialog.set_value(name(fieldname), value)
			);
		} else {
			const frm = cur_frm;
			if (!frm || !frm.wrapper.contains(input)) return;
			setup(
				{ country: frm.fields_dict.country, state: frm.fields_dict.state, city: frm.fields_dict.city },
				(fieldname) => frm.doc[fieldname],
				(fieldname, value) => frm.set_value(fieldname, value)
			);
		}
		// Awesomplete wraps the input (moving it blurs it): focus it again, which opens the list; if it kept
		// its focus, this focus came before the picker's own listener. Deferred: focusing inside jQuery's
		// focusin handler breaks its event bookkeeping ("saved.slice is not a function").
		if (document.activeElement === input) input._at_open?.();
		else setTimeout(() => input.focus());
	});
})();
