// List views: one search box at the left of the filter row (user, 2026-10-28, global), as Spotlight / Linear's.
// As one types, a menu under it offers:
//   - the first records matching the text in any searched column (a click / Enter opens one; search_records);
//   - "Cari "abi" di semua kolom" (the default for Enter): the list narrowed to the records holding the text in
//     any of its text columns (ID first), sent as the list's or_filters (its rows, count and Group By groups);
//   - values of its choice fields matching the text ("Status: Overdue"): that value as a filter;
//   - "<Kolom>: abi" for each text column (under "Cari per kolom"): that column alone ("like %abi%").
// One search at a time, kept in the box as "<Kolom>: abi" with its ×; counted on the Filter button, whose × clears
// it too. "/" anywhere on a list puts the cursor in the box. Kept in Favorites (list_favorites.js).
(() => {
	const ListView = frappe.views.ListView;
	if (!ListView || ListView.prototype._auto_trust_search) return;
	ListView.prototype._auto_trust_search = true;
	frappe.provide("auto_trust");

	const TEXT_TYPES = ["Data", "Link", "Dynamic Link", "Select", "Small Text", "Text", "Long Text", "Read Only", "Phone", "Autocomplete"];
	const VALUE_LIMIT = 4;
	const esc = frappe.utils.escape_html;

	const render = ListView.prototype.render;
	ListView.prototype.render = function () {
		const out = render.apply(this, arguments);
		if (this.$filter_section) {
			add_box(this);
			sync(this);
		}
		return out;
	};

	// the list's rows, count (below) and groups (list_group_by.js) narrowed by a search in all columns
	const get_args = ListView.prototype.get_args;
	ListView.prototype.get_args = function () {
		const args = get_args.apply(this, arguments);
		const or_filters = search_or_filters(this);
		if (or_filters) args.or_filters = or_filters;
		return args;
	};

	const get_count_str = ListView.prototype.get_count_str;
	ListView.prototype.get_count_str = function () {
		const or_filters = search_or_filters(this);
		if (!or_filters) return get_count_str.apply(this, arguments);
		// (Frappe counts with frappe.db.count, which sends no or_filters)
		const count = frappe.db.count;
		frappe.db.count = (doctype, args = {}) =>
			frappe.xcall("frappe.desk.reportview.get_count", {
				doctype,
				filters: args.filters || [],
				fields: [],
				distinct: false,
				limit: args.limit,
				or_filters,
			});
		try {
			return get_count_str.apply(this, arguments);
		} finally {
			frappe.db.count = count;
		}
	};

	function search_or_filters(listview) {
		const search = listview._at_search;
		if (search?.mode !== "all") return null;
		return search_fields(listview).map((f) => [listview.doctype, f.fieldname, "like", `%${search.text}%`]);
	}

	// ---- what can be searched ---------------------------------------------------------------------

	// the list's header columns that hold text, the ID first
	function search_fields(listview) {
		if (listview._at_search_fields) return listview._at_search_fields;
		const fields = [{ fieldname: "name", label: __("ID") }];
		const add = (df) => {
			if (!df || !TEXT_TYPES.includes(df.fieldtype) || df.fieldname === "name") return;
			if (fields.some((f) => f.fieldname === df.fieldname)) return;
			fields.push({ fieldname: df.fieldname, label: __(df.label || df.fieldname), df });
		};
		const title = listview.meta.title_field;
		if (title) add(frappe.meta.get_docfield(listview.doctype, title));
		(listview.columns || []).forEach((col) => col.type === "Field" && add(col.df));
		return (listview._at_search_fields = fields);
	}

	// the choice fields whose values are offered: the list's Select columns, its status and its standard filters'
	function choice_fields(listview) {
		if (listview._at_choice_fields) return listview._at_choice_fields;
		const out = [];
		const add = (df) => {
			if (!df || df.fieldtype !== "Select" || out.some((d) => d.fieldname === df.fieldname)) return;
			const options = String(df.options || "").split("\n").map((o) => o.trim()).filter(Boolean);
			if (options.length) out.push({ fieldname: df.fieldname, label: __(df.label || df.fieldname), options });
		};
		add(frappe.meta.get_docfield(listview.doctype, "status"));
		(listview.columns || []).forEach((col) => col.type === "Field" && add(col.df));
		listview.meta.fields.filter((df) => df.in_standard_filter).forEach(add);
		return (listview._at_choice_fields = out);
	}

	// the record's line in the menu: its ID, then up to three of the list's columns
	function shown_fields(listview) {
		const out = [];
		const title = listview.meta.title_field;
		if (title && title !== "name") out.push(frappe.meta.get_docfield(listview.doctype, title));
		(listview.columns || []).forEach((col) => {
			if (col.type === "Field" && col.df && !out.some((df) => df?.fieldname === col.df.fieldname)) out.push(col.df);
		});
		return out.filter(Boolean).slice(0, 3);
	}

	// ---- the box ------------------------------------------------------------------------------------

	function add_box(listview) {
		const $form = listview.page.page_form;
		if ($form.find(".at-search").length) return;
		const $box = $(`
			<div class="at-search">
				<span class="at-search-icon">${frappe.utils.icon("es-line-search", "sm")}</span>
				<span class="at-search-facet" hidden>
					<span class="at-search-facet-text"></span>
					<button class="at-search-clear" title="${__("Clear search")}">${frappe.utils.icon("es-small-close", "xs")}</button>
				</span>
				<input type="text" class="at-search-input" placeholder="${__("Cari...")}" autocomplete="off">
				<kbd class="at-search-kbd" title="${__("Tekan / untuk mencari")}">/</kbd>
				<div class="at-search-menu" hidden></div>
			</div>
		`);
		$box.insertBefore(listview.$filter_section);
		const $input = $box.find(".at-search-input");
		const $menu = $box.find(".at-search-menu");
		const state = { items: [], active: 0, records: [], token: 0 };

		const build = () => {
			const text = $input.val().trim();
			const lower = text.toLowerCase();
			const values = [];
			choice_fields(listview).forEach((f) =>
				f.options
					.filter((o) => o.toLowerCase().includes(lower) || __(o).toLowerCase().includes(lower))
					.forEach((o) => values.push({ kind: "value", field: f, value: o }))
			);
			// (the closest values first: the same, then those starting with it, then the shorter)
			const rank = (item) => {
				const v = __(item.value).toLowerCase();
				return [v === lower ? 0 : v.startsWith(lower) ? 1 : 2, v.length];
			};
			values.sort((x, y) => {
				const [a, b] = [rank(x), rank(y)];
				return a[0] - b[0] || a[1] - b[1];
			});
			state.items = [
				...state.records.map((doc) => ({ kind: "record", doc })),
				{ kind: "all" },
				...values.slice(0, VALUE_LIMIT),
				...search_fields(listview).map((field) => ({ kind: "field", field })),
			];
			return text;
		};

		const draw = () => {
			const text = build();
			if (!text) return $menu.attr("hidden", true).empty();
			const shown = shown_fields(listview);
			const line = (item, i) => {
				const on = i === state.active ? " at-on" : "";
				if (item.kind === "record") {
					const meta = shown
						.map((df) => item.doc[df.fieldname])
						.map((value, j) => (value == null || value === "" ? "" : frappe.format(value, shown[j], { inline: true }, item.doc)))
						.filter(Boolean)
						.map((html) => $(`<span>${html}</span>`).text())
						.join(" · ");
					return `<button class="at-search-option at-search-record${on}" data-i="${i}">
						<span class="at-search-record-id">${esc(item.doc.name)}</span>
						<span class="at-search-record-meta">${esc(meta)}</span>
					</button>`;
				}
				if (item.kind === "all")
					return `<button class="at-search-option${on}" data-i="${i}">${frappe.utils.icon("es-line-search", "xs")}
						<span>${__("Cari {0} di semua kolom", [`<b>"${esc(text)}"</b>`])}</span><span class="at-search-enter">Enter</span></button>`;
				if (item.kind === "value")
					return `<button class="at-search-option${on}" data-i="${i}"><span class="at-search-pad"></span>
						<span>${esc(item.field.label)}: <b>${esc(__(item.value))}</b></span></button>`;
				return `<button class="at-search-option${on}" data-i="${i}"><span class="at-search-pad"></span>
					<span><b>${esc(item.field.label)}</b>: ${esc(text)}</span></button>`;
			};
			const records = state.items.filter((item) => item.kind === "record").length;
			const values = state.items.filter((item) => item.kind === "value").length;
			let html = "";
			state.items.forEach((item, i) => {
				if (item.kind === "record" && i === 0) html += `<div class="at-search-group">${__("Dokumen")}</div>`;
				if (item.kind === "all" && records) html += `<div class="at-search-sep"></div>`;
				if (item.kind === "value" && i === records + 1) html += `<div class="at-search-group">${__("Nilai")}</div>`;
				if (item.kind === "field" && i === records + 1 + values) html += `<div class="at-search-group">${__("Cari per kolom")}</div>`;
				html += line(item, i);
			});
			$menu.html(html).removeAttr("hidden");
		};

		// the records matching, fetched as one types (the latest answer kept)
		const fetch_records = frappe.utils.debounce(async () => {
			const text = $input.val().trim();
			const token = ++state.token;
			if (!text) return;
			const records = await frappe.xcall("auto_trust.list_search.search_records", {
				doctype: listview.doctype,
				text,
				fields: search_fields(listview).map((f) => f.fieldname),
				show: shown_fields(listview).map((df) => df.fieldname),
				filters: listview.get_filters_for_args(),
			});
			if (token !== state.token || text !== $input.val().trim()) return;
			const was_all = state.items[state.active]?.kind === "all";
			state.records = records || [];
			build();
			if (was_all) state.active = state.items.findIndex((item) => item.kind === "all");
			draw();
		}, 200);

		const pick = (i) => {
			const item = state.items[i];
			const text = $input.val().trim();
			if (!item || !text) return;
			$input.val("");
			$menu.attr("hidden", true).empty();
			state.records = [];
			if (item.kind === "record") return frappe.set_route("Form", listview.doctype, item.doc.name);
			if (item.kind === "all") return apply(listview, { mode: "all", label: __("Semua kolom"), text });
			if (item.kind === "value")
				return apply(listview, { mode: "value", fieldname: item.field.fieldname, label: item.field.label, text: item.value });
			apply(listview, { mode: "field", fieldname: item.field.fieldname, label: item.field.label, text });
		};

		$input.on("input", () => {
			state.records = [];
			build();
			state.active = state.items.findIndex((item) => item.kind === "all");
			draw();
			fetch_records();
		});
		$input.on("keydown", (e) => {
			const n = state.items.length;
			const open = !$menu.is("[hidden]");
			if (e.key === "ArrowDown" && open) {
				e.preventDefault();
				state.active = (state.active + 1) % n;
				draw();
			} else if (e.key === "ArrowUp" && open) {
				e.preventDefault();
				state.active = (state.active - 1 + n) % n;
				draw();
			} else if (e.key === "Enter") {
				e.preventDefault();
				pick(state.active);
			} else if (e.key === "Escape") {
				$input.val("").trigger("blur");
				$menu.attr("hidden", true).empty();
			} else if (e.key === "Backspace" && !$input.val() && listview._at_search) {
				clear(listview);
			}
		});
		$menu.on("mousedown", ".at-search-option", (e) => {
			e.preventDefault();
			pick($(e.currentTarget).data("i"));
		});
		$input.on("blur", () => setTimeout(() => $menu.attr("hidden", true), 150));
		$box.find(".at-search-clear").on("click", (e) => {
			e.stopPropagation();
			clear(listview);
		});
		$box.on("click", (e) => !$(e.target).closest(".at-search-clear, .at-search-menu").length && $input.trigger("focus"));

		// the Filter button's × clears the search too
		listview.$filter_section.find(".filter-x-button").on("click", () => {
			if (listview._at_search) {
				listview._at_search = null;
				sync(listview);
				refresh(listview);
			}
		});
	}

	// ---- applying it --------------------------------------------------------------------------------

	const filter_of = (listview, search) =>
		search.mode === "value"
			? [listview.doctype, search.fieldname, "=", search.text]
			: [listview.doctype, search.fieldname, "like", `%${search.text}%`];

	async function apply(listview, search) {
		const previous = listview._at_search;
		listview._at_search = search;
		if (previous && previous.mode !== "all") await listview.filter_area.remove(previous.fieldname);
		if (search.mode === "all") {
			sync(listview);
			return refresh(listview);
		}
		if (search.mode === "value") await listview.filter_area.remove(search.fieldname);
		await listview.filter_area.add([filter_of(listview, search)]);
		sync(listview);
	}

	async function clear(listview) {
		const previous = listview._at_search;
		listview._at_search = null;
		sync(listview);
		if (!previous) return;
		if (previous.mode === "all") return refresh(listview);
		await listview.filter_area.remove(previous.fieldname);
	}

	function refresh(listview) {
		listview.start = 0;
		listview.last_args = null;
		return listview.refresh();
	}

	// the box shows the search while it applies (a column / value search gone when its filter was removed)
	function sync(listview) {
		const search = listview._at_search;
		if (search && search.mode !== "all") {
			const [, fieldname, condition, value] = filter_of(listview, search);
			const applied = listview.filter_area
				.get()
				.some((f) => f[1] === fieldname && f[2] === condition && String(f[3]) === String(value));
			if (!applied) listview._at_search = null;
		}
		const active = listview._at_search;
		const $box = listview.page.page_form.find(".at-search");
		$box.toggleClass("at-has-facet", Boolean(active));
		$box.find(".at-search-facet").attr("hidden", active ? null : true);
		$box.find(".at-search-facet-text").text(active ? `${active.label}: ${active.mode === "value" ? __(active.text) : active.text}` : "");
		$box.find(".at-search-input").attr("placeholder", active ? "" : __("Cari..."));
		listview.filter_area?.filter_list?.update_filter_button();
	}

	// (for list_favorites.js and list_filter_popover.js)
	auto_trust.list_search = {
		get: (listview) => listview._at_search || null,
		set: (listview, search) => {
			listview._at_search = search || null;
			listview.page?.page_form && sync(listview);
		},
		// a search in all columns: not one of the filters, counted beside them on the Filter button
		extra_count: (listview) => (listview._at_search?.mode === "all" ? 1 : 0),
	};

	// "/" on a list: the cursor in its search box
	$(document).on("keydown.at_search", (e) => {
		if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
		if ($(e.target).is("input, textarea, select, [contenteditable], [contenteditable] *")) return;
		const listview = window.cur_list;
		const $input = listview?.page?.page_form?.find(".at-search-input");
		if (!$input?.length || !$input.is(":visible")) return;
		e.preventDefault();
		$input.trigger("focus");
	});
})();
