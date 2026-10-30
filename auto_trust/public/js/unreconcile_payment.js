// Unreconcile Payment at Auto Trust: one label column for the form; the Total Unlinked under the lines in line
// with their Amount column, on a tinted block
frappe.ui.form.on("Unreconcile Payment", {
	refresh(frm) {
		auto_trust.align_label_column(frm);
		auto_trust.align_totals_under_column(frm, [
			{ grid: "allocations", column: "allocated_amount", sections: ["totals_section"], raise_beside_footer: true, block: true },
		]);
	},
});
