// Module Access (user 2026-12-01: as on otoexpert, ported from its "User Branch Access" Client Script): on the User
// form's Roles & Permissions tab, one switch per menu, saved with the User (auto_trust.module_access). Frappe's
// "Allow Modules" section (Module Profile, its checklist and imogi_access's Menu Desk) is hidden here as on otoexpert:
// one place to pick what a user opens.
(function () {
  if (document.getElementById('at-module-access-style')) return;
  const s = document.createElement('style');
  s.id = 'at-module-access-style';
  s.textContent = `
.ma-card{width:100%;border:1px solid var(--border-color, #e5e7eb);border-radius:12px;background:var(--card-bg, #fff);padding:18px 20px 14px}
.ma-banner{display:flex;gap:10px;align-items:flex-start;padding:10px 14px;margin-bottom:12px;border-radius:10px;border:1px solid var(--yellow-300, #f5d77a);background:var(--bg-yellow, #fffbeb);color:var(--text-on-yellow, #7a4d00);font-size:12.5px;line-height:1.5}
.ma-banner b{font-weight:600}
.ma-banner-ico{flex-shrink:0;width:18px;height:18px;border-radius:50%;border:1.5px solid currentColor;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;margin-top:1px}
.ma-head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;flex-wrap:wrap}
.ma-title{font-size:16px;font-weight:600;color:var(--heading-color, var(--text-color))}
.ma-sub{font-size:12.5px;color:var(--text-muted, #6b7280);margin-top:4px;max-width:600px;line-height:1.5}
.ma-stats{display:flex;gap:0}
.ma-stat{text-align:right;padding:0 0 0 22px}
.ma-stat + .ma-stat{margin-left:22px;border-left:1px solid var(--border-color, #e5e7eb)}
.ma-stat-num{font-size:24px;font-weight:700;line-height:1.1;color:var(--heading-color, var(--text-color))}
.ma-stat-lbl{font-size:11px;color:var(--text-muted, #6b7280)}
.ma-roles{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:12px;font-size:12px;color:var(--text-muted, #6b7280)}
.ma-roles-lbl{width:92px;flex-shrink:0}
.ma-role{display:inline-flex;align-items:center;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:500;background:var(--bg-blue, #eef4ff);color:var(--text-on-light-blue, #1d4ed8)}
.ma-role-new{border:1px solid var(--blue-300, #93c5fd)}
.ma-role-gone{background:var(--bg-red, #fef2f2);color:var(--text-on-red, #b91c1c);text-decoration:line-through}
.ma-profile{display:inline-flex;align-items:center;gap:6px;padding:3px 11px;border-radius:999px;font-size:12px;font-weight:500;border:1px dashed var(--gray-400, #cbd5e1);background:transparent;color:var(--text-color);cursor:pointer}
.ma-profile:hover{border-color:var(--primary, #2563eb)}
.ma-profile-on{border-style:solid;border-color:var(--green-500, #16a34a);background:var(--bg-green, #dcfce7);color:var(--text-on-green, #15803d)}
.ma-profile-part{border-style:solid;border-color:var(--orange-400, #f59e0b)}
.ma-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 12px}
.ma-search{flex:1 1 220px;min-width:180px;font-size:12.5px;padding:7px 12px;border:1px solid var(--border-color, #d1d5db);border-radius:8px;background:var(--control-bg, #f9fafb);color:var(--text-color)}
.ma-search:focus{outline:none;border-color:var(--primary, #2563eb);background:var(--card-bg, #fff)}
.ma-seg{display:inline-flex;padding:3px;border-radius:8px;background:var(--control-bg, #f3f4f6);gap:2px}
.ma-seg button{border:0;background:transparent;font-size:12px;padding:4px 12px;border-radius:6px;color:var(--text-muted, #6b7280);cursor:pointer}
.ma-seg button.ma-on{background:var(--card-bg, #fff);color:var(--text-color);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.ma-btn{font-size:12px;padding:6px 12px;border-radius:8px;border:1px solid var(--border-color, #d1d5db);background:var(--card-bg, #fff);color:var(--text-color);cursor:pointer;white-space:nowrap}
.ma-btn:hover{background:var(--control-bg, #f3f4f6)}
.ma-box{border:1px solid var(--border-color, #e5e7eb);border-radius:10px;overflow:hidden}
.ma-mod + .ma-mod{border-top:1px solid var(--border-color, #eef0f2)}
.ma-mod-head{display:flex;align-items:center;gap:12px;padding:11px 16px;cursor:pointer}
.ma-mod-head:hover{background:var(--control-bg, #f9fafb)}
.ma-caret{width:12px;flex-shrink:0;color:var(--text-muted, #9ca3af);font-size:11px;transition:transform .12s}
.ma-mod-open .ma-caret{transform:rotate(90deg)}
.ma-mod-name{flex:1 1 auto;font-size:13.5px;font-weight:600;color:var(--text-color)}
.ma-mod-none .ma-mod-name{color:var(--text-muted, #6b7280);font-weight:500}
.ma-bar{width:96px;height:5px;border-radius:999px;background:var(--control-bg, #e5e7eb);overflow:hidden;flex-shrink:0}
.ma-bar > span{display:block;height:100%;border-radius:999px}
.ma-count{font-size:12px;color:var(--text-muted, #6b7280);width:72px;text-align:right;flex-shrink:0;white-space:nowrap}
.ma-badge{font-size:11px;font-weight:600;padding:2px 10px;border-radius:999px;width:74px;text-align:center;flex-shrink:0}
.ma-full{background:var(--bg-green, #dcfce7);color:var(--text-on-green, #15803d)}
.ma-part{background:var(--bg-yellow, #fef3c7);color:var(--text-on-yellow, #92400e)}
.ma-none{background:var(--control-bg, #f3f4f6);color:var(--text-muted, #6b7280)}
.ma-bar .ma-full{background:var(--green-500, #16a34a)}
.ma-bar .ma-part{background:var(--orange-500, #ea8a1a)}
.ma-mod-body{padding:4px 16px 14px 40px;display:grid;grid-template-columns:repeat(auto-fill, minmax(250px, 1fr));gap:2px 16px}
.ma-item{display:flex;align-items:center;gap:10px;padding:6px 4px;font-size:12.5px;border-radius:6px;min-width:0}
.ma-item-off{color:var(--text-muted, #6b7280)}
.ma-item-on{color:var(--text-color);font-weight:500}
.ma-item-text{display:flex;flex-direction:column;min-width:0;line-height:1.3}
.ma-item-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-item-dt{font-size:11px;color:var(--text-muted, #9ca3af);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:400}
.ma-src{font-size:10.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ma-src-role{color:var(--text-muted, #6b7280)}
.ma-src-ind{color:var(--purple-600, #7c3aed)}
.ma-src-off{color:var(--red-600, #dc2626)}
.ma-tgl{position:relative;display:inline-block;width:30px;height:17px;border-radius:999px;background:var(--gray-300, #d1d5db);cursor:pointer;flex-shrink:0;transition:background .15s}
.ma-tgl::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:left .15s}
.ma-tgl.ma-tgl-on{background:var(--green-500, #16a34a)}
.ma-tgl.ma-tgl-on::after{left:15px}
.ma-tgl.ma-tgl-ind.ma-tgl-on{background:var(--purple-500, #7c3aed)}
.ma-tgl.ma-tgl-part{background:var(--orange-400, #f59e0b)}
.ma-tgl.ma-tgl-part::after{left:8.5px}
.ma-tgl-dis{opacity:.4;cursor:not-allowed}
.ma-tgl-lock{display:inline-flex;align-items:center;justify-content:center;width:30px;height:17px;flex-shrink:0;opacity:.5}
.ma-tgl-lock svg{width:11px;height:11px}
.ma-empty{padding:20px;text-align:center;font-size:12.5px;color:var(--text-muted, #6b7280)}
.ma-legend{display:flex;flex-wrap:wrap;gap:18px;align-items:center;margin-top:12px;font-size:12px;color:var(--text-muted, #6b7280)}
.ma-legend > span{display:inline-flex;align-items:center;gap:6px}
.ma-legend .ma-tgl{cursor:default;transform:scale(.85)}
.ma-foot{margin-top:8px;font-size:11.5px;color:var(--text-muted, #9ca3af)}
@media (max-width:640px){.ma-bar,.ma-count{display:none}.ma-stats{width:100%}.ma-stat:first-child{padding-left:0}.ma-roles-lbl{width:auto}}
`;
  document.head.appendChild(s);
})();

