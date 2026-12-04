// Date pickers near the right edge (user 2026-12-04, Employee's Date of Joining: the calendar opened past the
// screen's right edge, cut off). Frappe only chooses above / below the input (ControlDate.update_datepicker_position,
// always "... left": the calendar starts at the input's left edge); a calendar that would run past the right edge
// opens "... right" instead (ending at the input's right edge). Every Date / Datetime / Time field, every form.
// Loaded outside auto_trust.bundle.js (hooks: app_include_js) so a site picks it up without a build.
(() => {
	const ControlDate = frappe.ui.form.ControlDate;
	if (!ControlDate || ControlDate.prototype._at_edge_aware) return;
	ControlDate.prototype._at_edge_aware = true;

	const MARGIN = 8; // px kept clear of the window's edge

	const update = ControlDate.prototype.update_datepicker_position;
	ControlDate.prototype.update_datepicker_position = function () {
		update.apply(this, arguments);
		const $picker = this.datepicker?.$datepicker;
		if (!$picker?.length || !this.$input?.length) return;
		const vertical = String(this.datepicker.opts.position || "bottom left").split(" ")[0];
		const left = this.$input.offset().left - $(window).scrollLeft();
		const width = $picker.outerWidth();
		const side = left + width > $(window).width() - MARGIN ? "right" : "left";
		if (`${vertical} ${side}` !== this.datepicker.opts.position) this.datepicker.update("position", `${vertical} ${side}`);
	};
})();
