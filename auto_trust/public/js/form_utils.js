// Form helpers shared across doctypes.
frappe.provide("auto_trust");

// Keep these fields visible when empty and read-only, where Frappe's "Hide Empty Read-only
// Fields" setting would otherwise drop them (submitted documents, system-filled status fields).
auto_trust.show_when_empty = function (frm, fieldnames) {
	let patched = false;
	for (const fieldname of fieldnames) {
		const field = frm.fields_dict[fieldname];
		if (!field || field._auto_trust_show_empty) continue;
		field._auto_trust_show_empty = true;
		patched = true;

		const get_status = field.get_status;
		field.get_status = function (explain) {
			const status = get_status.call(this, explain);
			if (status !== "None" || cint(this.df.hidden) || cint(this.df.hidden_due_to_dependency)) {
				return status;
			}
			// only undo the empty-value hiding, never a permission-based "None"
			const perm_status = frappe.perm.get_field_display_status(this.df, this.frm.doc, this.frm.perm);
			return perm_status === "Read" ? "Read" : status;
		};
		field.refresh();
	}
	// the form's sections were already sized up (layout.refresh runs before the refresh event): one
	// holding only these fields, e.g. Taxes and Charges (Tax Category, Tax Template, Shipping Rule) on
	// a submitted order, stayed hidden as empty until the next refresh
	if (patched) frm.layout?.refresh_sections();
};

// Odoo-style smart buttons: small buttons with a count at the right end of the form's tab bar, each
// opening the related documents. Call on every refresh with the form's current set (replaces the old).
//   buttons: [{ label, count, icon, click, first }]
//   menu:    one "Transaksi" dropdown holding them all, in the order given (the form's connections in the order
//            they began, form_smart_buttons.js), each with the day its first document was made
const SMART_BUTTONS_SHOWN = 4; // the rest go into a "+N" menu
auto_trust.set_smart_buttons = function (frm, buttons, { menu = false } = {}) {
	const $bar = frm.layout?.wrapper?.find(".form-tabs-list").first();
	if (!$bar?.length) return;
	$bar.find(".at-smart-buttons").remove();
	if (!buttons.length) return;

	// as the Connections tab shows them: "?" when too slow to count, at most 99+
	const format_count = (count) => (count === "?" ? "?" : cint(count) > 99 ? "99+" : cint(count));
	// before the form's own menus (set_tab_bar_menu), which stay at the very end
	const $group = $(`<div class="at-smart-buttons"></div>`);
	const $menus = $bar.children(".at-tab-menu");
	if ($menus.length) $group.insertBefore($menus.first());
	else $group.appendTo($bar);
	const menu_item = (button) =>
		$(`<a class="dropdown-item at-smart-button" href="#">
			<span class="at-smart-button-label">${frappe.utils.escape_html(__(button.label))}</span>
			${button.first ? `<span class="at-smart-button-first">${frappe.datetime.str_to_user(String(button.first).slice(0, 10))}</span>` : ""}
			<span class="at-smart-button-count">${format_count(button.count)}</span>
		</a>`).on("click", (e) => {
			e.preventDefault();
			button.click();
		});

	if (menu) {
		const total = buttons.reduce((sum, b) => sum + (b.count === "?" ? 0 : cint(b.count)), 0);
		const $menu = $(`<div class="dropdown">
			<button type="button" class="btn btn-default btn-sm at-smart-button" data-toggle="dropdown"
				aria-haspopup="true" aria-expanded="false">
				${frappe.utils.icon("list", "sm")}
				<span class="at-smart-button-label">${__("Transaksi")}</span>
				<span class="at-smart-button-count">${format_count(total)}</span>
				${frappe.utils.icon("down", "xs")}
			</button>
			<div class="dropdown-menu dropdown-menu-right at-smart-menu">
				<div class="at-smart-menu-head">${__("Urut dari transaksi pertama")}</div>
			</div>
		</div>`).appendTo($group);
		for (const button of buttons) menu_item(button).appendTo($menu.find(".dropdown-menu"));
		return;
	}

	for (const button of buttons.slice(0, SMART_BUTTONS_SHOWN)) {
		$(`<button type="button" class="btn btn-default btn-sm at-smart-button">
			${button.icon ? frappe.utils.icon(button.icon, "sm") : ""}
			<span class="at-smart-button-label">${frappe.utils.escape_html(__(button.label))}</span>
			<span class="at-smart-button-count">${format_count(button.count)}</span>
		</button>`)
			.on("click", button.click)
			.appendTo($group);
	}

	// the rest in a "+N" menu, so they never crowd out the tabs
	const rest = buttons.slice(SMART_BUTTONS_SHOWN);
	if (!rest.length) return;
	const $more = $(`<div class="dropdown">
		<button type="button" class="btn btn-default btn-sm at-smart-button" data-toggle="dropdown"
			aria-haspopup="true" aria-expanded="false" title="${__("More")}">+${rest.length}</button>
		<div class="dropdown-menu dropdown-menu-right"></div>
	</div>`).appendTo($group);
	for (const button of rest) menu_item(button).appendTo($more.find(".dropdown-menu"));
};

