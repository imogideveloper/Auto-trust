// Aset Tetap: the company's fixed assets in one view (server: auto_trust/asset_overview.py). The book value first,
// as the share of the cost still standing; what needs someone's action beside it; the depreciation month by month
// (booked solid, to come outlined); the value per category and per location; the assets themselves. One branch at
// a time through the location switch. Opened from the Assets sidebar's Dashboard (sidebar.SIDEBAR_RELINKS).
frappe.pages["asset-overview"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __("Aset Tetap"), single_column: true });
	page.set_primary_action(__("Aset Baru"), () => frappe.new_doc("Asset"), "add");
	page.add_inner_button(__("Catat Perbaikan"), () => frappe.new_doc("Asset Repair"));
	page.add_inner_button(__("Pindah Aset"), () => frappe.new_doc("Asset Movement", { purpose: "Transfer" }));
	wrapper.overview = new AssetOverview(page);
};

frappe.pages["asset-overview"].on_page_show = function (wrapper) {
	wrapper.overview?.load();
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// Rupiah the Indonesian way: "Rp 2,42 M" (miliar), "Rp 15,2 jt"; the whole amount on hover
function rupiah_short(value) {
	const v = Math.abs(flt(value));
	const sign = value < 0 ? "−" : "";
	const num = (n, d) => n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
	if (v >= 1e9) return `${sign}Rp ${num(v / 1e9, 2)} M`;
	if (v >= 1e6) return `${sign}Rp ${num(v / 1e6, 1)} jt`;
	if (v >= 1e3) return `${sign}Rp ${num(v / 1e3, 0)} rb`;
	return `${sign}Rp ${num(v, 0)}`;
}
const rupiah = (value) => format_currency(value, "IDR", 0);
// a table's amount: the whole number, its currency in the column's head (comparable down the column)
const whole = (value) => Math.round(flt(value)).toLocaleString("id-ID");
// months as years and months ("17 thn 2 bln")
function life_left(months) {
	const m = Math.max(Math.round(months), 0);
	const years = Math.floor(m / 12);
	const rest = m % 12;
	if (!years) return __("{0} bln", [rest]);
	return rest ? __("{0} thn {1} bln", [years, rest]) : __("{0} thn", [years]);
}
const CHEVRON = `<svg class="ato-chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const esc = (text) => frappe.utils.escape_html(text == null ? "" : String(text));
const day = (date) => (date ? frappe.datetime.str_to_user(String(date).slice(0, 10)) : "");
const short_location = (name) => esc(name);

class AssetOverview {
	constructor(page) {
		this.page = page;
		this.location = null;
		this.$root = $('<div class="ato"></div>').appendTo(page.main);
		this.$root.on("click", "[data-location]", (e) => {
			this.location = $(e.currentTarget).attr("data-location") || null;
			this.load();
		});
		this.schedules = {};
		this.$root.on("click", "[data-open]", (e) => {
			e.stopPropagation();
			const [doctype, name] = $(e.currentTarget).attr("data-open").split("::");
			frappe.set_route("Form", doctype, name);
		});
		// a month of the chart: its assets under it
		this.$root.on("click", "[data-month]", (e) => {
			this.month = $(e.currentTarget).attr("data-month");
			this.render();
		});
		// an asset's row: its depreciation under it (again: closed)
		const toggle = (e) => this.toggle_asset($(e.currentTarget).attr("data-asset"));
		this.$root.on("click", "tr[data-asset]", toggle);
		this.$root.on("keydown", "tr[data-asset]", (e) => e.key === "Enter" && toggle(e));
	}

	async toggle_asset(asset) {
		this.open_asset = this.open_asset === asset ? null : asset;
		if (this.open_asset && !this.schedules[asset]) {
			this.render();
			this.schedules[asset] = await frappe.xcall("auto_trust.asset_overview.get_schedule", { asset });
		}
		this.render();
	}

	async load() {
		if (!this.data) this.$root.html(`<div class="ato-empty">${__("Memuat…")}</div>`);
		this.data = await frappe.xcall("auto_trust.asset_overview.get_overview", { location: this.location });
		this.schedules = {};
		this.render();
	}

	render() {
		const d = this.data;
		this.$root.html(`
			${this.head(d)}
			<div class="ato-top">
				${this.value(d.totals, d.months)}
				${this.attention(d.attention)}
			</div>
			${this.months(d.months, d.totals)}
			<div class="ato-split">
				${this.breakdown(__("Per kategori"), d.by_category, d.totals.book)}
				${this.breakdown(__("Per cabang"), d.by_location, d.totals.book)}
			</div>
			${this.table(d.assets)}
		`);
	}

	head(d) {
		const options = [null, ...d.locations]
			.map(
				(loc) => `<button class="ato-seg ${loc === this.location ? "is-on" : ""}" data-location="${esc(loc || "")}">
					${loc ? short_location(loc) : __("Semua cabang")}</button>`
			)
			.join("");
		return `<div class="ato-head">
			<div class="ato-asof">${__("Per")} ${day(d.as_of)} · ${esc(d.company)}</div>
			<div class="ato-segs" role="group" aria-label="${__("Cabang")}">${options}</div>
		</div>`;
	}

	// the book value, and how much of the cost it is: the number with its figures beside it, one bar under them,
	// the depreciated part hatched; next month's depreciation (what the book value loses next)
	value(t, months) {
		const left = t.gross ? (t.book / t.gross) * 100 : 0;
		const now = months.findIndex((m) => m.current);
		const next = months.slice(now + 1).find((m) => m.booked + m.planned);
		const next_amount = next ? next.booked + next.planned : 0;
		return `<section class="ato-card ato-value">
			<div class="ato-value-top">
				<div>
					<div class="ato-label">${__("Nilai buku")}</div>
					<div class="ato-hero" title="${esc(rupiah(t.book))}">${rupiah_short(t.book)}</div>
					<div class="ato-sub">${__("{0} aset aktif", [t.count])}${t.drafts ? ` · ${__("{0} draft", [t.drafts])}` : ""}</div>
				</div>
				<dl class="ato-legend">
					<div><dt><i class="ato-key ato-key-left"></i>${__("Sisa nilai")}</dt><dd>${left.toFixed(1).replace(".", ",")}%</dd></div>
					<div><dt><i class="ato-key ato-key-used"></i>${__("Sudah disusutkan")}</dt><dd title="${esc(rupiah(t.depreciated))}">${rupiah_short(t.depreciated)}</dd></div>
					<div><dt>${__("Harga perolehan")}</dt><dd title="${esc(rupiah(t.gross))}">${rupiah_short(t.gross)}</dd></div>
					<div><dt>${__("Susut bulan depan")}</dt><dd title="${esc(rupiah(next_amount))}">${rupiah_short(next_amount)}</dd></div>
				</dl>
			</div>
			<div class="ato-bar" role="img" aria-label="${__("Nilai buku {0}% dari harga perolehan", [left.toFixed(0)])}">
				<span class="ato-bar-left" style="width:${left}%"></span>
				<span class="ato-bar-used" style="width:${100 - left}%"></span>
			</div>
		</section>`;
	}

	// what needs someone: a repair pending, out of order, its life ending, not submitted
	attention(items) {
		const KIND = {
			repair: [__("Sedang diperbaiki"), (i) => `${__("sejak")} ${day(i.since)}${i.note ? ` · ${esc(i.note)}` : ""}`],
			broken: [__("Rusak"), () => __("belum ada catatan perbaikan")],
			ending: [__("Umur habis"), (i) => `${__("penyusutan terakhir")} ${day(i.since)}`],
			draft: [__("Belum diajukan"), (i) => `${rupiah_short(i.amount)} · ${__("dibeli")} ${day(i.since)}`],
		};
		const rows = items.length
			? items
					.map((i) => {
						const [label, detail] = KIND[i.kind];
						return `<li><button class="ato-act" data-open="${esc(i.doctype)}::${esc(i.docname)}">
							<span class="ato-act-kind ato-kind-${i.kind}">${label}</span>
							<span class="ato-act-name">${esc(i.asset_name)}</span>
							<span class="ato-act-meta">${esc(i.location || "")} · ${detail(i)}</span>
							${CHEVRON}
						</button></li>`;
					})
					.join("")
			: `<li class="ato-quiet">${__("Tidak ada yang perlu ditindaklanjuti.")}</li>`;
		return `<section class="ato-card ato-attn">
			<div class="ato-label">${__("Perlu tindakan")} <span class="ato-count">${items.length}</span></div>
			<ul class="ato-acts">${rows}</ul>
		</section>`;
	}

	// what the depreciation costs a month (one P&L line: every asset's together), the last 12 months and the next 3:
	// booked solid, to come outlined; a month chosen (this one at first): each asset's part of it under the bars
	months(months, totals) {
		// from the first month with any depreciation (before it the assets were in the opening balance, not booked)
		const first = months.findIndex((m) => m.booked + m.planned);
		months = first > 0 ? months.slice(first) : months;
		const key = (m) => String(m.month);
		if (!months.some((m) => key(m) === this.month)) this.month = key(months.find((m) => m.current) || months[months.length - 1]);
		const max = Math.max(...months.map((m) => m.booked + m.planned), 1);
		const year_total = months.reduce((s, m) => s + m.booked, 0);
		const label_of = (m) => {
			const date = frappe.datetime.str_to_obj(key(m));
			return [MONTHS[date.getMonth()], date.getFullYear()];
		};
		const bars = months
			.map((m) => {
				const [mon, year] = label_of(m);
				const value = m.booked + m.planned;
				const label = `${mon} ${String(year).slice(2)}`;
				return `<button class="ato-col ${m.current ? "is-now" : ""} ${key(m) === this.month ? "is-sel" : ""}" data-month="${key(m)}"
					aria-pressed="${key(m) === this.month}" aria-label="${esc(label)}: ${esc(rupiah(value))}">
					<span class="ato-col-stack">
						<span class="ato-col-value">${value ? rupiah_short(value).replace("Rp ", "") : ""}</span>
						<span class="ato-col-bar ${m.planned && !m.booked ? "is-plan" : ""}" style="height:${(value / max) * 100}%"></span>
					</span>
					<span class="ato-col-label">${label}</span>
				</button>`;
			})
			.join("");
		const scope = this.location
			? __("Total {0} aset di {1}", [totals.count, esc(this.location)])
			: __("Total {0} aset di semua cabang", [totals.count]);
		return `<section class="ato-card ato-months">
			<div class="ato-row">
				<div>
					<div class="ato-label">${__("Beban penyusutan per bulan")}</div>
					<div class="ato-scope">${scope} · ${__("masuk Laba Rugi sebagai satu beban")}</div>
				</div>
				<div class="ato-note"><i class="ato-key ato-key-left"></i>${__("dibukukan")} <i class="ato-key ato-key-plan"></i>${__("rencana")}
					· ${__("12 bulan")} <b title="${esc(rupiah(year_total))}">${rupiah_short(year_total)}</b></div>
			</div>
			<div class="ato-cols">${bars}</div>
			${this.month_detail(months.find((m) => key(m) === this.month), label_of)}
		</section>`;
	}

	// the chosen month: each asset's depreciation, the largest first; one started or ending that month told
	month_detail(m, label_of) {
		if (!m) return "";
		const [mon, year] = label_of(m);
		const total = m.booked + m.planned;
		const rows = m.items
			.map((i) => {
				const tags = [
					i.first ? `<span class="ato-tag">${__("mulai bulan ini")}</span>` : "",
					i.last ? `<span class="ato-tag">${__("bulan terakhir")}</span>` : "",
				].join("");
				const state = i.journal_entry
					? `<button class="ato-link" data-open="Journal Entry::${esc(i.journal_entry)}">${esc(i.journal_entry.replace(/^ACC-/, ""))}</button>`
					: `<span class="ato-muted">${__("rencana")}</span>`;
				return `<li>
					<div class="ato-md-name"><button class="ato-link ato-strong" data-open="Asset::${esc(i.asset)}">${esc(i.asset_name)}</button>${tags}
						<div class="ato-muted">${esc(i.category || "")} · ${esc(i.location || "")}</div></div>
					<div class="ato-md-share"><span style="width:${total ? (i.amount / total) * 100 : 0}%"></span></div>
					<div class="ato-md-num">${whole(i.amount)}</div>
					<div class="ato-md-state">${state}</div>
				</li>`;
			})
			.join("");
		return `<div class="ato-md">
			<div class="ato-md-head">
				<b>${mon} ${year}</b>
				<span>${__("Rp {0} dari {1} aset", [whole(total), m.items.length])} · ${m.planned && !m.booked ? __("rencana") : __("dibukukan")}</span>
			</div>
			<ul class="ato-md-list">${rows || `<li class="ato-quiet">${__("Tidak ada penyusutan bulan ini.")}</li>`}</ul>
		</div>`;
	}

	breakdown(title, groups, total) {
		const max = Math.max(...groups.map((g) => g.book), 1);
		const rows = groups
			.map(
				(g) => `<li>
					<div class="ato-line">
						<span class="ato-line-name">${esc(g.name)} <span class="ato-muted">· ${__("{0} aset", [g.count])}</span></span>
						<span class="ato-line-num" title="${esc(rupiah(g.book))}">${rupiah_short(g.book)}</span>
					</div>
					<div class="ato-thin"><span style="width:${(g.book / max) * 100}%"></span></div>
					<div class="ato-line-share">${total ? ((g.book / total) * 100).toFixed(1).replace(".", ",") : 0}% ${__("dari nilai buku")}</div>
				</li>`
			)
			.join("");
		return `<section class="ato-card"><div class="ato-label">${title}</div><ul class="ato-list">${rows}</ul></section>`;
	}

	// the assets: the share of their life used, their own depreciation a month, what they are worth now; a row
	// opens its depreciation under it
	table(assets) {
		const STATUS = { "Out of Order": __("Rusak"), "Partially Depreciated": __("Aktif"), "Fully Depreciated": __("Habis"), Submitted: __("Aktif") };
		const rows = assets
			.map((a) => {
				const used = a.life ? Math.min(a.life_used / a.life, 1) : 0;
				const open = this.open_asset === a.name;
				return `<tr data-asset="${esc(a.name)}" tabindex="0" aria-expanded="${open}" class="${open ? "is-open" : ""}">
					<td><div class="ato-cell-name">${esc(a.asset_name)}</div><div class="ato-muted">${esc(a.category || "")}</div></td>
					<td>${esc(a.location || "")}</td>
					<td class="ato-num ato-col-date">${day(a.purchase_date)}</td>
					<td><div class="ato-life" title="${a.life_used}/${a.life} ${__("bulan")}"><span style="width:${used * 100}%"></span></div>
						<div class="ato-muted">${__("sisa {0}", [life_left(a.life - a.life_used)])}</div></td>
					<td class="ato-num">${whole(a.monthly)}</td>
					<td class="ato-num ato-col-gross">${whole(a.gross)}</td>
					<td class="ato-num ato-strong">${whole(a.book)}</td>
					<td><span class="ato-pill ${a.status === "Out of Order" ? "is-alert" : ""}">${STATUS[a.status] || esc(a.status)}</span></td>
					<td class="ato-go">${CHEVRON}</td>
				</tr>${open ? `<tr class="ato-detail"><td colspan="9">${this.schedule(this.schedules[a.name])}</td></tr>` : ""}`;
			})
			.join("");
		return `<section class="ato-card ato-table-card">
			<div class="ato-label">${__("Daftar aset")}</div>
			<div class="ato-table-wrap"><table class="ato-table">
				<thead><tr><th>${__("Aset")}</th><th>${__("Cabang")}</th><th class="ato-num ato-col-date">${__("Dibeli")}</th><th>${__("Umur terpakai")}</th>
					<th class="ato-num">${__("Susut/bln (Rp)")}</th><th class="ato-num ato-col-gross">${__("Perolehan (Rp)")}</th><th class="ato-num">${__("Nilai buku (Rp)")}</th>
					<th>${__("Status")}</th><th></th></tr></thead>
				<tbody>${rows || `<tr><td colspan="9" class="ato-quiet">${__("Belum ada aset di cabang ini.")}</td></tr>`}</tbody>
			</table></div>
		</section>`;
	}

	// one asset's depreciation: before the books, booked since, to come (one bar of its cost), the last months
	// booked and the next ones
	schedule(s) {
		if (!s) return `<div class="ato-sd ato-muted">${__("Memuat jadwal…")}</div>`;
		const pct = (v) => (s.gross ? (v / s.gross) * 100 : 0);
		const parts = [
			["ato-sd-open", __("Sebelum pembukuan"), s.opening],
			["ato-sd-booked", __("Sudah dibukukan"), s.booked],
			["ato-sd-rest", __("Sisa (nilai buku)"), s.rest],
		];
		const bar = parts.map(([cls, , p]) => `<span class="${cls}" style="width:${pct(p.amount)}%"></span>`).join("");
		const legend = parts
			.filter(([, , p]) => p.months || p.amount)
			.map(([cls, label, p]) => `<div><dt><i class="ato-key ${cls}"></i>${label}</dt>
				<dd>${whole(p.amount)} <span class="ato-muted">· ${life_left(p.months)}</span></dd></div>`)
			.join("");
		const line = (r) => `<li><span>${day(r.date)}</span><span class="ato-num">${whole(r.amount)}</span>
			${r.journal_entry ? `<button class="ato-link" data-open="Journal Entry::${esc(r.journal_entry)}">${esc(r.journal_entry.replace(/^ACC-/, ""))}</button>` : `<span class="ato-muted">${__("rencana")}</span>`}</li>`;
		return `<div class="ato-sd">
			<div class="ato-sd-bar" role="img" aria-label="${__("Penyusutan {0}", [esc(s.asset_name)])}">${bar}</div>
			<dl class="ato-legend ato-sd-legend">${legend}</dl>
			<div class="ato-sd-cols">
				<div><div class="ato-sd-title">${__("Terakhir dibukukan")}</div><ul class="ato-sd-list">${s.recent.map(line).join("") || `<li class="ato-muted">—</li>`}</ul></div>
				<div><div class="ato-sd-title">${__("Berikutnya")}</div><ul class="ato-sd-list">${s.next.map(line).join("") || `<li class="ato-muted">—</li>`}</ul></div>
				<div class="ato-sd-meta">
					<div>${__("Harga perolehan")} <b>${whole(s.gross)}</b></div>
					<div>${__("Jadwal {0} – {1}", [day(s.start), day(s.end)])}</div>
					<div class="ato-sd-actions">
						<button class="btn btn-xs btn-default" data-open="Asset::${esc(s.asset)}">${__("Buka aset")}</button>
						${s.schedule ? `<button class="btn btn-xs btn-default" data-open="Asset Depreciation Schedule::${esc(s.schedule)}">${__("Jadwal lengkap")}</button>` : ""}
					</div>
				</div>
			</div>
		</div>`;
	}
}