frappe.ui.form.on('User', {
  refresh(frm) {
    frm.set_df_property('sb_allow_modules', 'hidden', 1);
    // Module Access state is kept on frm, which Frappe reuses for every User
    // opened in this tab - start fresh when a different User is loaded, and
    // remember the saved Role list so unsaved Role ticks can be flagged.
    if (frm._module_access_doc !== frm.doc.name) {
      frm._module_access_doc = frm.doc.name;
      frm._module_access_expanded = new Set();
      frm._module_access_seeded = false;
      frm._module_access_order = null;
      frm._module_access_filter = '';
      frm._module_access_view = 'all';
    }
    if (!frm.is_dirty()) {
      frm._module_access_saved = new Set((frm.doc.roles || []).map((r) => r.role));
      frm._module_access_saved_blocked = frm.doc.custom_blocked_menus || '';
      frm._module_access_saved_granted = frm.doc.custom_granted_menus || '';
    }
    frm._module_access_key = null;
    render_module_access(frm);
    // The Roles checkbox grid fires no form event per click: a cheap poll redraws
    // only when the Roles or the two lists changed (key check in render_module_access).
    clearInterval(frm._module_access_t);
    frm._module_access_t = setInterval(() => {
      if (cur_frm !== frm) return clearInterval(frm._module_access_t);
      render_module_access(frm);
    }, 500);
  },
});