// A form's own dropdown at the right end of its tab bar, after the smart buttons (e.g. the Purchase Order's
// Handover Documents). Call on every refresh; no items removes it.
//   items: [{ label, click }]
auto_trust.set_tab_bar_menu = function (frm, key, { label, icon, items = [] }) {
	const $bar = frm.layout?.wrapper?.find(".form-tabs-list").first();
	if (!$bar?.length) return;
	$bar.children(`.at-tab-menu[data-key="${key}"]`).remove();
	if (!items.length) return;
	const $menu = $(`<div class="dropdown at-tab-menu" data-key="${frappe.utils.escape_html(key)}">
		<button type="button" class="btn btn-default btn-sm at-smart-button" data-toggle="dropdown"
			aria-haspopup="true" aria-expanded="false">
			${icon ? frappe.utils.icon(icon, "sm") : ""}
			<span class="at-smart-button-label">${frappe.utils.escape_html(label)}</span>
			${frappe.utils.icon("down", "xs")}
		</button>
		<div class="dropdown-menu dropdown-menu-right"></div>
	</div>`).appendTo($bar);
	for (const item of items) {
		$(`<a class="dropdown-item" href="#"></a>`)
			.text(item.label)
			.on("click", (e) => {
				e.preventDefault();
				item.click();
			})
			.appendTo($menu.find(".dropdown-menu"));
	}
};

// A form's own actions in its info panel (the top bar's sidebar button, form_sidebar_menu.js),
// e.g. the Purchase Order's Send Handover Docs by Email. Call on every refresh; no actions removes them.
//   actions: [{ label, icon, click }]
auto_trust.set_panel_actions = function (frm, key, actions = []) {
	const $sidebar = frm.sidebar?.sidebar;
	if (!$sidebar?.length) return;
	$sidebar.children(`.at-panel-actions[data-key="${key}"]`).remove();
	if (!actions.length) return;
	const $section = $(`<div class="sidebar-section at-panel-actions border-bottom" data-key="${frappe.utils.escape_html(key)}"></div>`);
	for (const action of actions) {
		$(`<a class="form-sidebar-items at-panel-action" href="#">
			<span class="form-sidebar-label">
				${frappe.utils.icon(action.icon || "es-line-arrow-up-right", "sm")}
				<span>${frappe.utils.escape_html(action.label)}</span>
			</span>
		</a>`)
			.on("click", (e) => {
				e.preventDefault();
				frm.sidebar.at_toggle?.(false);
				action.click();
			})
			.appendTo($section);
	}
	// under the record's name, above Links / Assign
	const $before = $sidebar.children(".user-actions, .form-assignments").first();
	if ($before.length) $section.insertBefore($before);
	else $section.prependTo($sidebar);
};

// A form column of switches (Check fields) as two columns side by side (user 2026-11-16, Salary Component): the
// shown ones split in half, the first half on the left, each label | switch pair lined up in its own column. Split
// again whenever one is shown or hidden (depends_on). Inline !important: the shared label column rules are very
// specific. The column gets 60% of its section (the other 40%) for the two pairs. fieldname: any switch of it.
auto_trust.switch_columns = function (frm, fieldname) {
	const form = $(frm.fields_dict[fieldname]?.wrapper).closest("form").get(0);
	if (!form) return;
	const wide = () => window.matchMedia("(min-width: 768px)").matches;
	const split = () => {
		const shown = [...form.children].filter((el) => el.classList.contains("frappe-control") && !el.classList.contains("hide-control"));
		if (!wide()) {
			form.classList.remove("at-switch-cols");
			form.style.removeProperty("grid-template-columns");
			const column = form.closest(".form-column");
			for (const c of column?.parentElement?.children || []) c.style.removeProperty("flex"), c.style.removeProperty("max-width");
			for (const el of shown) el.style.removeProperty("grid-column"), el.style.removeProperty("grid-row");
			return;
		}
		form.classList.add("at-switch-cols");
		// two pairs need the room: this column 60% of the section, the other 40%
		const column = form.closest(".form-column");
		const columns = column?.parentElement ? [...column.parentElement.children].filter((c) => c.classList.contains("form-column")) : [];
		if (columns.length === 2) {
			for (const c of columns) {
				const share = c === column ? "60%" : "40%";
				c.style.setProperty("flex", `0 0 ${share}`, "important");
				c.style.setProperty("max-width", share, "important");
			}
		}
		const half = Math.ceil(shown.length / 2);
		shown.forEach((el, i) => {
			el.dataset.atSwitchCol = i < half ? "1" : "2";
			el.style.setProperty("grid-column", i < half ? "1 / 3" : "4 / 6", "important");
			el.style.setProperty("grid-row", String((i % half) + 1), "important");
		});
		// each switch near its label (the longest label of its column, then the switch: user 2026-11-16, not far
		// apart), the right pair starting at the column's middle: label | switch | gap | label | switch | rest.
		// The labels measured at their own width first.
		const tracks = (w1, mid, w2) => `${w1} 40px ${mid} ${w2} 40px minmax(0, 1fr)`;
		form.style.setProperty("grid-template-columns", tracks("max-content", "0px", "max-content"), "important");
		const label_width = (col) =>
			Math.max(0, ...shown.filter((el) => el.dataset.atSwitchCol === col).map((el) => el.querySelector(".checkbox > label > .label-area")?.offsetWidth || 0));
		const width = form.clientWidth;
		if (!width) return; // on a tab not shown: measured when it is (resize)
		const w1 = label_width("1");
		const w2 = label_width("2");
		const gap = parseFloat(getComputedStyle(form).columnGap) || 12;
		const mid = Math.max(16, width / 2 - (w1 + gap + 40 + gap) - gap);
		form.style.setProperty("grid-template-columns", tracks(`${w1}px`, `${Math.floor(mid)}px`, `${w2}px`), "important");
	};
	split();
	if (form._at_switch_columns) return;
	form._at_switch_columns = true;
	new MutationObserver((records) => {
		if (records.some((r) => r.target.parentElement === form)) split();
	}).observe(form, { subtree: true, attributes: true, attributeFilter: ["class"] });
	// (a resize, or the tab shown: the form's width)
	new ResizeObserver(frappe.utils.debounce(split, 100)).observe(form);
};

