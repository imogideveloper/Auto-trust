def get_data():
	# the Delivery Note's Operation Type; the RFQ / Purchase Order's Deliver To
	return {
		"fieldname": "operation_type",
		"non_standard_fieldnames": {"Request for Quotation": "deliver_to", "Purchase Order": "deliver_to"},
		"transactions": [
			{"label": "Stock", "items": ["Delivery Note"]},
			{"label": "Purchasing", "items": ["Request for Quotation", "Purchase Order"]},
		],
	}
