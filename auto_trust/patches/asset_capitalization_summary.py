from auto_trust.asset_capitalization import refresh_all


def execute():
	"""fill the list summary (category, location, components) on the capitalizations made before it existed"""
	refresh_all()