// One label column for the whole form: label | input layouts size the label column per form column (the
// longest label in it), so each section's inputs start at a different x. Measure the longest label text
// across the form (also on a tab not shown) and share it (--at-label-width, used by the form's CSS) so every
// section, left and right column alike, lines up. per_tab: one column per tab instead (a long label on one tab,
// e.g. the Purchase Invoice's Payment Terms Template, does not narrow the inputs of another). Re-measured on refresh and on edits (fields shown / hidden by depends_on).
auto_trust.align_label_column = function (frm, { per_tab = false, sections = null, skip_checks = false } = {}) {
	const measure = () => {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const range = document.createRange();
		const context = (auto_trust._label_canvas ||= document.createElement("canvas")).getContext("2d");
		let widest = 0;
		// per_tab: the widest label of each tab (its own label column; the form's for what is on no tab)
		const per_tab_widths = per_tab ? new Map() : null;
		wrapper
			.querySelectorAll(
				".form-column > form > .frappe-control:not(.hide-control) :is(.control-label, .label-area)"
			)
			.forEach((label) => {
				if (!label.textContent.trim()) return;
				// totals in line with a table column (align_totals_under_column) have their own labels, on the right;
				// a table's label is above it, not in the label column
				if (label.closest(".form-section.at-totals-under")) return;
				if (label.closest(".frappe-control")?.dataset.fieldtype === "Table") return;
				// sections: only these sections' labels (fieldnames), the others keeping their own column
				if (sections && !sections.includes(label.closest(".form-section")?.dataset.fieldname)) return;
				// skip_checks: the checkboxes left out even when shown (settings worded as sentences, Company's "Book
				// Advance Payments in Separate Party Account", would squeeze every input; they wrap in the column)
				if (skip_checks && label.closest(".frappe-control")?.dataset.fieldtype === "Check") return;
				let width;
				if (label.offsetParent) {
					// the text's own width: the label box itself is stretched to the current column width
					range.selectNodeContents(label);
					width = range.getBoundingClientRect().width;
					// a label with a description's info icon (show_description_on_click): its text and the icon on one
					// line, not the column it is wrapped in now
					if (label.querySelector(":scope > .info-trigger")) {
						const text = [...label.childNodes]
							.filter((node) => node.nodeType === Node.TEXT_NODE)
							.map((node) => node.textContent)
							.join("")
							.trim();
						const style = getComputedStyle(label);
						context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
						const own = context.measureText(text).width + (parseFloat(style.letterSpacing) || 0) * text.length;
						width = Math.max(width, own + 24);
					}
				} else {
					// on a tab not shown or in a collapsed section (nothing to measure in the page): the text in the
					// label's font, so those share the column too. Not what is hidden otherwise (by CSS), nor
					// checkboxes (settings worded as sentences, e.g. Supplier's "Allow purchase invoice creation
					// without ...", which would stretch the column for every field).
					// (a checkbox with a description's info icon counts: a short label, its explanation behind the icon)
					if (label.closest(".frappe-control")?.dataset.fieldtype === "Check" && !label.querySelector(":scope > .info-trigger")) return;
					for (let el = label.parentElement; el && el !== wrapper; el = el.parentElement) {
						if (el.matches(".tab-pane, .section-body")) continue;
						if (getComputedStyle(el).display === "none") return;
					}
					// the label's own text (a checkbox's label also holds its description, in an info card)
					const text = [...label.childNodes]
						.filter((node) => node.nodeType === Node.TEXT_NODE)
						.map((node) => node.textContent)
						.join("")
						.trim();
					if (!text) return;
					const style = getComputedStyle(label);
					context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
					width = context.measureText(text).width + (parseFloat(style.letterSpacing) || 0) * text.length;
					// the description's info icon next to it
					if (label.querySelector(":scope > .info-trigger")) width += 18;
				}
				// + the " *" a mandatory field's label gets from ::after, which the range leaves out
				const asterisk = label.classList.contains("reqd") ? 12 : 0;
				widest = Math.max(widest, width + asterisk);
				const tab = per_tab_widths && label.closest(".tab-pane");
				if (tab) per_tab_widths.set(tab, Math.max(per_tab_widths.get(tab) || 0, width + asterisk));
			});
		if (widest) wrapper.style.setProperty("--at-label-width", `${Math.ceil(widest) + 2}px`);
		if (per_tab_widths) {
			for (const [tab, width] of per_tab_widths) tab.style.setProperty("--at-label-width", `${Math.ceil(width) + 2}px`);
		}
	};
	const schedule = () => {
		cancelAnimationFrame(frm._at_label_frame);
		frm._at_label_frame = requestAnimationFrame(measure);
	};

	schedule();
	// again once the totals sections are known (align_totals_under_column marks them after this measures)
	frm._at_label_schedule = schedule;
	if (!frm._at_label_column) {
		frm._at_label_column = true;
		$(frm.wrapper).on("dirty", schedule);
		// a tab shown for the first time (hidden labels measure 0)
		frm.layout?.wrapper?.on("shown.bs.tab click", ".form-tabs .nav-link", schedule);
	}
};

