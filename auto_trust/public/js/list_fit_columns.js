// List views, every doctype (user 2026-12-02: "semua list view rapi sama dengan otoexpert", "jangan terlalu mepet",
// "gamau ada data elipsis"): otoexpert's rule for its lists, measured here instead of written per doctype -
//   - each column as wide as its longest value (its head or any row shown) plus room, 8px between columns;
//   - the room left shared by the text columns (name, branch, item...) in proportion to their widths (flex-grow =
//     width); the ID, numbers, dates and the status keep their own width;
//   - more than the screen holds: the list fits the screen, not a sideways scroll - the widest text columns give way
//     first and their long values wrap onto a second line, never cut with "..." (none narrower than its longest
//     word); only a list that still doesn't fit scrolls sideways.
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

	// each column's widest cell, measured in one of the measure modes (list_fit_columns.css)
	function measure(root, rows, mode, fixed) {
		root.classList.add(mode);
		const widths = [];
		for (const row of rows) {
			cells(row).forEach((cell, i) => {
				const width = cell.getBoundingClientRect().width;
				if (width) widths[i] = Math.max(widths[i] || MIN, Math.ceil(width));
				if (fixed && is_fixed(cell)) fixed.add(i);
			});
		}
		root.classList.remove(mode);
		return widths;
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
		const widths = measure(root, rows, "at-fit-measure", fixed); // one line each
		const words = measure(root, rows, "at-fit-measure-min"); // the longest word each

		const pad = (i) => (i ? GAP : 0);
		const final = widths.map((w, i) => Math.min(w || MIN, MAX) + pad(i));
		root.classList.add("at-fit");
		apply(rows, final, fixed);

		// more than the screen holds: the widest text columns give way first, down to their longest word (the value
		// wraps); then the room between columns narrows (down to 4px); only then does the list scroll sideways
		// (a data row can be wider than the head: its right side - comments, time - counts too)
		const excess = container.scrollWidth - container.clientWidth;
		if (excess > 0) {
			const floor = final.map((w, i) => Math.min(w, Math.max(MIN, words[i] || 0) + pad(i)));
			const text = final.map((w, i) => i).filter((i) => !fixed.has(i) && final[i] > floor[i]);
			let cap = Math.max(...text.map((i) => final[i]), 0);
			const freed = (c) => text.reduce((sum, i) => sum + Math.max(0, final[i] - Math.max(c, floor[i])), 0);
			while (cap > 0 && freed(cap) < excess) cap -= 2;
			text.forEach((i) => (final[i] = Math.max(Math.min(final[i], cap), floor[i])));
			apply(rows, final, fixed, true);

			const left = container.scrollWidth - container.clientWidth;
			const spaced = final.map((w, i) => i).filter((i) => i && final[i]);
			if (left > 0 && spaced.length) {
				const cut = Math.min(GAP - 4, Math.ceil(left / spaced.length));
				spaced.forEach((i) => (final[i] -= cut));
				apply(rows, final, fixed, true);
			}
		}
		listview.$result.trigger("at-list-fit");
	}
})();
