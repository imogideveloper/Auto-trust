// Email dialog (frappe.views.CommunicationComposer, every email sent from a form; user 2026-11-16): the attachments
// as one framed list instead of bare checkboxes: each file with its type badge (PDF, XLS...), its full name and
// an open link and an x (off this email's list; the file stays on the document), the ticked ones highlighted; above them how many are ticked and Select all / Clear; Add
// Attachment as a dashed button under them. The checkbox keeps Frappe's data-file-name, which Send reads. The
// switches beside them in a framed Options list of the same look (user: they hung loose next to it).
(() => {
	const Composer = frappe.views.CommunicationComposer;
	if (!Composer || Composer.prototype._auto_trust_attachments) return;
	Composer.prototype._auto_trust_attachments = true;

	// the badge of a file type: its extension, coloured by family
	const FAMILIES = {
		pdf: ["pdf"],
		sheet: ["xls", "xlsx", "csv", "ods"],
		doc: ["doc", "docx", "odt", "rtf", "txt"],
		image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"],
		archive: ["zip", "rar", "7z", "gz"],
	};
	const extension = (name) => (String(name || "").match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
	const family = (ext) => Object.keys(FAMILIES).find((key) => FAMILIES[key].includes(ext)) || "other";

	Composer.prototype.get_attachment_row = function (attachment, checked) {
		const name = attachment.file_name || "";
		const ext = extension(name);
		const esc = frappe.utils.escape_html;
		return $(`<label class="at-attach-item" title="${esc(name)}">
			<input type="checkbox" data-file-name="${esc(attachment.name)}" ${checked ? "checked" : ""}>
			<span class="at-attach-type at-attach-${family(ext)}">${esc((ext || "file").slice(0, 4).toUpperCase())}</span>
			<span class="at-attach-name">${esc(name)}</span>
			<a href="${esc(attachment.file_url || "")}" target="_blank" rel="noopener" class="at-attach-open" title="${__("Open")}">
				${frappe.utils.icon("external-link", "sm")}
			</a>
			<button type="button" class="at-attach-remove" title="${__("Remove from this email (the file stays on the document)")}">
				${frappe.utils.icon("close", "sm")}
			</button>
		</label>`);
	};

	const setup_attach = Composer.prototype.setup_attach;
	Composer.prototype.setup_attach = function () {
		setup_attach.call(this);
		const $wrapper = $(this.dialog.fields_dict.select_attachments.wrapper).addClass("at-attachments");
		$wrapper.children("label.control-label").replaceWith(`<div class="at-attach-head">
			<span class="control-label">${__("Attachments")}</span>
			<span class="at-attach-count"></span>
			<button type="button" class="btn btn-link btn-xs at-attach-all"></button>
		</div>`);
		$wrapper
			.find(".add-more-attachments button")
			.addClass("at-attach-add")
			.removeClass("btn-xs")
			.html(`${frappe.utils.icon("add", "sm")}<span>${__("Add Attachment")}</span>`);
		// the switches (Send me a copy, Read Receipt, Attach Document Print and its print format) beside them as a
		// framed Options list of the same look; the attachments the wider column
		const $options = $(this.dialog.fields_dict.send_me_a_copy?.wrapper).closest(".form-column");
		const $attach_column = $wrapper.closest(".form-column");
		// wide, as every email dialog: the attachments' full names, the print formats' full names
		this.dialog.$wrapper.find(".modal-dialog").addClass("modal-xl");
		if ($options.length && !$options.is($attach_column)) {
			$options.addClass("at-email-options").prepend(`<div class="at-attach-head"><span class="control-label">${__("Options")}</span></div>`);
			$options.css({ flex: "0 0 32%", maxWidth: "32%" });
			$attach_column.css({ flex: "0 0 68%", maxWidth: "68%" });
		}
		$wrapper.on("change", "[data-file-name]", () => this.at_attach_count());
		// x: the file off this email's list only (not deleted from the document; not listed again by a re-render)
		this._at_removed = new Set();
		$wrapper.on("click", ".at-attach-remove", (e) => {
			e.preventDefault();
			e.stopPropagation();
			const $row = $(e.currentTarget).closest(".at-attach-item");
			this._at_removed.add($row.find("[data-file-name]").attr("data-file-name"));
			$row.remove();
			this.at_attach_count();
		});
		$wrapper.on("click", ".at-attach-all", () => {
			const $boxes = $wrapper.find("[data-file-name]");
			$boxes.prop("checked", $boxes.filter(":checked").length < $boxes.length);
			this.at_attach_count();
		});
		this.at_attach_count();
	};

	const render_attachment_rows = Composer.prototype.render_attachment_rows;
	Composer.prototype.render_attachment_rows = function (attachment) {
		render_attachment_rows.call(this, attachment);
		// one just uploaded or attached again: listed again
		if (attachment) this._at_removed?.delete(attachment.name);
		const $list = $(this.dialog.fields_dict.select_attachments.wrapper).find(".attach-list");
		for (const name of this._at_removed || []) $list.find(`[data-file-name="${CSS.escape(name)}"]`).closest(".at-attach-item").remove();
		this.at_attach_count?.();
	};

	// "3 of 8 selected", Select all / Clear; the empty list says so
	Composer.prototype.at_attach_count = function () {
		const $wrapper = $(this.dialog?.fields_dict.select_attachments?.wrapper);
		const $boxes = $wrapper.find("[data-file-name]");
		const ticked = $boxes.filter(":checked").length;
		$wrapper.find(".at-attach-count").text($boxes.length ? __("{0} of {1} selected", [ticked, $boxes.length]) : "");
		$wrapper
			.find(".at-attach-all")
			.toggle($boxes.length > 1)
			.text(ticked < $boxes.length ? __("Select all") : __("Clear"));
		$wrapper.find(".attach-list").toggleClass("at-attach-empty", !$boxes.length).attr("data-empty", __("No attachments yet"));
		// the ticked ones highlighted (no :has on older browsers' rendering of labels)
		$boxes.each((_, box) => $(box).closest(".at-attach-item").toggleClass("at-attach-on", box.checked));
	};
})();
