// Link fields (every form, grid and dialog; Dynamic Link too): a field already set opens with all its choices, not
// only those matching its value, so another one is picked straight away (user, 2026-10-28: changing Sales Type
// meant clearing it first). Its text is selected, so typing replaces it and searches as usual; the value now is
// the one marked in the list (not the first), so Enter / Tab keep it.
(() => {
	const ControlLink = frappe.ui.form.ControlLink;
	if (!ControlLink || ControlLink.prototype._auto_trust_pick_all) return;
	ControlLink.prototype._auto_trust_pick_all = true;

	const make_input = ControlLink.prototype.make_input;
	ControlLink.prototype.make_input = function () {
		make_input.apply(this, arguments);
		const me = this;
		let keep_selection = false;

		const show_all = () => {
			if (!me.$input.val() || me.df.read_only) return;
			// the whole text selected (a click's mouseup would put the caret back: skipped once)
			me.input.select();
			keep_selection = true;
			me._at_show_all = true;
			me.on_input({ target: { value: "" } });
		};
		this.$input.on("focus", show_all);
		// (clicked again while it has the focus, e.g. after picking with Enter: the list closed)
		let had_focus = false;
		this.$input.on("mousedown", () => {
			had_focus = document.activeElement === me.input;
		});
		this.$input.on("click", () => {
			if (had_focus && !me.awesomplete?.isOpened) show_all();
			had_focus = false;
		});
		this.$input.on("mouseup", (e) => {
			if (!keep_selection) return;
			keep_selection = false;
			e.preventDefault();
		});
		this.$input.on("input", () => {
			me._at_show_all = false;
		});

		// the list shown: the value now marked in it, else nothing (autoFirst would mark the first)
		this.$input.on("awesomplete-open", () => {
			if (!me._at_show_all || !me.awesomplete) return;
			const value = me.get_input_value();
			const index = (me.awesomplete._list || []).findIndex((item) => (item.value ?? item) === value);
			me.awesomplete.goto(index);
		});
		this.$input.on("blur", () => {
			me._at_show_all = false;
		});
	};
})();
