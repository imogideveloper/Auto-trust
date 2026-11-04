// Smart buttons on every business form (right end of the tab bar, see auto_trust.set_smart_buttons): one per
// Connections tab doctype that has documents, in the tab's order, each opening its list with the same
// filter as the Connections tab. Frappe only counts the connections once that tab is scrolled into
// view; here they are counted on every refresh so the buttons show right away.
(() => {
	const Dashboard = frappe.ui.form.Dashboard;
	if (!Dashboard || Dashboard.prototype._auto_trust_smart_buttons) return;
	Dashboard.prototype._auto_trust_smart_buttons = true;

	// shorter labels / icons for the common ones (the rest: the doctype's name, no icon)
	const LOOKS = {
		"Delivery Note": { icon: "truck" },
		"Sales Invoice": { label: "Invoice", icon: "file-text" },
		"Payment Entry": { label: "Payment", icon: "wallet" },
	};

	// the system's settings (Company, Department, Branch, Letter Head, User, ...): their connections are every
	// document of the company, not this form's business: no buttons there
	const SETTINGS_MODULES = ["Setup", "Core", "Desk", "Email", "Custom"];
	// only on a transaction (a submittable doctype: Quotation, SO, SI, RFQ, PO, PI, Asset...), not on a master
	// (Item, Customer, Supplier...: its connections are every transaction it appears in; user, 2026-11-04)
	const without_buttons = (doctype) =>
		SETTINGS_MODULES.includes(frappe.get_meta(doctype)?.module) || !frappe.get_meta(doctype)?.is_submittable;
	// one "Transaksi" dropdown, the connections in the order they began (user, 2026-11-04: the Asset first; its
	// buttons kept growing along the tab bar)
	const AS_MENU = ["Asset"];

	const after_refresh = Dashboard.prototype.after_refresh;
	Dashboard.prototype.after_refresh = function () {
		after_refresh.call(this);
		const frm = this.frm;
		// another document in the same form: its buttons are not this one's
		if (frm._at_smart_buttons_doc !== frm.docname) {
			frm._at_smart_buttons_doc = frm.docname;
			auto_trust.set_smart_buttons(frm, []);
		}
		// as Dashboard.refresh: no Connections tab for new documents or a docstatus it isn't shown for; none on a
		// settings form
		if (without_buttons(frm.doctype) || frm.is_new() || !this.data || (this.data.docstatus && frm.doc.docstatus !== this.data.docstatus)) {
			auto_trust.set_smart_buttons(frm, []);
			return;
		}
		this.set_open_count();
	};

	const update_badges = Dashboard.prototype.update_badges;
	Dashboard.prototype.update_badges = function (count) {
		update_badges.call(this, count);
		if (without_buttons(this.frm.doctype)) return;
		const found = {};
		for (const d of [...(count.external_links_found || []), ...(count.internal_links_found || [])]) {
			if (d.count) found[d.doctype] = d;
		}
		const doctypes = (this.data.transactions || []).flatMap((group) => group.items);
		const frm = this.frm;
		const buttons = [...new Set(doctypes)]
			.filter((doctype) => found[doctype])
			.map((doctype) => ({
				doctype,
				label: LOOKS[doctype]?.label || doctype,
				icon: LOOKS[doctype]?.icon,
				count: found[doctype].count,
				// Connections tab's own click: its filter, or the names of an internal link
				click: () =>
					this.open_document_list(
						$("<div>").attr({
							"data-doctype": doctype,
							"data-names": (found[doctype].names || []).join(",") || null,
						})
					),
			}));
		if (!AS_MENU.includes(frm.doctype)) {
			auto_trust.set_smart_buttons(frm, buttons);
			return;
		}
		// when each connection began: the earliest first, those not known last (in the tab's order)
		const linked = Object.fromEntries(buttons.map((b) => [b.doctype, found[b.doctype].names || null]));
		const docname = frm.docname;
		frappe
			.xcall("auto_trust.form_connections.get_first_dates", { doctype: frm.doctype, name: docname, linked })
			.then((dates) => {
				if (frm.docname !== docname) return;
				for (const b of buttons) b.first = dates[b.doctype] || null;
				const order = (b) => (b.first ? String(b.first) : "9999");
				buttons.sort((a, b) => order(a).localeCompare(order(b)));
				auto_trust.set_smart_buttons(frm, buttons, { menu: true });
			})
			.catch(() => auto_trust.set_smart_buttons(frm, buttons, { menu: true }));
	};
})();