// Currency inputs formatted while typing (Rp 319.125.000 instead of 319125000 until the field is left), with
// the currency symbol shown in front. Frappe only formats on change (blur / Enter) and reads the grouped
// text back fine (its number parsing drops the group separators), so this is display only. Every Currency
// control gets it (see the ControlCurrency patch below); grid cells and other input-only controls get the
// formatting without the symbol, which would crowd them.
auto_trust.attach_live_currency = function (control) {
	if (!control?.$input || control.$input.data("at-live-currency")) return;
	control.$input.data("at-live-currency", true);

	if (!control.only_input && control.$wrapper) {
		const $box = control.$wrapper.addClass("at-live-currency").find(".control-input");
		// the symbol of the document's currency at the time (it can change, e.g. with the price list)
		const set_symbol = () => {
			const doc = control.doc || control.frm?.doc;
			const currency = frappe.meta.get_field_currency(control.df, doc);
			$box.attr("data-currency-symbol", get_currency_symbol(currency) || "");
		};
		set_symbol();
		control.$input.on("focus", set_symbol);
	}

	control.$input.on("input", (e) => {
		const input = e.target;
		const { group_sep, decimal_str, precision } = get_number_format_info(control.get_number_format());
		const text = input.value;
		const caret = input.selectionStart ?? text.length;
		const is_kept = (ch) => /\d/.test(ch) || (decimal_str && ch === decimal_str);
		// digits (and the decimal mark) before the caret: the caret goes back after as many
		const kept_before = [...text.slice(0, caret)].filter(is_kept).length;

		const negative = text.trim().startsWith("-");
		const at = decimal_str ? text.indexOf(decimal_str) : -1;
		let int_part = (at === -1 ? text : text.slice(0, at)).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
		const dec_part = at === -1 ? null : text.slice(at + 1).replace(/\D/g, "").slice(0, precision);
		int_part = int_part.replace(/\B(?=(\d{3})+(?!\d))/g, group_sep);
		const formatted =
			(negative ? "-" : "") + int_part + (dec_part === null || !precision ? "" : decimal_str + dec_part);
		if (formatted === text) return;

		input.value = formatted;
		let pos = 0;
		for (let seen = 0; pos < formatted.length && seen < kept_before; pos++) {
			if (is_kept(formatted[pos])) seen++;
		}
		input.setSelectionRange(pos, pos);
	});
};

// kept for callers naming fields of a form (or of a dialog's { fields_dict })
auto_trust.live_currency_input = function (frm, fieldnames) {
	for (const fieldname of fieldnames) auto_trust.attach_live_currency(frm.fields_dict[fieldname]);
};

(() => {
	const ControlCurrency = frappe.ui.form.ControlCurrency;
	if (!ControlCurrency || ControlCurrency.prototype._at_live_currency) return;
	ControlCurrency.prototype._at_live_currency = true;
	const make_input = ControlCurrency.prototype.make_input;
	ControlCurrency.prototype.make_input = function (...args) {
		const result = make_input.apply(this, args);
		auto_trust.attach_live_currency(this);
		return result;
	};
})();

// Checkboxes laid out side by side (each lays out its own label | box, see the CSS): the box sits right
// after its label, so a column of them with labels of different lengths doesn't line up. Measure the
// longest label text and share it (--at-check-pair-label, used by the form's CSS) so the boxes do.
auto_trust.align_checkbox_labels = function (frm, fieldnames) {
	requestAnimationFrame(() => {
		const wrapper = frm.layout?.wrapper?.get(0);
		if (!wrapper) return;
		const range = document.createRange();
		let widest = 0;
		for (const fieldname of fieldnames) {
			const label = frm.fields_dict[fieldname]?.$wrapper.get(0)?.querySelector(".label-area");
			if (!label?.offsetParent) continue;
			// the text's own width: the label box itself is stretched to the shared width
			range.selectNodeContents(label);
			widest = Math.max(widest, range.getBoundingClientRect().width);
		}
		if (widest) wrapper.style.setProperty("--at-check-pair-label", `${Math.ceil(widest) + 2}px`);
	});
};

// Delivery Note: BSTK, BSTSK, OKK over Is Return, right of Is Cartype Updated / Fully Paid.
// (Here rather than delivery_note.js, which is owned by root.)
frappe.ui.form.on("Delivery Note", {
	refresh(frm) {
		auto_trust.align_checkbox_labels(frm, ["bstk_bstsk_okk", "is_return"]);
	},
});

