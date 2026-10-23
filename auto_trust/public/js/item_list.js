// extends ERPNext's frappe.listview_settings["Item"] (item_list.js), loaded before this file
// (wrapped: list scripts run as global <script>s and may run again)
(() => {
	// Item categories (custom Check fields): Image view placeholder icon and badge
	const CATEGORIES = [
		{ fieldname: "is_car", label: "Car", icon: "car", color: "#2d7ff9" },
		{ fieldname: "is_service", label: "Service", icon: "wrench", color: "#e8590c" },
		{ fieldname: "is_accessory", label: "Accessory", icon: "package", color: "#2f9e44" },
		{ fieldname: "is_bundle", label: "Bundle", icon: "gift", color: "#9c36b5" },
	];

	Object.assign((frappe.listview_settings["Item"] ||= {}), {
		quick_filters: [
			{
				exclusive: true,
				items: [
					{ label: "Is Car", filters: [["is_car", "=", 1]] },
					{ label: "Is Service", filters: [["is_service", "=", 1]] },
					{ label: "Is Accessory", filters: [["is_accessory", "=", 1]] },
					{ label: "Is Bundle", filters: [["is_bundle", "=", 1]] },
				],
			},
			{
				items: [
					{ label: "Can be Sold", filters: [["is_sales_item", "=", 1]] },
					{ label: "Can be Purchased", filters: [["is_purchase_item", "=", 1]] },
					{ label: "Stock Item", filters: [["is_stock_item", "=", 1]] },
				],
			},
			{
				items: [{ label: "Has Variants", filters: [["has_variants", "=", 1]] }],
			},
			{
				items: [{ label: "Archived", filters: [["disabled", "=", 1]] }],
			},
		],

		// "Group By" button, List view (list_group_by.js)
		group_by_levels: {
			fields: [
				"item_group",
				"brand",
				"vehicle_model",
				"vehicle_type",
				"car_type",
				"transmission",
				"fuel_type",
				"showroom",
				"reservation_state",
				"opname_status",
				"stock_uom",
				"is_stock_item",
				"disabled",
			],
		},

		// Image view cards (image_view_cards.js)
		image_view: {
			fields: [
				"item_code",
				"item_group",
				"stock_uom",
				"standard_rate",
				"is_stock_item",
				"disabled",
				...CATEGORIES.map((c) => c.fieldname),
			],
			load: load_prices_and_stock,
			placeholder: (doc) => {
				const category = get_category(doc);
				return category
					? { icon: category.icon, color: category.color }
					: { icon: "package", color: "var(--gray-500)" };
			},
			subtitle: (doc) => (doc.item_name && doc.item_name !== doc.name ? doc.name : ""),
			details: (doc, { prices = {}, stock = {} }) => {
				const category = get_category(doc);
				const price = prices[doc.name] || (doc.standard_rate && { rate: doc.standard_rate });
				const badges = [
					category &&
						`<span class="at-card-badge" style="--at-card-color: ${category.color}">${__(
							category.label
						)}</span>`,
					doc.disabled && `<span class="at-card-badge at-card-badge-off">${__("Disabled")}</span>`,
				].filter(Boolean);

				const qty = stock[doc.name] || 0;
				const stock_html = doc.is_stock_item
					? `<span class="${qty > 0 ? "at-card-in-stock" : "at-card-no-stock"}">${__(
							"Stock"
					  )}: ${format_number(qty, null, 0)} ${frappe.utils.escape_html(
							__(doc.stock_uom || "")
					  )}</span>`
					: "";

				return `
					<div class="at-card-badges">${badges.join("")}</div>
					<div class="at-card-price">${
						price ? format_currency(price.rate, price.currency, 0) : `<span class="text-muted">-</span>`
					}</div>
					<div class="at-card-meta">
						<span class="ellipsis">${frappe.utils.escape_html(__(doc.item_group || ""))}</span>
						${stock_html}
					</div>`;
			},
		},
	});

	function get_category(doc) {
		return CATEGORIES.find((c) => doc[c.fieldname]);
	}

	// selling price from the default selling price list, stock summed over warehouses
	async function load_prices_and_stock(items) {
		const names = items.map((d) => d.name);
		if (!names.length) return {};
		const price_list = frappe.defaults.get_default("selling_price_list");

		const [prices, bins] = await Promise.all([
			price_list && frappe.model.can_read("Item Price")
				? frappe.db.get_list("Item Price", {
						fields: ["item_code", "price_list_rate", "currency"],
						filters: { price_list, item_code: ["in", names] },
						limit: 1000,
				  })
				: [],
			frappe.model.can_read("Bin")
				? frappe.db.get_list("Bin", {
						fields: ["item_code", "actual_qty"],
						filters: { item_code: ["in", names] },
						limit: 5000,
				  })
				: [],
		]);

		const extra = { prices: {}, stock: {} };
		(prices || []).forEach((p) => {
			extra.prices[p.item_code] = { rate: p.price_list_rate, currency: p.currency };
		});
		(bins || []).forEach((b) => {
			extra.stock[b.item_code] = (extra.stock[b.item_code] || 0) + flt(b.actual_qty);
		});
		return extra;
	}
})();
