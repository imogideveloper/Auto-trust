from auto_trust.sales_invoice import refresh_items_summary


def execute():
	"""fill the list's Unit / Item on the invoices made before it existed"""
	refresh_items_summary()
