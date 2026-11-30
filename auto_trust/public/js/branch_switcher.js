// The branch a user works in (user 2026-11-11), always at the top right: at the right edge of every page's header
// (list, form, report...), on the desk's home in its top bar before the notifications: "Cabang: <branch>". HO /
// Administrator and a user of several branches pick it (or "Semua Cabang"); a user of one branch sees theirs, no
// menu. Picked: their new transactions are of it (the Branch field filled in) and a transaction list opens filtered
// on it (a filter they can clear). Kept per user (branch_access.py set_active_branch); frappe.boot.at_branch.
(() => {
	const ctx = () => frappe.boot?.at_branch;
	const esc = (s) => frappe.utils.escape_html(s || "");
	const short = (name) => (name || "").replace(/^Toyota Trust /, "");

	function current() {
		const c = ctx();
		const b = c.branches.find((x) => x.name === c.active);
		return b ? `${short(b.name)}` : __("Semua Cabang");
	}

	function can_pick() {
		const c = ctx();
		return c.see_all || c.branches.length > 1;
	}

	function make_chip(text) {
		const chip = document.createElement("button");
		chip.className = "btn-reset at-branch-chip";
		chip.title = __("Cabang yang sedang dikerjakan");
		chip.innerHTML = `${frappe.utils.icon("map-pin", "sm")}<span class="at-branch-chip-label">${esc(text)}</span>${
			can_pick() ? frappe.utils.icon("chevron-down", "xs") : ""
		}`;
		if (can_pick()) chip.addEventListener("click", (e) => toggle_menu(e, chip));
		return chip;
	}

	function place(host, before) {
		const text = __("Cabang: {0}", [current()]);
		let chip = host.querySelector(":scope > .at-branch-chip");
		if (chip) {
			const label = chip.querySelector(".at-branch-chip-label");
			if (label.textContent !== text) label.textContent = text;
			return;
		}
		chip = make_chip(text);
		before ? host.insertBefore(chip, before) : host.appendChild(chip);
	}

	// every page's header (list, form, report, workspace...): last in its actions, so at the page's right edge
	// whatever buttons the page has (the same place on every page)
	function render() {
		if (!ctx()) return;
		document.querySelectorAll(".page-head .page-actions").forEach((actions) => {
			place(actions, null);
			const chip = actions.querySelector(":scope > .at-branch-chip");
			if (chip !== actions.lastElementChild) actions.appendChild(chip);
		});
	}

	// the desk's home (its app icons) has no page header: in its top bar, before the notifications
	function render_navbar() {
		const bell = document.querySelector("header.desktop-navbar .desktop-notifications");
		if (!bell || !ctx()) return;
		place(bell.parentElement, bell);
	}

	function toggle_menu(e, item) {
		e.preventDefault();
		e.stopPropagation();
		const open = document.querySelector(".at-branch-menu");
		if (open) return open.remove();
		const c = ctx();
		const rows = [];
		if (c.see_all || c.branches.length > 1) rows.push({ name: "", label: __("Semua Cabang"), code: "" });
		c.branches.forEach((b) => rows.push({ name: b.name, label: short(b.name), code: b.code || "" }));
		const menu = document.createElement("div");
		menu.className = "at-branch-menu";
		// (each a switch: on for the branch worked in)
		menu.innerHTML = rows
			.map(
				(r) => `<a class="at-branch-option ${r.name === (c.active || "") ? "active" : ""}" data-branch="${esc(r.name)}">
					<span class="at-branch-code">${esc(r.code)}</span><span class="at-branch-name">${esc(r.label)}</span>
					<span class="at-branch-switch" aria-hidden="true"></span></a>`
			)
			.join("");
		const box = item.getBoundingClientRect();
		const width = Math.max(box.width, 260);
		// (kept inside the window: the top bar's chip sits near its right edge)
		const left = Math.min(box.left, window.innerWidth - width - 8);
		Object.assign(menu.style, { top: `${box.bottom + 4}px`, left: `${Math.max(8, left)}px`, minWidth: `${width}px` });
		document.body.appendChild(menu);
		menu.addEventListener("click", (ev) => {
			const opt = ev.target.closest(".at-branch-option");
			if (!opt) return;
			const branch = opt.dataset.branch || null;
			menu.remove();
			frappe.xcall("auto_trust.branch_access.set_active_branch", { branch }).then(() => {
				frappe.show_alert({ message: __("Bekerja di {0}", [branch ? short(branch) : __("Semua Cabang")]), indicator: "blue" });
				// (lists, forms and the new documents' defaults follow: the page again)
				setTimeout(() => window.location.reload(), 300);
			});
		});
		setTimeout(() => document.addEventListener("click", function close(ev) {
			if (!menu.contains(ev.target)) {
				menu.remove();
				document.removeEventListener("click", close);
			}
		}), 0);
	}

	// the pages are drawn again as the route changes: put the chip back each time
	let queued = false;
	new MutationObserver(() => {
		if (queued) return;
		queued = true;
		requestAnimationFrame(() => {
			queued = false;
			if (ctx()) {
				render();
				render_navbar();
			}
		});
	}).observe(document.documentElement, { childList: true, subtree: true });

	// a new transaction of the branch worked in
	$(document).on("form-refresh", (e, frm) => {
		const c = ctx();
		const field = c?.fields?.[frm?.doctype];
		if (!field || !c.active || !frm.is_new() || frm.doc[field] || !frm.fields_dict[field]) return;
		frm.set_value(field, c.active);
	});

	// a transaction list opened filtered on the branch worked in (once per list; a filter the user can clear)
	const ListView = frappe.views?.ListView;
	if (ListView && !ListView.prototype._at_branch_filter) {
		ListView.prototype._at_branch_filter = true;
		const before_refresh = ListView.prototype.before_refresh;
		ListView.prototype.before_refresh = function (...args) {
			return Promise.resolve(before_refresh.apply(this, args)).then(() => {
				const c = ctx();
				const field = c?.fields?.[this.doctype];
				if (this._at_branch_done || !field || !c.active || !this.filter_area) return;
				this._at_branch_done = true;
				if (new URLSearchParams(window.location.search).has(field)) return;
				if ((this.filter_area.get() || []).some((f) => f[1] === field)) return;
				if (!frappe.meta.has_field(this.doctype, field)) return;
				return this.filter_area.add([[this.doctype, field, "=", c.active]]);
			});
		};
	}
})();