// Quick entry dialogs carry their doctype (data-quick-entry="Item Price"), so a form's CSS can style its
// quick entry too (forms have data-page-route; dialogs had nothing to tell them apart).
(() => {
	const QuickEntryForm = frappe.ui.form.QuickEntryForm;
	if (!QuickEntryForm || QuickEntryForm.prototype._at_mark_doctype) return;
	QuickEntryForm.prototype._at_mark_doctype = true;
	const render_dialog = QuickEntryForm.prototype.render_dialog;
	// No quick entry dialogs: "new" (list Add button, a Link's "Create a new ...", the Connections "+") opens the
	// full form for every doctype, as Item Price / Supplier were asked to. Only code that forces the dialog
	// (force) still gets it.
	QuickEntryForm.prototype.is_quick_entry = function () {
		return false;
	};
	QuickEntryForm.prototype.render_dialog = function (...args) {
		const result = render_dialog.apply(this, args);
		this.dialog?.$wrapper.attr("data-quick-entry", this.doctype);
		if (this.doctype === "Item Price" && this.dialog) at_item_price_uom(this.dialog);
		return result;
	};
})();

// Item Price quick entry: UOM = the item's Stock UOM. ERPNext only fetches it when Item Code is picked, so an
// Item Price made from the Item (Item Code already filled) opened with an empty UOM; picking another item in
// the dialog takes that item's. (The full form: item_price.js.)
function at_item_price_uom(dialog) {
	const set_uom = async (overwrite) => {
		const item = dialog.get_value("item_code");
		if (!item || (!overwrite && dialog.get_value("uom"))) return;
		const { message } = await frappe.db.get_value("Item", item, "stock_uom");
		if (message?.stock_uom) dialog.set_value("uom", message.stock_uom);
	};
	set_uom(false);
	const df = dialog.fields_dict.item_code?.df;
	if (!df) return;
	const onchange = df.onchange;
	df.onchange = function (...args) {
		onchange?.apply(this, args);
		set_uom(true);
	};
}

// Text / Long Text inputs (e.g. Item Price > Note) half of Frappe's 300px, so a mostly empty note doesn't
// take half the screen; still resizable by hand. Small Text keeps its 150px (it sets its own height after).
(() => {
	const ControlText = frappe.ui.form.ControlText;
	if (!ControlText || ControlText.prototype._at_half_height) return;
	ControlText.prototype._at_half_height = true;
	const make_input = ControlText.prototype.make_input;
	ControlText.prototype.make_input = function (...args) {
		const result = make_input.apply(this, args);
		this.$input?.css({ height: "150px" });
		return result;
	};
})();

// Link fetches (fetch_from, e.g. Item Price > UOM from Item Code) in dialogs / quick entries: Frappe's Link
// control calls the dialog's set_value detached (`const layout_set_value = this.layout?.set_value`), so it
// runs without `this` and throws ("reading 'fields_dict'"); the fetched fields stayed empty. Bind it to its
// dialog. after_set_value then refreshes the form's fields, but a dialog has no form.
(() => {
	const FieldGroup = frappe.ui.FieldGroup;
	if (FieldGroup && !FieldGroup.prototype._at_bound_set_value) {
		FieldGroup.prototype._at_bound_set_value = true;
		const make = FieldGroup.prototype.make;
		FieldGroup.prototype.make = function (...args) {
			this.set_value = this.set_value.bind(this);
			return make.apply(this, args);
		};
	}
	const ControlLink = frappe.ui.form.ControlLink;
	if (ControlLink && !ControlLink.prototype._at_dialog_safe) {
		ControlLink.prototype._at_dialog_safe = true;
		const after_set_value = ControlLink.prototype.after_set_value;
		ControlLink.prototype.after_set_value = function (...args) {
			if (!this.frm) return;
			return after_set_value.apply(this, args);
		};
	}
})();

// Warehouse, Cost Center and Receipts operation (Deliver To) of a purchase's Auto Trust Branch ({} without
// one): Request for Quotation / Purchase Order
auto_trust.branch_defaults = async function (frm) {
	if (!frm.doc.operating_unit) return {};
	const { message } = await frappe.db.get_value("Branch", frm.doc.operating_unit, ["warehouse", "cost_center"]);
	const branch = message || {};
	if (branch.warehouse) {
		const op = await frappe.db.get_value(
			"Operation Type",
			{ warehouse: branch.warehouse, operation: "Receipts", disabled: 0 },
			"name"
		);
		branch.receipts = op.message?.name;
	}
	return branch;
};

// Request for Quotation / Purchase Order > Other Information: every field shown, also empty on a submitted one
auto_trust.OTHER_INFO_FIELDS = [
	"scheduled_date", "deliver_to", "already_receipt", "receipt_date", "po_already_valid", "valid_date",
	"payment_date", "purchase_representative", "purchase_team", "billing_status", "payment_terms_template",
	"approval_date",
];

