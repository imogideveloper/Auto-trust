// Every list (user, 2026-11-04, global): the rows without their right side (modified, comments, like) and the
// header's count ("19 of 19") with its "Liked by me" filter in the top bar, before Filter. Frappe looks the count up
// in the list (get_count_element) and binds the liked filter on it: both follow them to the top bar.
(() => {
	const ListView = frappe.views.ListView;
	if (!ListView || ListView.prototype._at_meta_topbar) return;
	ListView.prototype._at_meta_topbar = true;

	const is_list = (view) => view.view_name === "List" && view.page?.page_form;

	const render_header = ListView.prototype.render_header;
	ListView.prototype.render_header = function (refresh_header) {
		render_header.call(this, refresh_header);
		if (!is_list(this)) return;
		const $right = this.$result.find(".list-row-head > .level-right");
		if (!this.$at_meta) {
			this.$at_meta = $('<div class="at-list-meta"></div>');
			this.page.page_form.find(".filter-section").first().prepend(this.$at_meta);
			// the liked filter, as Frappe's own (list_view.js), on its new place
			this.$at_meta.on("click", ".list-liked-by-me", (e) => {
				const $this = $(e.currentTarget).toggleClass("liked");
				if ($this.hasClass("liked")) {
					this.filter_area.add(this.doctype, "_liked_by", "like", "%" + frappe.session.user + "%");
				} else {
					this.filter_area.remove("_liked_by");
				}
			});
		}
		// the header made anew (a refresh): its count and heart replace those shown
		if ($right.children().length) {
			this.$at_meta.empty().append($right.children());
		}
		$right.remove();
		const liked = !!this.filter_area?.filter_list?.get_filter_value("_liked_by");
		this.$at_meta.find(".list-liked-by-me").toggleClass("liked", liked).removeClass("hidden-xs");
	};

	const get_count_element = ListView.prototype.get_count_element;
	ListView.prototype.get_count_element = function () {
		return this.$at_meta?.find(".list-count").length ? this.$at_meta.find(".list-count") : get_count_element.call(this);
	};
})();
