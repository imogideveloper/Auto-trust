// Reset Data: a red button at the bottom right of every screen, for the Administrator and imogi users only (frappe.boot
// .auto_trust_reset_data, see reset_data.py). It opens a dialog with the number of transactions per category;
// the ones ticked are deleted in the background (a backup first) once RESET is typed. Masters stay.
(() => {
	const METHOD = "auto_trust.reset_data";
	let polling = null;

	$(document).on("app_ready", add_button);
	$(add_button);

	function add_button() {
		if (!frappe.boot?.auto_trust_reset_data || document.getElementById("at-reset-data")) return;
		$(`<button id="at-reset-data" class="at-reset-data" type="button" title="${__("Delete transactions (masters stay)")}">
			${frappe.utils.icon("refresh", "sm")}<span>${__("Reset Data")}</span>
		</button>`)
			.appendTo(document.body)
			.on("click", open_dialog);
	}

	function open_dialog() {
		frappe.xcall(`${METHOD}.preview`).then(({ categories, status }) => {
			if (status?.state === "running") return show_progress();
			const fields = [
				{
					fieldtype: "HTML",
					options: `<div class="at-reset-intro">${__(
						"Deletes the transactions of the categories ticked: submitted ones are cancelled first, with their ledger entries. Masters (customers, suppliers, items, employees, accounts ...) stay. A backup is made first."
					)}</div>`,
				},
			];
			for (const [key, category] of Object.entries(categories)) {
				fields.push({
					fieldtype: "Check",
					fieldname: key,
					label: `${category.label} (${category.total})`,
					read_only: category.total ? 0 : 1,
					description: category.counts.map((c) => `${c.label}: ${c.count}`).join(" · ") || __("Nothing to delete"),
				});
			}
			fields.push(
				{ fieldtype: "Section Break" },
				{ fieldtype: "Data", fieldname: "confirm", label: __("Type RESET to confirm"), reqd: 1 }
			);
			const dialog = new frappe.ui.Dialog({
				title: __("Reset Data"),
				fields,
				primary_action_label: __("Delete Transactions"),
				primary_action(values) {
					const chosen = Object.keys(categories).filter((key) => values[key]);
					if (!chosen.length) return frappe.msgprint(__("Choose at least one category."));
					if (values.confirm.trim() !== "RESET") return frappe.msgprint(__("Type RESET to confirm."));
					frappe.xcall(`${METHOD}.reset`, { categories: chosen, confirm: values.confirm }).then(() => {
						dialog.hide();
						show_progress();
					});
				},
			});
			dialog.get_primary_btn().removeClass("btn-primary").addClass("btn-danger");
			dialog.show();
		});
	}

	// progress: asked every 2 seconds while the job runs, then the result
	function show_progress() {
		const dialog = new frappe.ui.Dialog({ title: __("Reset Data"), fields: [{ fieldtype: "HTML", fieldname: "body" }] });
		const stop = () => {
			clearInterval(polling);
			polling = null;
		};
		const render = (status) => {
			let html;
			if (!status || status.state === "running") {
				html = `<div class="at-reset-running">${__("Deleting")}… <b>${frappe.utils.escape_html(status?.step || "")}</b></div>`;
			} else if (status.state === "done") {
				const rows = Object.entries(status.deleted || {})
					.map(([doctype, count]) => `<tr><td>${__(doctype)}</td><td class="text-right">${count}</td></tr>`)
					.join("");
				const failed = (status.failed || [])
					.map((f) => `<li><b>${__(f.doctype)} ${frappe.utils.escape_html(f.name)}</b>: ${frappe.utils.escape_html(f.error)}</li>`)
					.join("");
				html = `<p>${rows ? __("Deleted:") : __("Nothing was deleted.")}</p>
					${rows ? `<table class="table table-sm at-reset-table">${rows}</table>` : ""}
					${status.failed_count ? `<p class="text-danger">${__("Not deleted ({0}):", [status.failed_count])}</p><ul>${failed}</ul>` : ""}
					<p class="text-muted small">${__("Backup")}: ${frappe.utils.escape_html(status.backup || "")}</p>`;
			} else if (status.state === "none") {
				html = `<p>${__("No reset is running. The last one's result is no longer kept; its backup is in ~/backups.")}</p>`;
			} else {
				html = `<p class="text-danger">${__("Reset failed")}: ${frappe.utils.escape_html(status.error || "")}</p>`;
			}
			dialog.fields_dict.body.$wrapper.html(html);
			if (status && status.state !== "running") stop();
		};
		dialog.show();
		render(null);
		stop();
		// no status (none started, or the cache cleared): said so, not "Deleting…" for ever
		const ask = () => frappe.xcall(`${METHOD}.status`).then((status) => render(status || { state: "none" }));
		ask();
		polling = setInterval(ask, 2000);
		dialog.onhide = stop;
	}
})();
