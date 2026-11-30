// Every field's description (user 2026-11-19, global: forms, dialogs, settings): an info icon (i) beside its label,
// the text shown when it is clicked, as Frappe's show_description_on_click, instead of a grey line under the field.
// Also a description set later (set_description: a warning, a hint that changes): the icon made again with it.
// Left under the field: a field without a label of its own (only_input, a grid cell), buttons, tables and HTML,
// and a field marked df.at_description_inline (a message the user must see without clicking, e.g. the email
// dialog's "no email for this vendor").
(() => {
	const Control = frappe.ui.form.ControlInput;
	if (!Control || Control.prototype._at_description_icon) return;
	Control.prototype._at_description_icon = true;

	const INLINE_TYPES = ["Button", "Table", "HTML", "Heading", "Signature"];
	const as_icon = (control) =>
		!control.only_input &&
		control.label_span &&
		control.df.label &&
		!control.df.at_description_inline &&
		!INLINE_TYPES.includes(control.df.fieldtype);

	const remove_icon = (control) => {
		$(control.label_span).find(".info-trigger, .info-card").remove();
		control._at_info_text = null;
	};

	const set_label = Control.prototype.set_label;
	Control.prototype.set_label = function (label) {
		const before = this._label;
		// (Frappe's own icon, for a field with show_description_on_click: made below instead, as every other)
		this.df.show_description_on_click = 0;
		const result = set_label.call(this, label);
		// the label written again (its text replaced, icon and all): the icon put back
		if (this._label !== before) {
			this._at_info_text = null;
			if (this.df.description) this.set_description();
		}
		return result;
	};

	const set_description = Control.prototype.set_description;
	Control.prototype.set_description = function (description) {
		if (description !== undefined) this.df.description = description;
		if (this.df.description && as_icon(this)) {
			if (this._at_info_text !== this.df.description) {
				remove_icon(this);
				this.df.show_description_on_click = 1;
				this.show_description_on_click();
				this._at_info_text = this.df.description;
			}
			this.$wrapper?.find(".help-box").html("").addClass("hide");
			this._description = this.df.description;
			return;
		}
		// no description (any more), or one shown under the field: Frappe's own (it shows the line only with text: an
		// empty one left shown added 8px under every field, user 2026-11-19)
		if (this._at_info_text) remove_icon(this);
		this.df.show_description_on_click = 0;
		const result = set_description.call(this, description);
		const $help = this.$wrapper?.find(".help-box");
		if ($help?.length) $help.toggleClass("hide", !String(this.df.description || "").trim());
		return result;
	};
})();
