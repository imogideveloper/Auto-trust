// List views: the standard filters (the inputs Frappe lays out above the list, two or three rows of them) inside
// the Filter button's popover instead (user, 2026-10-28), each with its label on the left, above Frappe's own
// filter rows; the list's top a single row (search, Filter, Group By, Favorites, sort). The button's count is
// every filter applied, those fields' too (Frappe's counts only its rows). The search box: list_search.js.
(() => {
	const FilterGroup = frappe.ui.FilterGroup;
	const ListView = frappe.views.ListView;
	if (!FilterGroup || !ListView || FilterGroup.prototype._auto_trust_filter_fields) return;
	FilterGroup.prototype._auto_trust_filter_fields = true;

	const set_popover_events = FilterGroup.prototype.set_popover_events;
	FilterGroup.prototype.set_popover_events = function () {
		set_popover_events.call(this);
		// (after Frappe's own handler, which sets this.wrapper on the first show)
		this.filter_button.on("shown.bs.popover", () => {
			if (this.base_list?.page) place_fields(this);
		});
	};

	// the standard filters moved into the popover (kept there: the popover is detached and put back as it hides
	// and shows, the fields with it)
	function place_fields(group) {
		const list = group.base_list;
		list._at_filter_fields ||= list.page.page_form.find(".standard-filter-section");
		const $fields = list._at_filter_fields;
		if (!$fields.length || !$fields.children().length) return;

		const $area = group.wrapper.find(".filter-area");
		let $box = group.wrapper.find(".at-filter-fields");
		if (!$box.length) {
			$box = $(`<div class="at-filter-fields"></div>`);
			const $quick = $area.find(".at-quick-filters");
			$quick.length ? $box.insertAfter($quick) : $box.prependTo($area);
		}
		if (!$box.find($fields).length) $box.append($fields);
		add_labels(list);
	}

	// each field's label on its left (Frappe shows it only as the placeholder)
	function add_labels(list) {
		Object.values(list.page.fields_dict || {}).forEach((field) => {
			const $wrapper = field.$wrapper;
			if (!$wrapper?.length || $wrapper.children(".at-filter-label").length) return;
			$(`<label class="at-filter-label">${frappe.utils.escape_html(__(field.df.label || field.df.fieldname))}</label>`)
				.prependTo($wrapper)
				.on("click", () => field.$input?.trigger("focus"));
		});
	}

	// the button's count: every filter applied (the fields' too)
	const update_filter_button = FilterGroup.prototype.update_filter_button;
	FilterGroup.prototype.update_filter_button = function () {
		update_filter_button.call(this);
		const area = this.base_list?.filter_area;
		if (!area?.filter_list) return;
		// (a search in all columns too: list_search.js)
		const count = area.get().length + (auto_trust.list_search?.extra_count(this.base_list) || 0);
		this.filter_button
			.toggleClass("btn-default", !count)
			.toggleClass("btn-primary-light", count > 0)
			.attr("title", count ? __("{0} filters applied", [count]) : __("Filter"));
		this.filter_button.find(".filter-icon").toggleClass("active", count > 0);
		this.filter_button
			.find(".button-label")
			.html(count ? __("Filters {0}", [`<span class="filter-label">${count}</span>`]) : __("Filter"));
	};

	// (a field's value changes the list without Frappe updating the button)
	const render = ListView.prototype.render;
	ListView.prototype.render = function () {
		const out = render.apply(this, arguments);
		this.filter_area?.filter_list?.update_filter_button();
		return out;
	};
})();
