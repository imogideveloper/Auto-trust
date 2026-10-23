# Copyright (c) 2026, Auto Trust and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class OperationType(Document):
	def autoname(self):
		# "<warehouse name>: <operation>", e.g. "AAT-002 Kalimalang: Delivery Orders" (as in Odoo)
		warehouse_name = frappe.db.get_value("Warehouse", self.warehouse, "warehouse_name") or self.warehouse
		self.name = f"{warehouse_name}: {self.operation}"