// Totals under a table, in line with one of its columns (e.g. Total / Grand Total under the Rate column):
// every field of the given sections stacked on the right, each value box as wide as that column and ending
// where it ends, its label on the left. The column is measured (its width follows the table and the screen),
// again when the table is resized. layout: [{ grid: "items", column: "rate", sections: ["sb_last_purchase"] }];
// raise_beside_footer: the first section's first total on the row of the table's Add row buttons;
// block: the sections as one block (no headings, dividers or gaps between them)
auto_trust.align_totals_under_column = function (frm, layout) {
	const wrapper = frm.layout?.wrapper?.get(0);
	if (!wrapper) return;
	// the width the longest amount of these sections needs (its text, its box's padding and border)
	const widest_value = (sections) => {
		const values = sections.flatMap((fieldname) => [
			...wrapper.querySelectorAll(`.form-section[data-fieldname="${fieldname}"] .frappe-control:not(.hide-control) .control-value`),
		]).filter((el) => el.offsetParent && el.textContent.trim());
		return Math.ceil(Math.max(0, ...values.map((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			const style = getComputedStyle(el);
			const edges = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((sum, key) => sum + parseFloat(style[key] || 0), 0);
			return range.getBoundingClientRect().width + edges + 1;
		})));
	};
	const measure = () => {
		for (const { grid, column, sections, raise_beside_footer, block } of layout) {
			// a block over several sections: one block, as wide as the widest label of them all; the sections
			// shown marked first / last (the block's rounded ends, see the CSS)
			if (block) {
				const shown = sections
					.map((fieldname) => wrapper.querySelector(`.form-section[data-fieldname="${fieldname}"]`))
					.filter((section) => section?.offsetParent);
				const labels = shown.flatMap((section) => [...section.querySelectorAll(".frappe-control .control-label")].filter((l) => l.offsetParent));
				const widest = Math.ceil(Math.max(0, ...labels.map((l) => l.getBoundingClientRect().width)));
				shown.forEach((section, i) => {
					section.style.setProperty("--at-total-label", `${widest}px`);
					section.classList.toggle("at-totals-block-first", i === 0);
					section.classList.toggle("at-totals-block-last", i === shown.length - 1);
				});
			}
			const cell = wrapper.querySelector(
				`.frappe-control[data-fieldname="${grid}"] .grid-heading-row [data-fieldname="${column}"]`
			);
			if (!cell?.offsetParent) continue;
			const col = cell.getBoundingClientRect();
			// the boxes as wide as the column, or as the longest amount when wider (a bold Grand Total of hundreds
			// of millions at 1280): the same width for all, their labels moved left with them, nothing cut
			const width = Math.max(Math.round(col.width), widest_value(sections));
			for (const fieldname of sections) {
				const section = wrapper.querySelector(`.form-section[data-fieldname="${fieldname}"]`);
				if (!section) continue;
				section.classList.add("at-totals-under");
				section.classList.toggle("at-totals-block", !!block);
				const form = [...section.querySelectorAll(".form-column > form")].find((f) => f.offsetParent);
				if (!form) continue;

				section.style.setProperty("--at-total-width", `${width}px`);
				section.style.setProperty(
					"--at-total-right",
					`${Math.max(0, Math.round(form.getBoundingClientRect().right - col.right))}px`
				);
				// the section right under the table: its first total up on the row of the table's Add row
				// buttons (left), instead of below them; none while those are hidden (submitted document)
				if (fieldname === sections[0] && raise_beside_footer) {
					const footer = cell.closest(".frappe-control")?.querySelector(".grid-footer");
					const box = [...section.querySelectorAll(".frappe-control .control-input-wrapper")].find(
						(el) => el.offsetParent
					);
					const shift = parseFloat(section.style.getPropertyValue("--at-total-shift")) || 0;
					const raise = footer?.offsetParent && box ? box.getBoundingClientRect().top + shift - footer.getBoundingClientRect().top : 0;
					section.style.setProperty("--at-total-shift", `${Math.max(0, Math.round(raise))}px`);
					// one divider under the table and its total, not one each
					section.previousElementSibling?.classList.toggle("at-totals-raised-over", raise > 0);
				}
				// a checkbox goes on the first row, at the start of the first column (see the CSS)
				const body = section.querySelector(".section-body").getBoundingClientRect();
				const first = form.getBoundingClientRect();
				section.style.setProperty("--at-check-top", `${Math.round(first.top - body.top)}px`);
				section.style.setProperty("--at-check-left", `${Math.round(first.left - body.left)}px`);
			}
		}
		// the shared label column without these sections' labels (see align_label_column)
		frm._at_label_schedule?.();
	};
	const schedule = () => {
		cancelAnimationFrame(frm._at_totals_frame);
		frm._at_totals_frame = requestAnimationFrame(measure);
	};
	schedule();
	frm._at_totals_observed ||= new Set();
	// the table, and the sections themselves: one shown only later (e.g. once the order has a total) is
	// measured when it appears
	const nodes = layout.flatMap(({ grid, sections }) => [
		frm.fields_dict[grid]?.wrapper,
		...sections.map((fieldname) => wrapper.querySelector(`.form-section[data-fieldname="${fieldname}"]`)),
	]);
	for (const el of nodes) {
		const node = el?.get ? el.get(0) : el;
		if (!node || frm._at_totals_observed.has(node)) continue;
		frm._at_totals_observed.add(node);
		new ResizeObserver(schedule).observe(node);
		// an amount changed (the boxes as wide as the longest) or a label renamed (PPN 11%, PPh 23 2%): again
		if (node.classList?.contains("form-section")) {
			new MutationObserver(schedule).observe(node, { subtree: true, childList: true, characterData: true });
		}
	}
};

