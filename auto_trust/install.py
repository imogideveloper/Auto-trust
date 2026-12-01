import frappe

# The patches that set Auto Trust up (masters and settings, each made only where missing): a fresh install marks
# every patch done without running it, so on a new site these are run here instead; in this order (the Head Office
# branch before the warehouses grouped by type). Not the ones that move data already there (book_sales_..., ...).
SETUP_PATCHES = (
	"create_ho_branch",
	"indonesia_provinces_and_cities",
	"enable_geolocation_tracking",
	"create_sales_channels",
	"warehouse_type_groups",
	"payment_difference_types",
	"used_car_tax",
	"purchase_tax_rules",
	"user_impersonate_system_manager",
)


def after_install():
	run_setup_patches()


def after_setup_wizard(args=None):
	"""(setup_wizard_complete) again once the company is made: the tax and payment ones are per company, which a
	fresh install has none of yet."""
	run_setup_patches()


def run_setup_patches():
	for patch in SETUP_PATCHES:
		frappe.get_attr(f"auto_trust.patches.{patch}.execute")()
