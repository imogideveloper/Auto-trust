// Favorites beside Group By on every list view (as the user's other project): saved views of the list, its
// filters, Group By levels (list_group_by.js), sort and search (list_search.js) under a name, the user's own or shared with every user
// (auto_trust/list_favorites.py). The button opens a menu: the favorites (a click brings one back, its × deletes
// it, the one matching the list now marked), then "+ Simpan tampilan saat ini": a name and "Bagikan ke semua
// user" (a switch, as every on/off choice) and Batal / Simpan.
(() => {
	const ListView = frappe.views.ListView;
	if (!ListView || ListView.prototype._auto_trust_favorites) return;
	ListView.prototype._auto_trust_favorites = true;
	frappe.provide("auto_trust");

	const API = "auto_trust.list_favorites";
	const esc = frappe.utils.escape_html;

	const render = ListView.prototype.render;
	ListView.prototype.render = function () {
		const out = render.apply(this, arguments);
		if (this.view === "List") add_button(this);
		return out;
	};

	// ---- the list now, and bringing a favorite back ------------------------------------------------

	function current_state(listview) {
		const sort = listview.sort_selector;
		return {
			filters: (listview.filter_area?.get() || []).map((f) => f.slice(0, 4)),
			group_by: auto_trust.list_group_by?.get_levels(listview) || [],
			sort_by: sort?.sort_by || null,
			sort_order: sort?.sort_order || null,
			search: auto_trust.list_search?.get(listview) || null,
		};
	}

	// (filters in any order: the same view)
	const signature = (state) =>
		JSON.stringify({
			filters: (state.filters || []).map((f) => JSON.stringify(f.slice(1, 4))).sort(),
			group_by: state.group_by || [],
			sort: [state.sort_by, state.sort_order],
			search: state.search ? [state.search.mode, state.search.fieldname || "", state.search.text] : null,
		});

	async function apply_state(listview, state) {
		if (state.sort_by && listview.sort_selector) listview.sort_selector.set_value(state.sort_by, state.sort_order || "desc");
		await listview.filter_area.clear(false);
		await listview.filter_area.set(state.filters || []);
		auto_trust.list_search?.set(listview, state.search);
		listview.start = 0;
		listview.last_args = null;
		if (auto_trust.list_group_by) await auto_trust.list_group_by.set_levels(listview, state.group_by || []);
		else await listview.refresh();
	}

	// ---- the button --------------------------------------------------------------------------------

	function add_button(listview) {
		let $fav = listview.$filter_section.find(".at-favorites");
		if (!$fav.length) {
			$fav = $(`
				<div class="at-favorites">
					<button class="btn btn-default btn-sm at-fav-button" title="${__("Favorites")}">
						<span class="button-icon">${frappe.utils.icon("es-line-star", "sm")}</span>
						<span class="button-label hidden-xs"><span class="at-fav-text">${__("Favorites")}</span></span>
					</button>
				</div>
			`);
			const $after = listview.$filter_section.find(".at-group-by");
			const $filter = listview.$filter_section.find(".filter-selector");
			if ($after.length) $fav.insertAfter($after);
			else if ($filter.length) $fav.insertAfter($filter);
			else $fav.prependTo(listview.$filter_section);
			$fav.find(".at-fav-button").on("click", (e) => {
				e.stopPropagation();
				listview.$filter_section.find(".at-fav-menu").length ? close_menu(listview) : open_menu(listview);
			});
		}
		mark_active(listview);
	}

	// the button lit while the list is one of the favorites (its name in the tooltip)
	function mark_active(listview) {
		const now = signature(current_state(listview));
		const active = (listview._at_favorites || []).find((fav) => signature(fav.state) === now);
		listview.$filter_section
			.find(".at-fav-button")
			.toggleClass("at-active", Boolean(active))
			.attr("title", active ? `${__("Favorites")}: ${active.label}` : __("Favorites"));
	}

	async function load(listview) {
		listview._at_favorites = await frappe.xcall(`${API}.get_favorites`, { doctype: listview.doctype });
		return listview._at_favorites;
	}

	// ---- the menu ----------------------------------------------------------------------------------

	async function open_menu(listview) {
		await load(listview);
		render_menu(listview, false);
		setTimeout(() => {
			$(document).on("click.at_fav", (e) => {
				if (!$(e.target).closest(".at-fav-menu").length) close_menu(listview);
			});
			$(document).on("keydown.at_fav", (e) => e.key === "Escape" && close_menu(listview));
		});
	}

	function close_menu(listview) {
		listview.$filter_section.find(".at-fav-menu").remove();
		$(document).off("click.at_fav keydown.at_fav");
	}

	function render_menu(listview, saving) {
		const $fav = listview.$filter_section.find(".at-favorites");
		$fav.find(".at-fav-menu").remove();
		const favorites = listview._at_favorites || [];
		const now = signature(current_state(listview));
		const items = favorites.length
			? favorites
					.map(
						(fav, i) => `
				<div class="at-fav-item${signature(fav.state) === now ? " at-on" : ""}" data-i="${i}">
					<button class="at-fav-open" title="${esc(fav.label)}">
						<span class="at-fav-label">${esc(fav.label)}</span>
						${fav.shared ? `<span class="at-fav-shared" title="${__("Shared with every user")}">${frappe.utils.icon("es-line-people", "xs")}</span>` : ""}
					</button>
					${fav.can_delete ? `<button class="at-fav-delete" title="${__("Delete")}">${frappe.utils.icon("es-small-close", "xs")}</button>` : ""}
				</div>`
					)
					.join("")
			: `<div class="at-fav-empty">${__("Belum ada favorite")}</div>`;
		const form = saving
			? `
			<div class="at-fav-form">
				<input type="text" class="form-control at-fav-name" placeholder="${__("Nama favorite")}" maxlength="140">
				<label class="at-fav-share">
					<input type="checkbox" class="at-fav-shared-input">
					<span class="at-fav-switch"></span>
					<span>${__("Bagikan ke semua user")}</span>
				</label>
				<div class="at-fav-actions">
					<button class="btn btn-default btn-sm at-fav-cancel">${__("Batal")}</button>
					<button class="btn btn-primary btn-sm at-fav-save">${__("Simpan")}</button>
				</div>
			</div>`
			: `<button class="at-fav-new">+ ${__("Simpan tampilan saat ini")}</button>`;

		const $menu = $(`
			<div class="at-fav-menu">
				<div class="at-gb-head">${__("Favorites")}</div>
				<div class="at-fav-items">${items}</div>
				<div class="at-fav-foot">${form}</div>
			</div>
		`).appendTo($fav);

		$menu.on("click", ".at-fav-open", async (e) => {
			const fav = favorites[$(e.currentTarget).closest(".at-fav-item").data("i")];
			close_menu(listview);
			await apply_state(listview, fav.state);
			frappe.show_alert({ message: __("Favorite {0}", [esc(fav.label)]), indicator: "green" }, 2);
		});
		$menu.on("click", ".at-fav-delete", async (e) => {
			e.stopPropagation();
			const fav = favorites[$(e.currentTarget).closest(".at-fav-item").data("i")];
			await frappe.xcall(`${API}.delete_favorite`, { name: fav.name });
			await load(listview);
			render_menu(listview, false);
			mark_active(listview);
		});
		$menu.on("click", ".at-fav-new", (e) => {
			e.stopPropagation();
			render_menu(listview, true);
			listview.$filter_section.find(".at-fav-name").trigger("focus");
		});
		$menu.on("click", ".at-fav-cancel", (e) => {
			e.stopPropagation();
			render_menu(listview, false);
		});
		const save = async () => {
			const label = $menu.find(".at-fav-name").val().trim();
			if (!label) return $menu.find(".at-fav-name").trigger("focus");
			await frappe.xcall(`${API}.save_favorite`, {
				doctype: listview.doctype,
				label,
				state: JSON.stringify(current_state(listview)),
				shared: $menu.find(".at-fav-shared-input").prop("checked") ? 1 : 0,
			});
			await load(listview);
			render_menu(listview, false);
			mark_active(listview);
			frappe.show_alert({ message: __("Favorite {0} saved", [esc(label)]), indicator: "green" }, 2);
		};
		$menu.on("click", ".at-fav-save", (e) => {
			e.stopPropagation();
			save();
		});
		$menu.on("keydown", ".at-fav-name", (e) => {
			if (e.key === "Enter") save();
		});
	}

	// the favorites of a list read once it opens, for the button's mark
	const refresh = ListView.prototype.refresh;
	ListView.prototype.refresh = function () {
		const out = refresh.apply(this, arguments);
		if (this.view === "List" && !this._at_favorites_loading && this._at_favorites === undefined) {
			this._at_favorites_loading = true;
			load(this)
				.then(() => this.$filter_section && mark_active(this))
				.catch(() => {});
		}
		return out;
	};
})();
