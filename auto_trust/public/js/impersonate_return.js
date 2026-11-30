// While impersonating (user 2026-11-11), frappe's red "Impersonating <user>" pill in every page's header becomes the
// way back: "Kembali ke <admin>" on it, one click (impersonation.py stop_impersonating), the desk again as the admin.
(() => {
	const original = () => frappe.boot?.user?.impersonated_by;

	function back() {
		frappe.xcall("auto_trust.impersonation.stop_impersonating").then(() => {
			window.location.href = "/desk";
		});
	}

	function decorate() {
		if (!original()) return;
		document.querySelectorAll(".page-actions .indicator-pill.red:not(.at-imp-back)").forEach((pill) => {
			pill.classList.add("at-imp-back");
			pill.setAttribute("role", "button");
			pill.title = __("Kembali ke akun {0}", [original()]);
			pill.innerHTML = `${frappe.utils.escape_html(__("Sebagai {0}", [frappe.session.user_fullname || frappe.session.user]))}
				<span class="at-imp-back-link">${frappe.utils.escape_html(__("Kembali ke akun saya"))}</span>`;
			pill.addEventListener("click", back);
		});
	}

	let queued = false;
	new MutationObserver(() => {
		if (queued || !original()) return;
		queued = true;
		requestAnimationFrame(() => {
			queued = false;
			decorate();
		});
	}).observe(document.documentElement, { childList: true, subtree: true });
})();
