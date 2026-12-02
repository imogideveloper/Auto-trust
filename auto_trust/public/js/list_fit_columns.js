// List views, every doctype (user 2026-12-02: "semua list view rapi sama dengan otoexpert", "jangan terlalu mepet",
// "gamau ada data elipsis"): otoexpert's rule for its lists, measured here instead of written per doctype -
//   - each column as wide as its longest value (its head or any row shown) plus room, 8px between columns;
//   - the room left shared by the text columns (name, branch, item...) in proportion to their widths (flex-grow =
//     width); the ID, numbers, dates and the status keep their own width;
//   - more than the screen holds: the list fits the screen, not a sideways scroll - first a head wider than its
//     values wraps onto two lines, then the room between columns narrows, then the widest text values wrap (never
//     cut with "...", none narrower than its longest word); only a list that still doesn't fit scrolls sideways.
// Measured again whenever rows are drawn (a page, a filter, a Group By group opened) and whenever the list's width
// changes (window, sidebar). Desktop only (>= 768px), the List view only (not Report / Kanban / Image), and not a
// doctype whose listview_settings say fit_columns: false.
// Loaded outside auto_trust.bundle.js (hooks: app_include_js) so a site picks it up without a build.
(() => {
	const ListView = frappe.views && frappe.views.ListView;
	if (!ListView || ListView.prototype._at_fit_columns) return;
	ListView.prototype._at_fit_columns = true;

	const MAX = 420; // px: the widest a column gets (a longer value wraps)
	const MIN = 48; // px: an empty column
	const GAP = 16; // px: room after a column's longest value, besides the 8px margin
	const PROPS = ["flex", "min-width", "max-width", "width"];

	const render_list = ListView.prototype.render_list;
	ListView.prototype.render_list = function () {
		const out = render_list.apply(this, arguments);
		watch(this);
		schedule(this);
		return out;
	};

	// rows drawn later (Group By groups opened, a list script redrawing a row), or the list's width changed
	function watch(listview) {
		const root = listview.$result && listview.$result.get(0);
		if (!root || listview._at_fit_observer) return;
		listview._at_fit_observer = new MutationObserver((mutations) => {
			const added = mutations.some((m) =>
				[...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches(".list-row, .list-row-container, .list-row-head") || n.querySelector?.(".list-row")))
			);
			if (added) schedule(listview);
		});
		listview._at_fit_observer.observe(root, { childList: true, subtree: true });

		const container = root.closest(".result-container") || root;
		let last = 0;
		listview._at_fit_resize = new ResizeObserver(() => {
			const width = container.clientWidth;
			if (width && Math.abs(width - last) > 1) {
				last = width;
				schedule(listview);
			}
		});
		listview._at_fit_resize.observe(container);
	}

	function schedule(listview) {
		cancelAnimationFrame(listview._at_fit_frame);
		listview._at_fit_frame = requestAnimationFrame(() => {
			try {
				fit(listview);
			} catch (e) {
				console.error(e); // a measure gone wrong leaves Frappe's widths, not a broken list
			}
		});
	}

	// a column that keeps its width: a number (right-aligned), the status, a date
	function is_fixed(cell) {
		if (cell.classList.contains("text-right") || cell.querySelector(".indicator-pill, .indicator")) return true;
		const text = cell.textContent.trim();
		return /^\d{2}-\d{2}-\d{4}/.test(text) || /^(Rp\s?)?-?[\d.,]+$/.test(text);
	}

	const cells = (row) => [...row.querySelectorAll(":scope > .level-left > .list-row-col")];

	// (tight = no room left to share: nothing grows, so a row with more on its right - comments, time - stays
	// aligned with the head)
	function apply(rows, final, fixed, tight) {
		for (const row of rows) {
			cells(row).forEach((cell, i) => {
				const width = final[i];
				cell.style.setProperty("flex", `${tight || fixed.has(i) ? 0 : width} 0 ${width}px`, "important");
				cell.style.setProperty("min-width", `${width}px`, "important");
				cell.style.setProperty("max-width", "none", "important");
			});
		}
	}

	// each column's widest head and widest value, measured in one of the measure modes (list_fit_columns.css)
	function measure(root, rows, mode, fixed) {
		root.classList.add(mode);
		const head = [];
		const value = [];
		for (const row of rows) {
			const into = row.classList.contains("list-row-head") ? head : value;
			cells(row).forEach((cell, i) => {
				const width = cell.getBoundingClientRect().width;
				if (width) into[i] = Math.max(into[i] || 0, Math.ceil(width));
				if (fixed && into === value && is_fixed(cell)) fixed.add(i);
			});
		}
		root.classList.remove(mode);
		return { head, value };
	}

	// columns in `which` brought down toward `floor`, each by its share of what they can give, until `excess` is
	// made up (or they're all at their floor)
	function give(final, floor, which, excess) {
		const room = which.map((i) => Math.max(0, final[i] - floor[i]));
		const total = room.reduce((a, b) => a + b, 0);
		if (!total) return;
		const share = Math.min(1, excess / total);
		which.forEach((i, k) => (final[i] -= Math.ceil(room[k] * share)));
	}

	function fit(listview) {
		const root = listview.$result && listview.$result.get(0);
		if (!root || window.innerWidth < 768 || !root.offsetParent) return;
		if (listview.view_name && listview.view_name !== "List") return;
		if ((listview.settings || {}).fit_columns === false) return;
		const rows = [...root.querySelectorAll(".list-row-head, .list-row-container > .list-row")];
		if (!rows.length) return;
		const container = root.closest(".result-container") || root;
		if (!container.clientWidth) return;

		// natural widths: Frappe's, the doctype's CSS and our last widths off while measuring
		root.classList.remove("at-fit");
		rows.forEach((row) => cells(row).forEach((cell) => PROPS.forEach((p) => cell.style.removeProperty(p))));
		const fixed = new Set([0]); // (the ID / subject)
		const line = measure(root, rows, "at-fit-measure", fixed); // each on one line
		const word = measure(root, rows, "at-fit-measure-min"); // each down to its longest word
		const n = Math.max(line.head.length, line.value.length);
		const all = [...Array(n).keys()].filter((i) => line.head[i] || line.value[i]);

		const pad = (i) => (i ? GAP : 0);
		const final = [];
		for (let i = 0; i < n; i++) final[i] = Math.max(MIN, Math.min(Math.max(line.head[i] || 0, line.value[i] || 0), MAX)) + pad(i);
		root.classList.add("at-fit");
		apply(rows, final, fixed);

		// more than the screen holds - the list fits the screen, in this order, each step only as far as needed
		// (a data row can be wider than the head: its right side - comments, time - counts too):
		const over = () => container.scrollWidth - container.clientWidth;
		if (over() > 0) {
			// 1. a head wider than its values wraps onto two lines ("Sales / Person"); the values stay whole
			const by_head = all.filter((i) => i);
			const values_floor = final.map((w, i) =>
				Math.min(w, Math.max(MIN, line.value[i] || 0, word.head[i] || 0) + pad(i))
			);
			give(final, values_floor, by_head, over());
			apply(rows, final, fixed, true);
		}
		if (over() > 0) {
			// 2. the room between columns narrows (down to 4px)
			const spaced = all.filter((i) => i);
			const cut = Math.min(GAP - 4, Math.ceil(over() / Math.max(spaced.length, 1)));
			spaced.forEach((i) => (final[i] -= cut));
			apply(rows, final, fixed, true);
		}
		if (over() > 0) {
			// 3. the widest text values wrap (name, item), never below their longest word - not cut with "..."
			const text = all.filter((i) => !fixed.has(i));
			const words_floor = final.map((w, i) =>
				Math.min(w, Math.max(MIN - 4, word.value[i] || 0, word.head[i] || 0) + 4)
			);
			let cap = Math.max(0, ...text.map((i) => final[i]));
			const freed = (c) => text.reduce((sum, i) => sum + Math.max(0, final[i] - Math.max(c, words_floor[i])), 0);
			const need = over();
			while (cap > 0 && freed(cap) < need) cap -= 2;
			text.forEach((i) => (final[i] = Math.max(Math.min(final[i], cap), words_floor[i])));
			apply(rows, final, fixed, true);
		}
		// 4. still too wide: the list scrolls sideways
		listview.$result.trigger("at-list-fit");
	}
})();