// Other Information > Scheduled Date: the earliest Handover Date of the items (also set on save, see
// set_scheduled_date in purchase_order.py)
auto_trust.set_scheduled_date = function (frm) {
	const dates = (frm.doc.items || []).map((row) => row.handover_datetime).filter(Boolean).sort();
	const value = dates[0] || null;
	if ((frm.doc.scheduled_date || null) !== value) frm.set_value("scheduled_date", value);
};

// Request for Quotation / Purchase Order > Taxes and Charges and the totals under it: shown also empty on a
// submitted one (without taxes the whole section was hidden)
auto_trust.PURCHASE_TAX_FIELDS = [
	"tax_category", "taxes_and_charges", "shipping_rule", "taxes", "total_taxes_and_charges", "grand_total",
	"rounding_adjustment", "rounded_total", "advance_paid",
];

// Request for Quotation / Purchase Order header: every field shown also empty on a submitted one, so the
// layout stays the same (an empty Vendor Reference etc. disappeared on submit)
// the purchase items' Item Code by its code alone ("SRV-SERVIS-10K", not ERPNext's "SRV-SERVIS-10K: Servis
// Berkala 10.000 km"): the name has its own Description column next to it
auto_trust.CODE_ONLY_ITEMS = ["Request for Quotation Item", "Purchase Order Item", "Quotation Item", "Sales Order Item", "Sales Invoice Item"];
(() => {
	const item_formatter = frappe.form.link_formatters["Item"];
	frappe.form.link_formatters["Item"] = function (value, doc, df) {
		if (auto_trust.CODE_ONLY_ITEMS.includes(doc?.doctype)) return value;
		return item_formatter ? item_formatter(value, doc, df) : value;
	};
})();

// the purchase items' grid (Request for Quotation / Purchase Order), its values as short as they read: the handover's
// day (its time is when the line was made, not planned), the cost center without the company's abbreviation, a
// car's description without its plate, the rate in whole rupiahs (the full values in the row's form)
auto_trust.purchase_grid_formatters = function (frm, child_doctype, rate_field) {
	const docfield = (fieldname) => frappe.meta.get_docfield(child_doctype, fieldname, frm.doc.name);
	const handover = docfield("handover_datetime");
	if (handover) handover.formatter = (value) => (value ? frappe.datetime.str_to_user(String(value).slice(0, 10)) : "");
	const cost_center = docfield("cost_center");
	if (cost_center) cost_center.formatter = (value) => frappe.utils.escape_html(String(value || "").replace(/ - [^-]+$/, ""));
	auto_trust.description_without_code(frm, child_doctype);
	auto_trust.whole_rupiah_columns(frm, child_doctype, [rate_field]);
};

// an items grid's amounts in whole rupiahs, right-aligned (the full values in the row's form); without_symbol: the
// number alone (its header says the currency)
auto_trust.whole_rupiah_columns = function (frm, child_doctype, fieldnames, { without_symbol = false } = {}) {
	for (const fieldname of fieldnames) {
		const df = frappe.meta.get_docfield(child_doctype, fieldname, frm.doc.name);
		if (df) df.formatter = (value, df, options, doc) =>
			`<div style="text-align: right">${
				without_symbol
					? format_number(value || 0, null, 0)
					: format_currency(value || 0, doc?.currency || frappe.defaults.get_default("currency"), 0)
			}</div>`;
	}
};

// the selling items' grid (Quotation / Sales Order / Sales Invoice) as the purchase one: the Item Code alone, its
// description beside it without the plate; Rate, Disc. (% or Rp, sales_discount.js) and Amount as numbers, whole
// rupiahs without "Rp" (Auto Trust sells in Rupiah only): one look across the row
auto_trust.sales_grid_formatters = function (frm, child_doctype) {
	auto_trust.description_without_code(frm, child_doctype);
	auto_trust.whole_rupiah_columns(frm, child_doctype, ["price_list_rate", "amount"], { without_symbol: true });
	const discount = frappe.meta.get_docfield(child_doctype, "discount_value", frm.doc.name);
	if (discount && auto_trust.discount_formatter) discount.formatter = auto_trust.discount_formatter;
};

// an items grid's Description without the Item Code it starts with (a car's plate), the Item Code beside it
auto_trust.description_without_code = function (frm, child_doctype) {
	const description = frappe.meta.get_docfield(child_doctype, "description", frm.doc.name);
	if (description) description.formatter = (value, df, options, doc) => {
		const text = frappe.utils.html2text(value || "").trim();
		const code = doc?.item_code || "";
		return frappe.utils.escape_html(code && text.startsWith(`${code} `) ? text.slice(code.length + 1) : text);
	};
};