// Cached {module: {roles: [...], links: [{label, doctype, roles}]}} -
// doesn't depend on the user being edited at all (DocPerm/Workspace.roles
// are global), so one fetch per page load covers every re-render triggered
// by the 500ms Role-checkbox poll.
let _module_access_map_cache = null;
let _module_access_profiles_cache = null; // [{name, roles}] - Role Profiles

// "Module Access" card (2026-11-27): one on/off switch per menu, freely
// editable, and linked both ways with the Roles list above it.
//
//   open = (menus from the checked Roles - turned off) + opened individually
//
//   Switch ON  on a closed menu -> opened for this user only
//                                  (User.custom_granted_menus, synced on Save to
//                                  the user's "Akses Individual - <user>" Role)
//   Switch OFF on an open menu  -> closed for this user only
//                                  (User.custom_blocked_menus, enforced by
//                                  auto_trust.module_access)
//   Role ticked/unticked above  -> the switches follow (500ms poll)
//   Role Profile chip clicked   -> ticks/unticks that profile's Roles above
// Nothing applies until Save, same as ticking a Role by hand. PROTECTED_MENUS
// mirror module_access.PROTECTED and can't be switched off (lock icon).
// Expanded modules / filter live on frm and reset per User.
function render_module_access(frm) {
  const field = frm.fields_dict.custom_module_access_html;
  if (!field) return;
  if (frm.is_new() || !frappe.user.has_role('System Manager')) {
    field.$wrapper.html('');
    return;
  }
  if (!frm._module_access_expanded) frm._module_access_expanded = new Set();

  const current_roles = (frm.doc.roles || []).map((r) => r.role).sort();
  const blocked_raw = frm.doc.custom_blocked_menus || '';
  const granted_raw = frm.doc.custom_granted_menus || '';
  const key = `${current_roles.join('|')}#${blocked_raw}#${granted_raw}`;
  if (frm._module_access_key === key && _module_access_map_cache && _module_access_profiles_cache) {
    return; // nothing changed since the last render
  }

  const esc = frappe.utils.escape_html;
  // Keep in sync with module_access.PROTECTED (the server refuses to block these anyway).
  const PROTECTED_MENUS = new Set(['User', 'Employee', 'Employee Checkin', 'Overtime']);
  const parse_list = (v) => {
    try {
      const list = typeof v === 'string' ? JSON.parse(v || '[]') : v || [];
      return Array.isArray(list) ? list.filter(Boolean) : [];
    } catch (e) {
      return [];
    }
  };

  const render = (access_map, profiles) => {
    frm._module_access_key = key;
    const dedicated_role = `Akses Individual - ${frm.doc.name}`;
    // Roles Frappe gives every user automatically (frappe.permissions.get_roles):
    // they aren't rows in the Roles list, but DocPerm rows for them still
    // count - e.g. Contact/Address read for "All", Report/Dashboard for "Desk User".
    const auto_roles = ['All', 'Guest', ...(frm.doc.user_type === 'System User' ? ['Desk User'] : [])];
    const is_auto = (r) => auto_roles.includes(r);
    const role_set = new Set([...current_roles.filter((r) => r !== dedicated_role), ...auto_roles]);
    const saved_set = frm._module_access_saved || new Set(current_roles);
    const added = current_roles.filter((r) => !saved_set.has(r) && r !== dedicated_role);
    const removed = Array.from(saved_set)
      .filter((r) => !current_roles.includes(r) && r !== dedicated_role)
      .sort();
    const expanded = frm._module_access_expanded;
    const filter_text = (frm._module_access_filter || '').toLowerCase().trim();
    const view = frm._module_access_view || 'all';

    const readable = (required, roles) => required.length === 0 || required.some((r) => roles.has(r));
    const labels = Object.keys(access_map).filter((label) => (access_map[label].links || []).length);

    // Opened-for-this-user list. Users set up with the old instant toggles have
    // no saved list yet: read it from their dedicated Role's permissions.
    const managed = !!granted_raw;
    const legacy_granted = current_roles.includes(dedicated_role)
      ? labels.flatMap((label) => access_map[label].links.filter((l) => l.roles.includes(dedicated_role)).map((l) => l.doctype))
      : [];
    const granted = new Set(managed ? parse_list(granted_raw) : legacy_granted);
    const blocked = new Set(parse_list(blocked_raw));
    const saved_granted_raw = frm._module_access_saved_granted ?? granted_raw;
    const saved_granted = new Set(saved_granted_raw ? parse_list(saved_granted_raw) : legacy_granted);
    const saved_blocked = new Set(parse_list(frm._module_access_saved_blocked ?? blocked_raw));

    const granting_roles = new Set();
    const modules = labels
      .map((label) => {
        const { roles: module_roles, links } = access_map[label];
        const module_ok = readable(module_roles, role_set);
        module_roles.filter((r) => role_set.has(r) && !is_auto(r)).forEach((r) => granting_roles.add(r));
        const items = links.map((l) => {
          const via = l.roles.filter((r) => role_set.has(r));
          const via_listed = via.filter((r) => !is_auto(r));
          const role_ok = module_ok && via.length > 0;
          if (role_ok) via_listed.forEach((r) => granting_roles.add(r));
          const is_blocked = role_ok && blocked.has(l.doctype);
          const is_granted = module_ok && !role_ok && granted.has(l.doctype);
          const ok = (role_ok && !is_blocked) || is_granted;
          const locked = ok && PROTECTED_MENUS.has(l.doctype);
          let src = '';
          let src_cls = '';
          let tip;
          if (!module_ok) {
            tip = __('Module {0} needs one of these Roles first: {1}', [label, module_roles.join(', ')]);
          } else if (locked) {
            src = via_listed[0] ? __('from {0}', [via_listed[0]]) : __('everyone');
            src_cls = 'ma-src-role';
            tip = __('Always kept open (own profile, check-in, overtime approval) - cannot be switched off.');
          } else if (is_blocked) {
            src = __('turned off for this user');
            src_cls = 'ma-src-off';
            tip = __('Opened by Role {0}, but switched off for this user only. Switch on to open again.', [via_listed.join(', ') || via.join(', ')]);
          } else if (is_granted) {
            src = __('opened for this user');
            src_cls = 'ma-src-ind';
            tip = __('No checked Role opens this - opened for this user only. Switch off to close.');
          } else if (role_ok) {
            src = via_listed.length ? __('from {0}', [via_listed.join(', ')]) : __('everyone');
            src_cls = 'ma-src-role';
            tip = __('Opened by Role {0}. Switch off to close it for this user only (the Role stays).', [via.join(', ')]);
          } else {
            tip = __('Closed. Switch on to open it for this user only, or tick one of these Roles: {0}', [
              l.roles.filter((r) => !r.startsWith('Akses Individual - ')).join(', ') || '-',
            ]);
          }
          return { ...l, module: label, module_ok, role_ok, is_blocked, is_granted, ok, locked, src, src_cls, tip };
        });
        const on = items.filter((i) => i.ok).length;
        return { label, module_roles, module_ok, items, on, total: items.length };
      })
      .sort((a, b) => b.on / b.total - a.on / a.total || a.label.localeCompare(b.label));
    // The order is taken once, when this User is opened (most open first), and
    // then kept: switching a menu must not make modules jump up or down.
    if (!frm._module_access_order) frm._module_access_order = modules.map((m) => m.label);
    const order = frm._module_access_order;
    const rank = (label) => (order.includes(label) ? order.indexOf(label) : order.length);
    modules.sort((a, b) => rank(a.label) - rank(b.label) || a.label.localeCompare(b.label));
    const item_by_key = {};
    modules.forEach((m) => m.items.forEach((i) => (item_by_key[`${m.label}|${i.doctype}`] = i)));

    // First render of this User: open the modules that actually give access.
    if (!frm._module_access_seeded) {
      frm._module_access_seeded = true;
      modules.filter((m) => m.on > 0).forEach((m) => expanded.add(m.label));
    }

    const total_on = modules.reduce((s, m) => s + m.on, 0);
    const mods_on = modules.filter((m) => m.on > 0).length;

    const toggle_html = (i) => {
      if (i.locked) return `<span class="ma-tgl-lock">${frappe.utils.icon('lock', 'xs')}</span>`;
      const cls = ['ma-tgl', i.ok ? 'ma-tgl-on' : '', i.is_granted ? 'ma-tgl-ind' : '', i.module_ok ? '' : 'ma-tgl-dis'].join(' ');
      return `<span class="${cls}" data-key="${esc(`${i.module}|${i.doctype}`)}"></span>`;
    };

    const mod_html = modules
      .map((m) => {
        const name_match = !filter_text || m.label.toLowerCase().includes(filter_text);
        let items = m.items;
        if (filter_text && !name_match) {
          items = items.filter((i) => i.label.toLowerCase().includes(filter_text) || i.doctype.toLowerCase().includes(filter_text));
        }
        if (view === 'on') items = items.filter((i) => i.ok);
        if (view === 'off') items = items.filter((i) => !i.ok);
        if (!items.length) return '';

        const is_open = expanded.has(m.label) || (filter_text && !name_match);
        const pct = Math.round((m.on / m.total) * 100);
        const state = m.on === m.total ? 'full' : m.on ? 'part' : 'none';
        const badge = { full: __('Full'), part: __('Partial'), none: __('None') }[state];
        const master = m.module_ok
          ? `<span class="ma-tgl ma-master ${state === 'full' ? 'ma-tgl-on' : state === 'part' ? 'ma-tgl-part' : ''}" data-module="${esc(m.label)}" title="${esc(
              state === 'full' ? __('Switch off every menu in this module for this user') : __('Switch on every menu in this module for this user')
            )}"></span>`
          : '';
        const body = !is_open
          ? ''
          : `<div class="ma-mod-body">${items
              .map((i) => {
                const dt = i.doctype && i.doctype !== i.label ? `<span class="ma-item-dt">${esc(i.doctype)}</span>` : '';
                const src = i.src ? `<span class="ma-src ${i.src_cls}">${esc(i.src)}</span>` : '';
                return `<div class="ma-item ${i.ok ? 'ma-item-on' : 'ma-item-off'}" title="${esc(i.tip)}">${toggle_html(i)}<span class="ma-item-text"><span class="ma-item-label">${esc(i.label)}</span>${src}${dt}</span></div>`;
              })
              .join('')}</div>`;
        const mod_tip = m.module_roles.length
          ? __('Module needs one of these Roles: {0}', [m.module_roles.join(', ')])
          : __('Module is visible to every user; the menus inside are switched one by one');
        return `
          <div class="ma-mod ${is_open ? 'ma-mod-open' : ''} ${state === 'none' ? 'ma-mod-none' : ''}">
            <div class="ma-mod-head" data-module="${esc(m.label)}">
              <span class="ma-caret">&#9656;</span>
              <span class="ma-mod-name" title="${esc(mod_tip)}">${esc(m.label)}</span>
              <span class="ma-bar"><span class="ma-${state}" style="width:${pct}%"></span></span>
              <span class="ma-count">${m.on}/${m.total} ${__('menus')}</span>
              <span class="ma-badge ma-${state}">${badge}</span>
              ${master}
            </div>
            ${body}
          </div>`;
      })
      .join('');

    // Role chips (what is checked) and Role Profile chips (quick pick).
    const shown_roles = current_roles.filter((r) => r !== dedicated_role && (granting_roles.has(r) || added.includes(r)));
    const role_chips =
      shown_roles
        .map((r) => {
          const is_new = added.includes(r);
          return `<span class="ma-role ${is_new ? 'ma-role-new' : ''}">${is_new ? `+ ${esc(r)} (${__('new')})` : esc(r)}</span>`;
        })
        .join('') + removed.map((r) => `<span class="ma-role ma-role-gone" title="${esc(__('Removed, not saved yet'))}">${esc(r)}</span>`).join('');
    const profile_state = (p) => {
      const have = p.roles.filter((r) => current_roles.includes(r)).length;
      return !p.roles.length || have === 0 ? '' : have === p.roles.length ? 'ma-profile-on' : 'ma-profile-part';
    };
    const profile_chips = profiles
      .map(
        (p) =>
          `<button type="button" class="ma-profile ${profile_state(p)}" data-profile="${esc(p.name)}" title="${esc(
            __('Roles: {0}', [p.roles.join(', ')])
          )}">${profile_state(p) === 'ma-profile-on' ? '&#10003; ' : '+ '}${esc(p.name)}</button>`
      )
      .join('');

    const opened = Array.from(granted).filter((d) => !saved_granted.has(d));
    const unopened = Array.from(saved_granted).filter((d) => !granted.has(d));
    const turned_off = Array.from(blocked).filter((d) => !saved_blocked.has(d));
    const turned_on = Array.from(saved_blocked).filter((d) => !blocked.has(d));
    const changes = [
      added.length ? `${__('Roles')} + ${esc(added.join(', '))}` : '',
      removed.length ? `${__('Roles')} &minus; ${esc(removed.join(', '))}` : '',
      opened.length || turned_on.length ? `${__('switched on')}: ${esc([...opened, ...turned_on].join(', '))}` : '',
      unopened.length || turned_off.length ? `${__('switched off')}: ${esc([...unopened, ...turned_off].join(', '))}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    const banner = changes
      ? `<div class="ma-banner"><span class="ma-banner-ico">!</span><div><b>${__('Access changed, not saved yet.')}</b> ${__(
          'The switches below already show it'
        )} (${changes}), ${__('but it only applies after you click')} <b>${__('Save')}</b>.</div></div>`
      : '';
    const seg = [
      ['all', __('All')],
      ['on', __('On')],
      ['off', __('Off')],
    ]
      .map(([v, t]) => `<button type="button" data-view="${v}" class="${view === v ? 'ma-on' : ''}">${t}</button>`)
      .join('');

    field.$wrapper.html(`
      ${banner}
      <div class="ma-card">
        <div class="ma-head">
          <div>
            <div class="ma-title">${__('Module Access')}</div>
            <div class="ma-sub">${__(
              'Switch each menu on or off for this user. Menus follow the Roles ticked above; switching one here only affects this user and keeps the Role as it is. Changes apply on Save.'
            )}</div>
          </div>
          <div class="ma-stats">
            <div class="ma-stat"><div class="ma-stat-num">${mods_on}</div><div class="ma-stat-lbl">${__('modules on')}</div></div>
            <div class="ma-stat"><div class="ma-stat-num">${total_on}</div><div class="ma-stat-lbl">${__('menus on')}</div></div>
          </div>
        </div>
        ${profiles.length ? `<div class="ma-roles"><span class="ma-roles-lbl">${__('Role Profile:')}</span>${profile_chips}</div>` : ''}
        <div class="ma-roles"><span class="ma-roles-lbl">${__('Roles:')}</span>${role_chips || `<span>${__('no Role opens any menu yet')}</span>`}</div>
        <div class="ma-toolbar">
          <input type="text" class="ma-search" placeholder="${__('Search module or menu...')}" value="${esc(frm._module_access_filter || '')}">
          <div class="ma-seg">${seg}</div>
          <button type="button" class="ma-btn ma-expand">${__('Expand all')}</button>
          <button type="button" class="ma-btn ma-collapse">${__('Collapse all')}</button>
        </div>
        <div class="ma-box">${mod_html || `<div class="ma-empty">${__('No matching module or menu')}</div>`}</div>
        <div class="ma-legend">
          <span><span class="ma-tgl ma-tgl-on"></span>${__('on (from Role)')}</span>
          <span><span class="ma-tgl ma-tgl-on ma-tgl-ind"></span>${__('on for this user only')}</span>
          <span><span class="ma-tgl"></span>${__('off')}</span>
          <span><span class="ma-tgl-lock">${frappe.utils.icon('lock', 'xs')}</span>${__('always on')}</span>
        </div>
        <div class="ma-foot">${__('Hover a menu to see why it is on or off. The small grey label only appears when the DocType name differs from the menu name.')}</div>
      </div>
    `);

    const redraw = () => render(access_map, profiles);
    const $w = field.$wrapper;

    $w.find('.ma-search').on('input', function () {
      frm._module_access_filter = $(this).val();
      redraw();
    });
    $w.find('.ma-search').each(function () {
      // keep focus + cursor position across the re-render triggered by
      // this same input's own keystrokes
      if (filter_text) {
        this.focus();
        const v = this.value;
        this.value = '';
        this.value = v;
      }
    });
    $w.find('.ma-seg button').on('click', function () {
      frm._module_access_view = $(this).data('view');
      redraw();
    });
    $w.find('.ma-expand').on('click', () => {
      modules.forEach((m) => expanded.add(m.label));
      redraw();
    });
    $w.find('.ma-collapse').on('click', () => {
      expanded.clear();
      redraw();
    });
    $w.find('.ma-mod-head').on('click', function () {
      const label = $(this).data('module');
      if (expanded.has(label)) expanded.delete(label);
      else expanded.add(label);
      redraw();
    });

    // --- Switches -> the two per-user lists (saved with the form) -------------
    const save_lists = (next_granted, next_blocked) => {
      const g = JSON.stringify(Array.from(new Set(next_granted)).sort()); // "[]" = managed, nothing opened
      const b = next_blocked.size ? JSON.stringify(Array.from(next_blocked).sort()) : '';
      Promise.resolve(frm.set_value('custom_granted_menus', g))
        .then(() => frm.set_value('custom_blocked_menus', b))
        .then(() => {
          frm._module_access_key = null;
          render_module_access(frm);
        });
    };
    const switch_items = (items, on) => {
      const g = new Set(granted);
      const b = new Set(blocked);
      items.forEach((i) => {
        if (i.locked || !i.module_ok) return;
        if (on) {
          b.delete(i.doctype);
          if (!i.role_ok) g.add(i.doctype);
        } else {
          g.delete(i.doctype);
          if (i.role_ok && !PROTECTED_MENUS.has(i.doctype)) b.add(i.doctype);
        }
      });
      save_lists(g, b);
    };

    $w.find('.ma-tgl:not(.ma-master)').on('click', function (e) {
      e.stopPropagation();
      const item = item_by_key[$(this).attr('data-key')];
      if (!item) return;
      if (!item.module_ok) {
        frappe.msgprint(item.tip);
        return;
      }
      switch_items([item], !item.ok);
    });
    $w.find('.ma-master').on('click', function (e) {
      e.stopPropagation();
      const m = modules.find((x) => x.label === $(this).attr('data-module'));
      if (m) switch_items(m.items, m.on !== m.total);
    });

    // --- Role Profile chips -> tick/untick Roles in the grid above ----------
    const role_input = (role) =>
      frm.fields_dict.roles_html && frm.fields_dict.roles_html.$wrapper.find(`input[type="checkbox"][data-unit="${CSS.escape(role)}"]`);
    // Ticks/unticks through the real checkbox, so Frappe's own RoleEditor
    // updates frm.doc.roles and marks the form dirty exactly as a manual click.
    const set_roles = (to_add, to_remove) => {
      const missing = [];
      let disabled = false;
      [...to_add.map((r) => [r, true]), ...to_remove.map((r) => [r, false])].forEach(([role, on]) => {
        const $in = role_input(role);
        if (!$in || !$in.length) return missing.push(role);
        if ($in.prop('disabled')) return (disabled = true);
        if ($in.prop('checked') !== on) $in.prop('checked', on).trigger('change');
      });
      if (disabled) {
        frappe.msgprint(__('Roles for this user come from a Role Profile set on the user, so they cannot be changed here.'));
      } else if (missing.length) {
        frappe.msgprint(__('These Roles are not in the Roles list above: {0}', [missing.join(', ')]));
      }
      frm._module_access_key = null;
      render_module_access(frm);
    };
    $w.find('.ma-profile').on('click', function () {
      const p = profiles.find((x) => x.name === $(this).attr('data-profile'));
      if (!p) return;
      if (profile_state(p) === 'ma-profile-on') {
        // Untick this profile's Roles, except ones another fully ticked profile also needs.
        const keep = new Set(profiles.filter((o) => o !== p && profile_state(o) === 'ma-profile-on').flatMap((o) => o.roles));
        set_roles([], p.roles.filter((r) => !keep.has(r)));
      } else {
        set_roles(p.roles, []);
      }
    });
  };

  const fetch_map = _module_access_map_cache
    ? Promise.resolve(_module_access_map_cache)
    : frappe
        .xcall('auto_trust.module_access.get_workspace_access_map')
        .then((m) => (_module_access_map_cache = m || {}));
  const fetch_profiles = _module_access_profiles_cache
    ? Promise.resolve(_module_access_profiles_cache)
    : frappe
        .xcall('auto_trust.module_access.get_role_profiles')
        .then((p) => (_module_access_profiles_cache = p || []))
        .catch(() => (_module_access_profiles_cache = []));
  Promise.all([fetch_map, fetch_profiles]).then(([m, p]) => render(m, p));
}
