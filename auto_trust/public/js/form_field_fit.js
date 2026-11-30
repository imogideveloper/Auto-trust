// Every form (user, 2026-10-28): an input as wide as what it holds instead of the whole column ("panjang text areanya
// sesuai kebutuhan"). A choice (Select): its longest option; a link to a small master (Sales Type, Branch, Price List,
// Payment Terms...): that master's longest name; free text and links to big masters (customers, addresses): the
// longest value stored in that field so far, a quarter more for what comes (auto_trust.form_field_fit); the value
// shown now always fits; a list of choices (Autocomplete): its longest. Dates, times and numbers by CSS (auto_trust.bundle.css). Never under 120px nor past the
// column; form fields only, not table cells nor the totals under a table.
(() => {
	frappe.provide("auto_trust");
	const MIN = 120;
	// the totals under a table, which line up with its columns (as auto_trust.bundle.css leaves them)
	const TOTALS = [".form-section.at-totals-under", ...["section_break_31", "section_break_30", "sec_break23", "section_break_43",
		"section_break_39", "sb_last_purchase", "totals", "totals_section", "section_break_tnkm", "rfq_items_total_section",
		"rfq_totals_section"].map((f) => `.form-section[data-fieldname="${f}"]`)].join(", ");
	// the input's own padding and, for a link, its open / clear buttons; for a choice, its arrow
	const EXTRA = { Select: 44, Link: 44, "Dynamic Link": 44, Data: 24, Autocomplete: 24 };
	const GROWTH = 1.25; // room for longer values than stored so far
	// masters whose links are always narrowed to one kind (by type): sized by what the field has held
	const FILTERED_MASTERS = ["Account"];
	// names typed in full, kept at the column's width (user 2026-11-12, RFQ / PO: STNK Atas Nama, Nama Penjual, KTP Penjual, Alamat Penjual)
	const COLUMN_WIDE = ["stnk_owner", "seller_name", "seller_id_no", "seller_address"];
	// forms that must look the same (user, 2026-11-04: the Quotation as its Sales Order): their inputs sized by the
	// values stored in all of them, {doctype: {its field: the twin's field}} where the names differ
	const TWINS = [{ Quotation: { party_name: "customer" }, "Sales Order": {} }];
	// their series' prefixes (naming_series property setters), for the Series box
	const TWIN_SERIES = { Quotation: "QT", "Sales Order": "SO" };
	const twins_of = (doctype) => TWINS.find((group) => doctype in group);
	// the master a link points to (a Dynamic Link: the one chosen in its type field, a Quotation's Customer)
	const master_of = (frm, field) =>
		field.df.fieldtype === "Dynamic Link" ? frm.doc?.[field.df.options] : field.df.options;
	const longest = {}; // {doctype: name | null}, per session
	const stored = {}; // {doctype: {fieldname: longest value}}, per session
	const pending = new Set();
	const canvas = document.createElement("canvas").getContext("2d");

	const text_width = (text, $el) => {
		const style = getComputedStyle($el.get(0));
		canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		return canvas.measureText(String(text || "")).width + (parseFloat(style.letterSpacing) || 0) * String(text || "").length;
	};

	function fields_of(frm) {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return [];
		return Object.values(frm.fields_dict).filter((field) => {
			const el = field.$wrapper?.get(0);
			return (
				el &&
				// (a Dynamic Link only on a twin form, the Quotation's Customer: elsewhere it keeps the column's width)
				(["Select", "Link", "Data", "Autocomplete"].includes(field.df.fieldtype) || (field.df.fieldtype === "Dynamic Link" && twins_of(frm.doctype))) &&
				!field.df.options?.match?.(/^(Email|URL|Phone|Barcode|IBAN)$/) &&
				!COLUMN_WIDE.includes(field.df.fieldname) &&
				el.matches(".form-column > form > .frappe-control") &&
				!el.closest(TOTALS) &&
				wrapper.contains(el)
			);
		});
	}

	// [the texts the box must hold, whether stored values (a quarter more room)] or null (the column's width)
	function widest_text(frm, field) {
		const shown = field.$wrapper.find(".control-input-wrapper .control-value").first().text().trim();
		const now = [field.get_value() || "", shown];
		// (a saved document's Series shows its name: selling_form.js)
		if (field.df.fieldname === "naming_series" && !frm.is_new()) {
			now.push(frm.doc.name);
			// a twin form: its name in each twin's series too ("QT-2026-00001" as wide as "SO-2026-00001")
			for (const doctype of Object.keys(twins_of(frm.doctype) || {})) {
				// (each digit as wide as the widest: the same box whatever the number)
				if (TWIN_SERIES[doctype])
					for (const digit of "0123456789")
						now.push(frm.doc.name.replace(/^[^-]+/, TWIN_SERIES[doctype]).replace(/\d/g, digit));
			}
		}
		// a list of choices (Payroll Indonesia's Provinsi / Kabupaten-Kota): its longest choice; none set yet, the column's width
		if (field.df.fieldtype === "Autocomplete") {
			const choices = Array.isArray(field.df.options) ? field.df.options : String(field.df.options || "").split("\n").filter(Boolean);
			if (!choices.length) return null;
			return [[...choices.map((o) => String(o?.label ?? o?.value ?? o ?? "")), ...now], false];
		}
		if (field.df.fieldtype === "Select") {
			const options = Array.isArray(field.df.options)
				? field.df.options.map((o) => o?.label ?? o?.value ?? o)
				: String(field.df.options || "").split("\n");
			// (a twin form's Series: every twin's series, "QT-.YYYY.-" as wide as "SO-.YYYY.-")
			if (field.df.fieldname === "naming_series")
				for (const doctype of Object.keys(twins_of(frm.doctype) || {}))
					if (TWIN_SERIES[doctype]) options.push(...options.map((o) => String(o ?? "").replace(/^[^-]+/, TWIN_SERIES[doctype])));
			return [[...options.map((o) => __(String(o ?? ""))), ...now], false];
		}
		const value = stored[frm.doctype]?.[field.df.fieldname];
		const master = field.df.fieldtype.endsWith("Link") ? longest[master_of(frm, field)] : undefined;
		// an account: the accounts this field has held (a quarter more room, never past the longest account): an
		// account field takes one kind only (Debit To: receivable ones), not the chart's longest name
		if (value && FILTERED_MASTERS.includes(field.df.options)) return [[value, ...now], true, master || null];
		// (a small master, an empty one too: its longest name, "" for none yet)
		if (master !== undefined && master !== null) return [[master, ...now], false];
		if (value === undefined) return null;
		return [[value, ...now], true];
	}

	function fit(frm) {
		const fields = fields_of(frm);
		// the link masters not known yet: asked once, then fitted
		const unknown = [...new Set(fields.filter((f) => f.df.fieldtype.endsWith("Link")).map((f) => master_of(frm, f)))].filter(
			(dt) => dt && !(dt in longest) && !pending.has(dt)
		);
		// the form's own text fields and links to big masters: their longest stored values, asked once
		if (!stored[frm.doctype] && !pending.has(`values:${frm.doctype}`) && !unknown.length) {
			const ask = fields.filter((f) => ["Data", "Link", "Dynamic Link"].includes(f.df.fieldtype)).map((f) => f.df.fieldname);
			if (ask.length) {
				pending.add(`values:${frm.doctype}`);
				// a twin form: each field's longest value in any of them (by the twin's own fieldname)
				const group = twins_of(frm.doctype) || { [frm.doctype]: {} };
				const as_in = (doctype, fieldname) => {
					const own = group[frm.doctype][fieldname] || fieldname; // the field's shared name
					return Object.entries(group[doctype]).find(([, shared]) => shared === own)?.[0] || own;
				};
				Promise.all(
					Object.keys(group).map((doctype) =>
						frappe
							.xcall("auto_trust.form_field_fit.get_longest_values", {
								doctype,
								fields: ask.map((f) => as_in(doctype, f)),
							})
							.then((values) => Object.fromEntries(ask.map((f) => [f, values?.[as_in(doctype, f)]])))
					)
				)
					.then((all) => {
						const values = {};
						for (const f of ask) {
							const found = all.map((v) => v[f]).filter((v) => v !== undefined);
							if (found.length) values[f] = found.reduce((a, b) => (String(b).length > String(a).length ? b : a), "");
						}
						stored[frm.doctype] = values;
						fit(frm);
					})
					.catch(() => (stored[frm.doctype] = {}))
					.finally(() => pending.delete(`values:${frm.doctype}`));
			}
		}
		if (unknown.length) {
			unknown.forEach((dt) => pending.add(dt));
			frappe
				.xcall("auto_trust.form_field_fit.get_longest_names", { doctypes: unknown })
				.then((names) => {
					Object.assign(longest, names || {});
					unknown.forEach((dt) => pending.delete(dt));
					fit(frm);
				})
				.catch(() => unknown.forEach((dt) => ((longest[dt] = null), pending.delete(dt))));
		}

		for (const field of fields) {
			const $box = field.$wrapper.find(".control-input-wrapper").first();
			// (a read-only field has no input until it is editable: its shown value's font)
			const $input = field.$input?.length ? field.$input : $box.find(".control-value, .like-disabled-input").first();
			if (!$input?.length || !$box.length) continue;
			const found = widest_text(frm, field);
			if (!found) {
				$box.css("max-width", "");
				continue;
			}
			const [texts, grows, cap] = found;
			const widths = texts.map((t) => text_width(t, $input));
			// (stored values: a quarter more for what comes, not past the master's longest name; the value shown now
			// always whole)
			const grown = grows ? Math.min(widths[0] * GROWTH, cap ? text_width(cap, $input) : Infinity) : widths[0];
			const room = Math.max(grown, ...widths.slice(1));
			const need = Math.ceil(room + EXTRA[field.df.fieldtype]);
			$box.css("max-width", `${Math.max(MIN, need)}px`);
		}
	}
	auto_trust.fit_form_fields = fit;

	$(document).on("form-refresh", (e, frm) => {
		if (!frm?.fields_dict) return;
		// (after the form's own refresh handlers, which may relabel or change options)
		setTimeout(() => fit(frm), 0);
	});
})();
