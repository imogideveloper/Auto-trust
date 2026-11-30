// Every list (user, 2026-11-04, global): the rows without their right side (modified, comments, like); the header's
// count ("19 of 19") and its "Liked by me" filter in the page's ⋯ menu, not on the list. Frappe looks the count up in
// the list (get_count_element) and refreshes it there: it stays in a hidden holder, its text copied to the menu.
// Ticked rows: the selection bar shows the total too.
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
			this.$at_meta = $('<div class="at-list-meta hide"></div>').appendTo(this.page.page_form);
			this.at_setup_meta_menu();
		}
		// the header made anew (a refresh): its count replaces the one held
		if ($right.children().length) this.$at_meta.empty().append($right.children());
		$right.remove();
		this.at_sync_meta_menu();
	};

	// ⋯ > the count (a click counts again, as Frappe's) and Liked by me (on / off, ticked when on)
	ListView.prototype.at_setup_meta_menu = function () {
		this.$at_count_item = this.page.add_menu_item(__("Jumlah data"), () => this.$at_meta.find(".list-count").trigger("click"), true);
		this.$at_liked_item = this.page.add_menu_item(__("Liked by me"), () => {
			if (this.at_liked()) this.filter_area.remove("_liked_by");
			else this.filter_area.add(this.doctype, "_liked_by", "like", "%" + frappe.session.user + "%");
		}, true);
		// the count's text as Frappe writes it ("19 of 19"), into the menu
		new MutationObserver(() => this.at_sync_meta_menu()).observe(this.$at_meta.get(0), { subtree: true, childList: true, characterData: true });
	};

	ListView.prototype.at_liked = function () {
		return !!this.filter_area?.filter_list?.get_filter_value("_liked_by");
	};

	ListView.prototype.at_sync_meta_menu = function () {
		if (!this.$at_count_item) return;
		const count = this.$at_meta.find(".list-count").text().trim();
		this.$at_count_item.find(".menu-item-label").text(count ? __("Jumlah data: {0}", [count]) : __("Jumlah data"));
		this.$at_liked_item.find(".menu-item-label").text(this.at_liked() ? __("Liked by me ✓") : __("Liked by me"));
	};

	const get_count_element = ListView.prototype.get_count_element;
	ListView.prototype.get_count_element = function () {
		return this.$at_meta?.find(".list-count").length ? this.$at_meta.find(".list-count") : get_count_element.call(this);
	};

	// rows ticked (user 2026-11-16, every list): the bar says how many of all the records ("10 dari 153 data
	// dipilih"), the count being off the list; all the loaded ones ticked while more exist: how many are loaded,
	// Load More for the rest (only loaded rows are ticked)
	const on_row_checked = ListView.prototype.on_row_checked;
	ListView.prototype.on_row_checked = function (...args) {
		// Frappe keeps the header's subject / selection bar from the first tick: a header made again since (a
		// refresh with refresh_header) left them pointing at the old, removed one, so the second time nothing
		// showed (user 2026-11-16). Looked up again then.
		if (this.$checkbox_actions && !this.$checkbox_actions.get(0)?.isConnected) this.$checkbox_actions = null;
		if (this.$list_head_subject && !this.$list_head_subject.get(0)?.isConnected) this.$list_head_subject = null;
		const result = on_row_checked.apply(this, args);
		const checked = this.$checks?.length || 0;
		if (checked && this.$checkbox_actions) {
			const loaded = (this.data || []).length;
			const total = this.total_count ?? this.$at_meta?.find(".list-count").text().split(/\s+/).pop();
			const fmt = (n) => (typeof n === "number" ? format_number(n, null, 0) : n || "?");
			let text = total != null && total !== "" ? __("{0} dari {1} data dipilih", [fmt(checked), fmt(total)]) : __("{0} data dipilih", [fmt(checked)]);
			if (typeof total === "number" && checked === loaded && total > loaded) {
				text += ` <span class="at-list-select-hint">· ${__("baru {0} yang dimuat, klik Load More di bawah untuk sisanya", [fmt(loaded)])}</span>`;
			}
			this.$checkbox_actions.find(".list-header-meta").html(text);
		}
		return result;
	};

	// the liked filter changed (from the menu or the filter popover): its tick follows
	const refresh = ListView.prototype.refresh;
	ListView.prototype.refresh = function (...args) {
		const result = refresh.apply(this, args);
		if (is_list(this)) Promise.resolve(result).then(() => this.at_sync_meta_menu());
		return result;
	};
})();