// a list's Items column without the car's plate (its own column beside it), the whole text on hover
auto_trust.item_description_formatter = function (value, df, doc) {
	let text = value || "";
	if (doc.license_plate && text.startsWith(doc.license_plate)) text = text.slice(doc.license_plate.length).trim();
	return `<span title="${frappe.utils.escape_html(value || "")}">${frappe.utils.escape_html(text)}</span>`;
};

// Every form (user, 2026-10-28): no "(IDR)" after the labels of amounts in the company's currency (Auto Trust works in
// Rupiah; ERPNext adds the code to every amount and table column). Another currency still gets its code ("(USD)").
(() => {
	const Form = frappe.ui.form.Form;
	if (!Form || Form.prototype._at_no_company_currency_label) return;
	Form.prototype._at_no_company_currency_label = true;
	const set_currency_labels = Form.prototype.set_currency_labels;
	Form.prototype.set_currency_labels = function (fields, currency, parentfield) {
		const company_currency =
			(this.doc?.company && erpnext?.get_currency?.(this.doc.company)) || frappe.defaults.get_default("currency");
		if (currency && currency === company_currency) return;
		return set_currency_labels.apply(this, arguments);
	};
})();

// a Purchase Type as a coloured pill in the lists (RFQ, PO, PI): the same colour for the same type everywhere; in an
// element (the list reads a formatter's HTML with jQuery)
auto_trust.PURCHASE_TYPE_COLORS = { Acquisition: "purple", Repair: "blue", GA: "gray" };
auto_trust.purchase_type_formatter = (value) =>
	value
		? `<span class="indicator-pill ${auto_trust.PURCHASE_TYPE_COLORS[value] || "gray"}">${frappe.utils.escape_html(__(value))}</span>`
		: `<span class="text-muted">–</span>`;

auto_trust.PURCHASE_HEADER_FIELDS = [
	"purchase_type", "request_for_quotation", "purchase_vendor", "supplier", "vendor_address", "supplier_address", "vendor_reference",
	"operating_unit", "schedule_date", "appraiser", "tnt", "unit_kinto", "planned_unit_handover",
	"planned_ssk_handover", "stnk_owner", "seller_name", "seller_id_no", "seller_phone", "seller_address",
];

// Masters kept by Auto Trust (module Auto Trust) shown within the module they serve: its sidebar and breadcrumb, also
// when opened straight from a link (Frappe keeps a sidebar only of the doctype's own app, so these fell back to the
// Auto Trust one). {doctype: workspace sidebar}
auto_trust.MASTER_SIDEBARS = {
	"Purchase Type": "Buying",
	"Purchase Team": "Buying",
	"Purchase Commission Rate": "Buying",
	"Incentive Rate": "Buying",
	"Sales Type": "Selling",
	"Sales Channel": "Selling",
};
auto_trust.BUYING_DOCTYPES = Object.keys(auto_trust.MASTER_SIDEBARS).filter((d) => auto_trust.MASTER_SIDEBARS[d] === "Buying");
(() => {
	for (const [doctype, sidebar] of Object.entries(auto_trust.MASTER_SIDEBARS)) frappe.breadcrumbs.preferred[doctype] = sidebar;
	const Sidebar = frappe.ui.Sidebar;
	if (!Sidebar || Sidebar.prototype._at_buying_masters) return;
	Sidebar.prototype._at_buying_masters = true;
	const resolve_sidebar = Sidebar.prototype.resolve_sidebar;
	Sidebar.prototype.resolve_sidebar = function (entity, module) {
		const sidebar = auto_trust.MASTER_SIDEBARS[entity];
		if (sidebar && frappe.boot.workspace_sidebar_item?.[sidebar.toLowerCase()]) {
			this.preferred_sidebars = [sidebar];
			return sidebar;
		}
		return resolve_sidebar.call(this, entity, module);
	};
})();

// Fields shown also when empty and read-only (Frappe hides those, e.g. a fetched Supplier NPWP not set, or every
// empty field of a submitted document): a header keeps its rows. Hidden ones and those whose depends_on is false
// stay hidden.
auto_trust.keep_empty_fields = function (frm, fieldnames) {
	for (const fieldname of fieldnames) {
		const control = frm.fields_dict[fieldname];
		if (!control?.get_status || control._at_keep_empty) continue;
		control._at_keep_empty = true;
		const get_status = control.get_status.bind(control);
		control.get_status = (explain) => {
			const status = get_status(explain);
			const hidden = control.df.hidden || control.df.hidden_due_to_dependency;
			return status === "None" && !hidden ? "Read" : status;
		};
	}
};

// Fields always shown / always hidden whatever the doctype's own script toggles (e.g. ERPNext hides Company on a
// one-company site and shows Supplier Name when it differs from the supplier's ID): { fieldname: true | false }.
// Shown: editable on a draft (unless read-only), read-only once submitted.
auto_trust.force_display = function (frm, fields) {
	for (const [fieldname, shown] of Object.entries(fields)) {
		const control = frm.fields_dict[fieldname];
		if (!control?.get_status || control._at_forced) continue;
		control._at_forced = true;
		const get_status = control.get_status.bind(control);
		control.get_status = (explain) => {
			if (!shown) return "None";
			const status = get_status(explain);
			if (status !== "None") return status;
			return frm.doc.docstatus === 0 && !control.df.read_only ? "Write" : "Read";
		};
	}
};
