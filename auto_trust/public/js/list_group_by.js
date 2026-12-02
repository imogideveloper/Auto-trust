// Hierarchical Group By for list views, as Odoo's: records grouped by one or more fields, each level nested in
// the one above, every group its value (its field's name only on hover), record count and the subtotals of the
// list's number columns (under those columns), opened with a click. On every doctype's list view.
//
// The "Group By" button opens a menu of the list's fields: a click adds the field as the next level, again takes
// it off (its place shown on it); its × (as the Filter button's, while grouped) removes every level. A date's
// line has an arrow opening its parts under it: Year, Month, Week (ISO) and Day (open by itself when one is in
// use). The levels in use: in the menu (their places) and the button's tooltip; no strip of chips above the list.
//
// The fields offered can be set per doctype through frappe.listview_settings:
//   group_by_levels: {
//       fields:    fieldnames offered for grouping (a date field offered by its parts)
//       sum_field: optional Currency field summed per group, shown beside the count when it is not a column
//       not_summed: optional number columns left without a subtotal (a count of its own, as "10 / 96")
//       labels:    optional { level: (value) => label } for a group's value
//   }
// (false turns the button off). Without it: the doctype's Link and Select fields, the Check fields shown in the
// list or as standard filters, Status and those list / filter fields first; and its dates (those shown in the
// list or as filters, else its first one).
// A level is a field, or a date field by part: "<field>:year" (2026), ":quarter" ("2026-Q4"), ":month"
// ("2026-10", shown Oktober 2026), ":week" ("2026-W42") or by day ("<field>" for a Date, "<field>:day" for a
// Datetime). Date groups come newest first. The chosen levels are kept in the user's list settings. Groups and
// their records are fetched when a group is opened (see list_group_by.py), always within the list's filters.
(() => {
	const ListView = frappe.views.ListView;
	if (!ListView || ListView.prototype._auto_trust_group_by) return;
	ListView.prototype._auto_trust_group_by = true;
	frappe.provide("auto_trust");

	const MAX_LEVELS = 4;
	const RECORD_LIMIT = 500;
	const SETTINGS_KEY = "auto_trust_group_by";
	const DATE_TYPES = ["Date", "Datetime"];
	const NUMBER_TYPES = ["Currency", "Float", "Int"];
	// (the server also groups by "quarter"; not offered)
	const PARTS = ["year", "month", "week", "day"];
	const PART_LABELS = { year: "Year", quarter: "Quarter", month: "Month", week: "Week", day: "Day" };
	const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
	const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

	const render = ListView.prototype.render;
	ListView.prototype.render = function () {
		const config = get_config(this);
		if (!config || this.view !== "List") return render.call(this);

		add_button(this, config);
		const levels = get_levels(this, config);
		this.$frappe_list.toggleClass("at-grouped", levels.length > 0);
		if (!levels.length) return render.call(this);
		render_groups(this, config, levels);
	};

	// ---- configuration ----------------------------------------------------------------------------

	function get_config(listview) {
		if (listview._at_group_by_config === undefined) {
			const configured = listview.settings?.group_by_levels;
			listview._at_group_by_config =
				configured === undefined ? get_default_config(listview.meta) : configured ? { ...configured } : null;
		}
		return listview._at_group_by_config;
	}

	function get_default_config(meta) {
		if (!meta || meta.is_virtual) return null;
		const shown = (df) => df.in_list_view || df.in_standard_filter;
		const rank = (df) => (df.fieldname === "status" ? 0 : shown(df) ? 1 : 2);
		const usable = (df) => !df.hidden && !df.is_virtual && !cint(df.permlevel);
		const fields = meta.fields
			.filter(
				(df) =>
					usable(df) &&
					!["naming_series", "amended_from"].includes(df.fieldname) &&
					(["Link", "Select"].includes(df.fieldtype) || (df.fieldtype === "Check" && shown(df)))
			)
			// sort is stable: within a rank the fields keep their form order
			.sort((a, b) => rank(a) - rank(b))
			.map((df) => df.fieldname);
		// its dates: those shown in the list or as filters, else its first one (after Status)
		const dates = meta.fields.filter((df) => usable(df) && DATE_TYPES.includes(df.fieldtype));
		const offered = (dates.filter(shown).length ? dates.filter(shown) : dates.slice(0, 1)).map((df) => df.fieldname);
		fields.splice(fields[0] === "status" ? 1 : 0, 0, ...offered);
		return fields.length ? { fields } : null;
	}

	const docfield = (listview, fieldname) =>
		frappe.meta.get_docfield(listview.doctype, fieldname) ||
		(["creation", "modified"].includes(fieldname) ? { fieldname, fieldtype: "Datetime" } : null);
	const is_date = (listview, fieldname) => DATE_TYPES.includes(docfield(listview, fieldname)?.fieldtype);

	// a level's key: the field, or the date field by part (by day: the field itself for a Date)
	function level_key(listview, fieldname, part) {
		if (!part) return fieldname;
		if (part === "day") return docfield(listview, fieldname)?.fieldtype === "Datetime" ? `${fieldname}:day` : fieldname;
		return `${fieldname}:${part}`;
	}

	// a level's field and part (a Date field alone is by day)
	function split_level(listview, level) {
		const [fieldname, part] = String(level).split(":");
		return { fieldname, part: part || (is_date(listview, fieldname) ? "day" : null) };
	}

	// the level keys a list offers
	function allowed_levels(listview, config) {
		return config.fields.flatMap((fieldname) =>
			is_date(listview, fieldname) ? PARTS.map((part) => level_key(listview, fieldname, part)) : [fieldname]
		);
	}

	function get_levels(listview, config) {
		// an unset key comes back as {}
		const levels = frappe.get_user_settings(listview.doctype, SETTINGS_KEY);
		const allowed = allowed_levels(listview, config);
		return Array.isArray(levels) ? levels.filter((level) => allowed.includes(level)) : [];
	}

	function set_levels(listview, levels) {
		listview._at_expanded = new Set();
		return frappe.model.user_settings.save(listview.doctype, SETTINGS_KEY, levels).then(() => {
			// the list skips a refresh with the same arguments as one in the last 3s (see no_change)
			listview.last_args = null;
			return listview.refresh();
		});
	}

	// (for list_favorites.js: a favorite keeps and brings back the levels)
	auto_trust.list_group_by = {
		get_levels: (listview) => (get_config(listview) ? get_levels(listview, get_config(listview)) : []),
		set_levels: (listview, levels) => (get_config(listview) ? set_levels(listview, levels || []) : Promise.resolve()),
	};

	// a level taken off, or added as the last one
	function toggle_level(listview, config, level) {
		const levels = get_levels(listview, config);
		if (levels.includes(level)) return set_levels(listview, levels.filter((l) => l !== level));
		if (levels.length >= MAX_LEVELS) {
			frappe.show_alert({ message: __("Up to {0} levels", [MAX_LEVELS]), indicator: "orange" });
			return Promise.resolve();
		}
		return set_levels(listview, [...levels, level]);
	}

	const field_label = (listview, fieldname) => __(frappe.meta.get_label(listview.doctype, fieldname));
	function label_of(listview, level) {
		const { fieldname, part } = split_level(listview, level);
		const label = field_label(listview, fieldname);
		return part ? `${label}: ${__(PART_LABELS[part])}` : label;
	}

	// ---- the records of a group -------------------------------------------------------------------

	// the week (ISO) of "2026-W42": its Monday and Sunday
	function week_range(text) {
		const [year, week] = String(text).split("-W").map(cint);
		const start = moment().isoWeekYear(year).isoWeek(week).startOf("isoWeek");
		return [start, start.clone().add(6, "days")];
	}

	// its value, or the range of its year / quarter / month / week / day
	function group_filter(listview, level, value) {
		const doctype = listview.doctype;
		const { fieldname, part } = split_level(listview, level);
		if (value === null || value === undefined || value === "") return [[doctype, fieldname, "is", "not set"]];
		if (!part) return [[doctype, fieldname, "=", value]];
		const text = String(value);
		let from, to;
		if (part === "year") [from, to] = [`${text}-01-01`, `${text}-12-31`];
		else if (part === "quarter") {
			const first = moment(`${text.slice(0, 4)}-01-01`).quarter(cint(text.slice(-1)));
			[from, to] = [first.startOf("quarter").format("YYYY-MM-DD"), first.endOf("quarter").format("YYYY-MM-DD")];
		}
		// (moment, not frappe.datetime.month_end: that one takes no date, it is the current month's end)
		else if (part === "month") [from, to] = [`${text}-01`, moment(`${text}-01`).endOf("month").format("YYYY-MM-DD")];
		else if (part === "week") [from, to] = week_range(text).map((day) => day.format("YYYY-MM-DD"));
		else [from, to] = [text.slice(0, 10), text.slice(0, 10)];
		const datetime = docfield(listview, fieldname)?.fieldtype === "Datetime";
		return [
			[doctype, fieldname, ">=", datetime ? `${from} 00:00:00` : from],
			[doctype, fieldname, "<=", datetime ? `${to} 23:59:59.999999` : to],
		];
	}

	function group_value_label(listview, config, level, value) {
		if (value === null || value === undefined || value === "") return __("Not Set");
		if (config.labels?.[level]) return config.labels[level](value);
		const { fieldname, part } = split_level(listview, level);
		const text = String(value);
		if (part === "year") return text;
		if (part === "quarter") return `${text.slice(-2)} ${text.slice(0, 4)}`;
		if (part === "month") {
			const [year, month] = text.split("-");
			return MONTHS[cint(month) - 1] ? `${MONTHS[cint(month) - 1]} ${year}` : text;
		}
		if (part === "week") {
			const [start, end] = week_range(text);
			const day = (d, year) => `${d.date()} ${MONTHS_SHORT[d.month()]}${year ? ` ${d.year()}` : ""}`;
			return `W${cint(text.split("-W")[1])} · ${day(start, start.year() !== end.year())} – ${day(end, true)}`;
		}
		if (part === "day") return frappe.datetime.str_to_user(text.slice(0, 10));
		const df = docfield(listview, fieldname) || {};
		if (df.fieldtype === "Check") return value ? __("Yes") : __("No");
		if (df.fieldtype === "Select") return __(value);
		return text;
	}

	// ---- toolbar: the Group By button and its menu --------------------------------------------------

	function add_button(listview, config) {
		let $group = listview.$filter_section.find(".at-group-by");
		if (!$group.length) {
			// (as Frappe's Filter button: the button and its × in one group, the × removing every level)
			$group = $(`
				<div class="at-group-by">
					<div class="btn-group">
						<button class="btn btn-default btn-sm at-group-by-button">
							<span class="button-icon">${frappe.utils.icon("es-line-bullet-list", "sm")}</span>
							<span class="button-label hidden-xs"></span>
						</button>
						<button class="btn btn-default btn-sm at-group-by-x" title="${__("Remove grouping")}">
							<span class="button-icon">${frappe.utils.icon("es-small-close")}</span>
						</button>
					</div>
				</div>
			`);
			const $filter = listview.$filter_section.find(".filter-selector");
			$filter.length ? $group.insertAfter($filter) : $group.prependTo(listview.$filter_section);
			$group.find(".at-group-by-button").on("click", (e) => {
				e.stopPropagation();
				toggle_menu(listview, config);
			});
			$group.find(".at-group-by-x").on("click", (e) => {
				e.stopPropagation();
				close_menu(listview);
				if (get_levels(listview, config).length) set_levels(listview, []);
			});
		}

		const levels = get_levels(listview, config);
		// (the count apart: on a narrower screen the button is its icon (and count) only, its label in its tooltip;
		// auto_trust.bundle.css)
		$group
			.find(".button-label")
			.html(
				`<span class="at-group-by-text">${__("Group By")}</span>` +
					(levels.length ? `<span class="at-group-by-count"> (${levels.length})</span>` : "")
			);
		$group
			.find(".at-group-by-button")
			.toggleClass("at-active", levels.length > 0)
			.attr("title", levels.length ? levels.map((level) => label_of(listview, level)).join(" › ") : __("Group By"));
		// (its × only while grouped: nothing to remove otherwise, and its room kept for the filters)
		$group.find(".at-group-by-x").toggle(levels.length > 0);
		if (listview._at_menu_open) render_menu(listview, config);
	}

	function toggle_menu(listview, config) {
		const $group = listview.$filter_section.find(".at-group-by");
		if ($group.find(".at-gb-menu").length) return close_menu(listview);
		listview._at_menu_open = true;
		render_menu(listview, config);
		// closed by a click outside it or Escape
		setTimeout(() => {
			$(document).on("click.at_gb", (e) => {
				if (!$(e.target).closest(".at-gb-menu").length) close_menu(listview);
			});
			$(document).on("keydown.at_gb", (e) => e.key === "Escape" && close_menu(listview));
		});
	}

	function close_menu(listview) {
		listview._at_menu_open = false;
		listview.$filter_section.find(".at-gb-menu").remove();
		$(document).off("click.at_gb keydown.at_gb");
	}

	// the menu: each field a line (a click adds / takes it off); a date's line opens (its arrow) its parts under it;
	// a level in use shows its place (1, 2, ...)
	function render_menu(listview, config) {
		const $group = listview.$filter_section.find(".at-group-by");
		const levels = get_levels(listview, config);
		listview._at_open_dates ||= new Set();
		const place = (level) => {
			const i = levels.indexOf(level);
			return i < 0 ? "" : `<span class="at-gb-place">${i + 1}</span>`;
		};
		const esc = frappe.utils.escape_html;
		const items = config.fields
			.map((fieldname) => {
				if (!is_date(listview, fieldname)) {
					return `<button class="at-gb-item${levels.includes(fieldname) ? " at-on" : ""}" data-level="${esc(fieldname)}">
						<span class="at-gb-label">${esc(field_label(listview, fieldname))}</span>${place(fieldname)}
					</button>`;
				}
				const part_levels = PARTS.map((part) => level_key(listview, fieldname, part));
				const in_use = part_levels.some((level) => levels.includes(level));
				const open = in_use || listview._at_open_dates.has(fieldname);
				const parts = PARTS.map((part, i) => {
					const level = part_levels[i];
					return `<button class="at-gb-item at-gb-part${levels.includes(level) ? " at-on" : ""}" data-level="${esc(level)}">
						<span class="at-gb-label">${__(PART_LABELS[part])}</span>${place(level)}
					</button>`;
				}).join("");
				return `<button class="at-gb-item at-gb-date${open ? " at-open" : ""}${in_use ? " at-on" : ""}" data-date="${esc(fieldname)}">
						<span class="at-gb-label">${esc(field_label(listview, fieldname))}</span>
						<span class="at-gb-arrow">${frappe.utils.icon("es-line-right-chevron", "sm")}</span>
					</button>
					<div class="at-gb-parts"${open ? "" : " hidden"}>${parts}</div>`;
			})
			.join("");
		const $menu = $(`
			<div class="at-gb-menu">
				<div class="at-gb-head">${__("Group By")}</div>
				<div class="at-gb-items">${items}</div>
				${levels.length ? `<button class="at-gb-clear">${__("Remove grouping")}</button>` : ""}
			</div>
		`);
		$menu.on("click", "[data-level]", (e) => {
			e.stopPropagation();
			toggle_level(listview, config, $(e.currentTarget).attr("data-level"));
		});
		// a date's arrow line: its parts shown / hidden
		$menu.on("click", "[data-date]", (e) => {
			e.stopPropagation();
			const fieldname = $(e.currentTarget).attr("data-date");
			const $parts = $(e.currentTarget).next(".at-gb-parts");
			const open = $parts.prop("hidden");
			$parts.prop("hidden", !open);
			$(e.currentTarget).toggleClass("at-open", open);
			open ? listview._at_open_dates.add(fieldname) : listview._at_open_dates.delete(fieldname);
		});
		$menu.on("click", ".at-gb-clear", (e) => {
			e.stopPropagation();
			close_menu(listview);
			set_levels(listview, []);
		});
		$group.find(".at-gb-menu").remove();
		$group.append($menu);
	}

	// ---- rendering ------------------------------------------------------------------------------

	// the list's number columns that add up (each group's subtotal under it): not a balance, a rate, a price or a
	// percentage (a day's balance summed over a month means nothing)
	const NOT_SUMMED = /balance|rate|price|percent/i;
	function sum_columns(listview) {
		return (listview.columns || [])
			.filter((col) => col.type === "Field" && NUMBER_TYPES.includes(col.df?.fieldtype) && !NOT_SUMMED.test(col.df.fieldname)
				&& !(listview.settings?.group_by_levels?.not_summed || []).includes(col.df.fieldname))
			.map((col) => col.df);
	}

	function render_groups(listview, config, levels) {
		listview.$result.find(".list-row-container").remove();
		listview.parent.page.main.parent().addClass("list-view");
		listview.render_header();

		// groups opened before a refresh (same levels) are opened again
		const key = JSON.stringify(levels);
		if (listview._at_levels_key !== key) listview._at_expanded = new Set();
		listview._at_levels_key = key;
		listview._at_expanded ||= new Set();

		// the subtotals kept under their columns as the list resizes
		if (!listview._at_resize) {
			listview._at_resize = new ResizeObserver(frappe.utils.debounce(() => place_sums(listview), 60));
			listview._at_resize.observe(listview.$result.get(0));
			// (and once the columns are sized to their content: list_fit_columns.js)
			listview.$result.on("at-list-fit", () => place_sums(listview));
		}

		const token = (listview._at_token = {});
		load_groups(listview, config, levels, [], null, token);
	}

	// the groups of the next level inside the group at `parent` (a list of values, [] for the top)
	async function load_groups(listview, config, levels, parent, $after, token) {
		const level = parent.length;
		const field = levels[level];
		const columns = sum_columns(listview);
		const { message: groups = [] } = await frappe.call({
			method: "auto_trust.list_group_by.get_groups",
			args: {
				doctype: listview.doctype,
				field,
				filters: listview.get_filters_for_args(),
				// (a search in all columns: list_search.js)
				or_filters: listview.get_args().or_filters || null,
				parents: parent.map((value, i) => [levels[i], value]),
				sum_field: config.sum_field || null,
				sum_fields: columns.map((df) => df.fieldname),
			},
		});
		if (token !== listview._at_token) return; // a newer render took over

		const esc = frappe.utils.escape_html;
		// sum_field beside the count only when it is not one of the columns (else under its column, as the others)
		const inline_total = config.sum_field && !columns.some((df) => df.fieldname === config.sum_field);
		const rows = groups.map((group) => {
			const path = [...parent, group.value];
			const sums = columns
				.map((df) => {
					const total = flt(group.totals?.[df.fieldname]);
					return `<span class="at-group-sum" data-fieldname="${esc(df.fieldname)}">${total ? esc(sum_label(df, total)) : ""}</span>`;
				})
				.join("");
			const $row = $(`
				<div class="list-row-container at-group-row" data-at-level="${level}">
					<div class="at-group" style="--at-level: ${level}">
						<span class="at-group-head">
							<span class="at-group-caret">${frappe.utils.icon("es-line-right-chevron", "sm")}</span>
							<span class="at-group-value" title="${esc(label_of(listview, field))}">${esc(group_value_label(listview, config, field, group.value))}</span>
							<span class="at-group-count">${group.count}</span>
							${inline_total ? `<span class="at-group-total">${esc(format_currency(group.total, frappe.defaults.get_default("currency")))}</span>` : ""}
						</span>
						${sums}
					</div>
				</div>
			`);
			$row.attr("data-at-parent", JSON.stringify(parent)).attr("data-at-path", JSON.stringify(path));
			$row.data("at-path", path).data("at-count", group.count);
			$row.find(".at-group").on("click", () => toggle_group(listview, config, levels, $row));
			return $row;
		});

		if ($after) $after.after(rows);
		else listview.$result.append(rows);
		place_sums(listview);

		if (!groups.length && !parent.length) {
			listview.$result.append(
				`<div class="list-row-container at-group-empty text-muted">${__("No records")}</div>`
			);
		}

		// reopen what was open before
		for (const $row of rows) {
			if (listview._at_expanded.has($row.attr("data-at-path"))) {
				await toggle_group(listview, config, levels, $row, true);
			}
		}
	}

	// a subtotal: whole rupiah for a Currency, without its symbol (the column's header names it; a group's sum is
	// longer than a row's and would run into the next column)
	function sum_label(df, total) {
		return format_number(df.fieldtype === "Currency" ? Math.round(total) : total, null, df.fieldtype === "Float" ? 2 : 0);
	}

	// each subtotal under its column's header (as drawn: its CSS order and width), hidden with a hidden column
	function place_sums(listview) {
		const $head = listview.$result.find(".list-row-head");
		if (!$head.length) return;
		const head_cols = {};
		$head.find(".list-row-col[data-fieldname]").each((_, el) => {
			const rect = el.getBoundingClientRect();
			if (rect.width) head_cols[el.dataset.fieldname] = rect;
		});
		listview.$result.find(".at-group").each((_, group) => {
			const row = group.getBoundingClientRect();
			if (!row.width) return; // a closed group's rows are not drawn
			let first = Infinity;
			$(group)
				.find(".at-group-sum")
				.each((_, sum) => {
					const col = head_cols[sum.dataset.fieldname];
					if (!col) return void (sum.style.display = "none");
					Object.assign(sum.style, { display: "", left: `${col.left - row.left}px`, width: `${col.width}px` });
					// (still wider than its column: a size smaller, so it stays clear of the next one)
					sum.classList.toggle("at-group-sum-tight", false);
					if (sum.scrollWidth > sum.clientWidth + 1) sum.classList.add("at-group-sum-tight");
					sum.title = sum.textContent.trim();
					if (sum.textContent.trim()) first = Math.min(first, col.left - row.left);
				});
			// (the group's name keeps clear of the first subtotal)
			const head = group.querySelector(".at-group-head");
			if (head) head.style.maxWidth = Number.isFinite(first) ? `${first - (head.getBoundingClientRect().left - row.left) - 12}px` : "";
		});
	}

	async function toggle_group(listview, config, levels, $row, force_open = false) {
		const path_key = $row.attr("data-at-path");
		const open = force_open || !$row.hasClass("at-open");

		if (!open) {
			$row.removeClass("at-open");
			listview._at_expanded.delete(path_key);
			descendants(listview, $row.data("at-path")).hide();
			return;
		}

		$row.addClass("at-open");
		listview._at_expanded.add(path_key);
		if ($row.data("at-loaded")) {
			show_children(listview, $row);
			place_sums(listview);
			return;
		}

		$row.data("at-loaded", true).addClass("at-loading");
		const path = $row.data("at-path");
		try {
			if (path.length < levels.length) {
				await load_groups(listview, config, levels, path, $row, listview._at_token);
			} else {
				await load_records(listview, levels, $row);
			}
		} finally {
			$row.removeClass("at-loading");
		}
	}

	// everything under the group at path (all depths)
	function descendants(listview, path) {
		return listview.$result.find(".list-row-container[data-at-parent]").filter((_, el) => {
			const parent = JSON.parse(el.getAttribute("data-at-parent"));
			return parent.length >= path.length && path.every((value, i) => parent[i] === value);
		});
	}

	// the group's own rows, plus the rows of its sub-groups that are still open
	function show_children(listview, $row) {
		const path_key = $row.attr("data-at-path");
		listview.$result
			.find(".list-row-container[data-at-parent]")
			.filter((_, el) => el.getAttribute("data-at-parent") === path_key)
			.each((_, el) => {
				const $child = $(el).show();
				if ($child.hasClass("at-group-row") && $child.hasClass("at-open")) show_children(listview, $child);
			});
	}

	async function load_records(listview, levels, $row) {
		const path = $row.data("at-path");
		const group_filters = path.flatMap((value, i) => group_filter(listview, levels[i], value));
		const r = await frappe.call({
			method: listview.method,
			args: {
				...listview.get_args(),
				filters: [...listview.get_filters_for_args(), ...group_filters],
				start: 0,
				page_length: RECORD_LIMIT,
			},
		});

		let data = r.message || {};
		Object.assign(frappe.boot.user_info, data.user_info);
		delete data.user_info;
		data = Array.isArray(data) ? data : frappe.utils.dict(data.keys, data.values);

		// keep them in listview.data so that selecting rows (bulk actions) works as usual
		const known = new Set((listview.data || []).map((d) => d.name));
		listview.data = [...(listview.data || []), ...data.filter((d) => !known.has(d.name))];

		const parent_key = JSON.stringify(path);
		const rows = data.map((doc) => $(listview.get_list_row_html(doc)).attr("data-at-parent", parent_key));
		if ($row.data("at-count") > data.length) {
			rows.push(
				$(`<div class="list-row-container at-group-more text-muted">${__(
					"Showing the first {0} of {1} records; filter the list to see the rest.",
					[data.length, $row.data("at-count")]
				)}</div>`).attr("data-at-parent", parent_key)
			);
		}
		$row.after(rows);
		listview.apply_column_widths();
	}
})();
