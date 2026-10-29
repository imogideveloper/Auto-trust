// The selling items' discount (Quotation / Sales Order / Sales Invoice) in one column, "Disc.", in % or in Rp (user,
// 2026-10-28): the value (discount_value) in its unit (discount_unit), a small %/Rp button inside the cell while it
// is edited switching the unit (the same discount shown in the other one). It sets ERPNext's own Discount (%) or
// Discount Amount, so the rate, amount and taxes are worked out as ERPNext does; and it follows them back when they
// change otherwise (the rate typed in, a pricing rule). Saved in step too (auto_trust/selling_discount.py).
(() => {
	frappe.provide("auto_trust");
	const CHILDREN = ["Quotation Item", "Sales Order Item", "Sales Invoice Item"];
	auto_trust.DISCOUNT_CHILDREN = CHILDREN;

	// (Rp by default: user, 2026-10-28)
	const unit_of = (row) => (row.discount_unit === "%" ? "%" : "Rp");
	const underlying = (row) => (unit_of(row) === "Rp" ? row.discount_amount : row.discount_percentage);

	// the column's value back in step with ERPNext's discount (after its own handlers, which run in the same event)
	function follow(frm, cdt, cdn) {
		setTimeout(() => {
			const row = locals[cdt]?.[cdn];
			if (!row || row._at_setting_discount) return;
			const value = flt(underlying(row));
			if (flt(row.discount_value) === value) return;
			row.discount_value = value;
			frm.fields_dict.items?.grid?.get_row(cdn)?.refresh_field("discount_value");
		});
	}

	async function apply(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		const value = flt(row.discount_value);
		row._at_setting_discount = true;
		try {
			if (unit_of(row) === "Rp") await frappe.model.set_value(cdt, cdn, "discount_amount", value);
			else await frappe.model.set_value(cdt, cdn, "discount_percentage", value);
		} finally {
			row._at_setting_discount = false;
		}
		follow(frm, cdt, cdn);
	}

	// the unit switched: the same discount in the other unit
	async function switch_unit(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		const unit = unit_of(row) === "Rp" ? "%" : "Rp";
		row.discount_unit = unit;
		row.discount_value = flt(unit === "Rp" ? row.discount_amount : row.discount_percentage);
		frm.dirty();
		const grid_row = frm.fields_dict.items?.grid?.get_row(cdn);
		grid_row?.refresh_field("discount_value");
		grid_row?.refresh_field("discount_unit");
	}
	auto_trust.switch_discount_unit = switch_unit;

	const events = {
		discount_value: apply,
		discount_unit: apply,
		discount_percentage: follow,
		discount_amount: follow,
		rate: follow,
		price_list_rate: follow,
	};
	CHILDREN.forEach((child) => frappe.ui.form.on(child, events));

	// ---- the cell ----------------------------------------------------------------------------------

	// shown: "2%" / "2,5%", or the amount in whole rupiahs (no "Rp", as Rate and Amount beside it)
	auto_trust.discount_formatter = (value, df, options, doc) => {
		const amount = flt(value);
		const text =
			unit_of(doc || {}) === "Rp"
				? format_number(amount, null, 0)
				: `${format_number(amount, null, amount % 1 ? 2 : 0)}%`;
		return `<div style="text-align: right">${amount ? text : `<span class="text-muted">${text}</span>`}</div>`;
	};

	// while edited: the %/Rp button inside the input, at its right
	const ControlFloat = frappe.ui.form.ControlFloat;
	if (!ControlFloat || ControlFloat.prototype._at_discount_unit) return;
	ControlFloat.prototype._at_discount_unit = true;

	const is_discount = (control) => control.df?.fieldname === "discount_value" && CHILDREN.includes(control.df?.parent);

	const make_input = ControlFloat.prototype.make_input;
	ControlFloat.prototype.make_input = function () {
		make_input.apply(this, arguments);
		if (!is_discount(this)) return;
		this.$wrapper.addClass("at-discount-control");
		this.$unit = $(`<button type="button" class="at-discount-unit" tabindex="-1" title="${__("Ganti satuan diskon (% / Rp)")}"></button>`)
			.insertAfter(this.$input)
			.on("mousedown", (e) => e.preventDefault())
			.on("click", (e) => {
				e.stopPropagation();
				const doc = this.doc;
				const frm = this.frm || cur_frm;
				if (!doc || !frm || this.df.read_only) return;
				switch_unit(frm, doc.doctype, doc.name);
				this.refresh_unit();
				this.$input.trigger("focus");
			});
		this.refresh_unit();
	};

	ControlFloat.prototype.refresh_unit = function () {
		if (this.$unit) this.$unit.text(unit_of(this.doc || {}));
	};

	// a whole number edited without its ",00" (7.500.000, not 7.500.000,00): the narrow number columns hold it whole;
	// display only, the value as it is
	const WHOLE_IN_EDIT = ["qty", "price_list_rate", "discount_value", "amount"];
	const set_formatted_input = ControlFloat.prototype.set_formatted_input;
	ControlFloat.prototype.set_formatted_input = function (value) {
		const out = set_formatted_input.apply(this, arguments);
		if (CHILDREN.includes(this.df?.parent) && WHOLE_IN_EDIT.includes(this.df?.fieldname) && this.$input) {
			const number = flt(value);
			if (value !== null && value !== undefined && value !== "" && number % 1 === 0) this.$input.val(format_number(number, null, 0));
		}
		if (is_discount(this)) this.refresh_unit();
		return out;
	};
})();
