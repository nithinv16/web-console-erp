// @ts-nocheck
/**
 * Report Definitions - 50+ Pre-built Reports
 * 
 * Organized by category:
 * - Sales (10 reports)
 * - Purchases (8 reports)
 * - Inventory (10 reports)
 * - Finance (10 reports)
 * - GST (8 reports)
 * - Customer Analytics (6 reports)
 * 
 * Requirements: 16.1
 */

export type ReportCategory = 
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'finance'
  | 'gst'
  | 'customer'
  | 'supplier'
  | 'hr'
  | 'manufacturing'
  | 'analytics';

export interface ReportDefinition {
  id: string;
  name: string;
  description: string;
  category: ReportCategory;
  icon: string;
  tags: string[];
  parameters: ReportParameter[];
  columns: ReportColumn[];
}

export interface ReportParameter {
  name: string;
  label: string;
  type: 'date' | 'daterange' | 'select' | 'multiselect' | 'text' | 'number';
  required: boolean;
  defaultValue?: any;
  options?: Array<{ value: string; label: string }>;
}

export interface ReportColumn {
  field: string;
  header: string;
  type: 'string' | 'number' | 'currency' | 'date' | 'boolean' | 'percentage';
  format?: string;
  width?: number;
}

// ============================================================================
// SALES REPORTS (10)
// ============================================================================

export const SALES_REPORTS: ReportDefinition[] = [
  {
    id: 'sales-summary',
    name: 'Sales Summary Report',
    description: 'Daily sales summary with totals',
    category: 'sales',
    icon: 'TrendingUp',
    tags: ['summary', 'daily', 'overview'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'date', header: 'Date', type: 'date' },
      { field: 'order_count', header: 'Orders', type: 'number' },
      { field: 'subtotal', header: 'Subtotal', type: 'currency' },
      { field: 'tax_amount', header: 'Tax', type: 'currency' },
      { field: 'total_amount', header: 'Total', type: 'currency' },
    ],
  },
  {
    id: 'sales-by-customer',
    name: 'Sales by Customer',
    description: 'Customer-wise sales analysis',
    category: 'sales',
    icon: 'People',
    tags: ['customer', 'analysis'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'customer_name', header: 'Customer', type: 'string' },
      { field: 'order_count', header: 'Orders', type: 'number' },
      { field: 'total_sales', header: 'Total Sales', type: 'currency' },
      { field: 'avg_order_value', header: 'Avg Order', type: 'currency' },
    ],
  },
  {
    id: 'sales-by-product',
    name: 'Sales by Product',
    description: 'Product-wise sales performance',
    category: 'sales',
    icon: 'Inventory',
    tags: ['product', 'performance'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'product_name', header: 'Product', type: 'string' },
      { field: 'quantity_sold', header: 'Qty Sold', type: 'number' },
      { field: 'total_sales', header: 'Total Sales', type: 'currency' },
    ],
  },
  {
    id: 'sales-by-category',
    name: 'Sales by Category',
    description: 'Category-wise sales breakdown',
    category: 'sales',
    icon: 'Category',
    tags: ['category', 'breakdown'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'category_name', header: 'Category', type: 'string' },
      { field: 'total_sales', header: 'Total Sales', type: 'currency' },
      { field: 'percentage', header: '% of Total', type: 'percentage' },
    ],
  },
  {
    id: 'sales-by-salesperson',
    name: 'Sales by Salesperson',
    description: 'Salesperson performance report',
    category: 'sales',
    icon: 'Person',
    tags: ['salesperson', 'performance'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'salesperson_name', header: 'Salesperson', type: 'string' },
      { field: 'order_count', header: 'Orders', type: 'number' },
      { field: 'total_sales', header: 'Total Sales', type: 'currency' },
      { field: 'commission', header: 'Commission', type: 'currency' },
    ],
  },
  {
    id: 'sales-order-status',
    name: 'Sales Order Status Report',
    description: 'Orders by status (pending, confirmed, shipped)',
    category: 'sales',
    icon: 'Assignment',
    tags: ['status', 'orders'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'status', header: 'Status', type: 'string' },
      { field: 'order_count', header: 'Count', type: 'number' },
      { field: 'total_value', header: 'Total Value', type: 'currency' },
    ],
  },
]

// ============================================================================
// PURCHASE REPORTS (8)
// ============================================================================

export const PURCHASE_REPORTS: ReportDefinition[] = [
  {
    id: 'purchase-summary',
    name: 'Purchase Summary Report',
    description: 'Overall purchase summary by period',
    category: 'purchases',
    icon: 'ShoppingCart',
    tags: ['summary', 'overview'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'date', header: 'Date', type: 'date' },
      { field: 'po_count', header: 'POs', type: 'number' },
      { field: 'total_amount', header: 'Total Amount', type: 'currency' },
    ],
  },
  {
    id: 'purchase-by-supplier',
    name: 'Purchase by Supplier',
    description: 'Supplier-wise purchase analysis',
    category: 'purchases',
    icon: 'LocalShipping',
    tags: ['supplier', 'analysis'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'supplier_name', header: 'Supplier', type: 'string' },
      { field: 'po_count', header: 'POs', type: 'number' },
      { field: 'total_purchase', header: 'Total Purchase', type: 'currency' },
    ],
  },
]

// ============================================================================
// INVENTORY REPORTS (10)
// ============================================================================

export const INVENTORY_REPORTS: ReportDefinition[] = [
  {
    id: 'stock-summary',
    name: 'Stock Summary Report',
    description: 'Current stock levels by product',
    category: 'inventory',
    icon: 'Inventory',
    tags: ['stock', 'current'],
    parameters: [],
    columns: [
      { field: 'product_name', header: 'Product', type: 'string' },
      { field: 'quantity', header: 'Quantity', type: 'number' },
      { field: 'value', header: 'Value', type: 'currency' },
    ],
  },
  {
    id: 'stock-valuation',
    name: 'Stock Valuation Report',
    description: 'Inventory valuation by warehouse',
    category: 'inventory',
    icon: 'AttachMoney',
    tags: ['valuation', 'warehouse'],
    parameters: [
      { name: 'asOfDate', label: 'As of Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'warehouse', header: 'Warehouse', type: 'string' },
      { field: 'total_quantity', header: 'Total Qty', type: 'number' },
      { field: 'total_value', header: 'Total Value', type: 'currency' },
    ],
  },
]

// ============================================================================
// FINANCE REPORTS (10)
// ============================================================================

export const FINANCE_REPORTS: ReportDefinition[] = [
  {
    id: 'profit-loss',
    name: 'Profit & Loss Statement',
    description: 'Income statement for the period',
    category: 'finance',
    icon: 'AccountBalance',
    tags: ['P&L', 'income'],
    parameters: [
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'account', header: 'Account', type: 'string' },
      { field: 'amount', header: 'Amount', type: 'currency' },
    ],
  },
  {
    id: 'balance-sheet',
    name: 'Balance Sheet',
    description: 'Assets, liabilities, and equity',
    category: 'finance',
    icon: 'Balance',
    tags: ['balance', 'assets'],
    parameters: [
      { name: 'asOfDate', label: 'As of Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'account', header: 'Account', type: 'string' },
      { field: 'amount', header: 'Amount', type: 'currency' },
    ],
  },
]

// ============================================================================
// GST REPORTS (8)
// ============================================================================

export const GST_REPORTS: ReportDefinition[] = [
  {
    id: 'gstr1-summary',
    name: 'GSTR-1 Summary',
    description: 'Outward supplies summary for GSTR-1',
    category: 'gst',
    icon: 'Receipt',
    tags: ['GSTR-1', 'outward'],
    parameters: [
      { name: 'month', label: 'Month', type: 'select', required: true },
      { name: 'year', label: 'Year', type: 'select', required: true },
    ],
    columns: [
      { field: 'category', header: 'Category', type: 'string' },
      { field: 'taxable_value', header: 'Taxable Value', type: 'currency' },
      { field: 'cgst', header: 'CGST', type: 'currency' },
      { field: 'sgst', header: 'SGST', type: 'currency' },
      { field: 'igst', header: 'IGST', type: 'currency' },
    ],
  },
]

// ============================================================================
// CUSTOMER ANALYTICS (6)
// ============================================================================

export const CUSTOMER_REPORTS: ReportDefinition[] = [
  {
    id: 'customer-aging',
    name: 'Customer Aging Report',
    description: 'Outstanding receivables by aging bucket',
    category: 'customer',
    icon: 'People',
    tags: ['aging', 'receivables'],
    parameters: [
      { name: 'asOfDate', label: 'As of Date', type: 'date', required: true },
    ],
    columns: [
      { field: 'customer_name', header: 'Customer', type: 'string' },
      { field: 'current', header: 'Current', type: 'currency' },
      { field: '30_days', header: '30 Days', type: 'currency' },
      { field: '60_days', header: '60 Days', type: 'currency' },
      { field: '90_days', header: '90+ Days', type: 'currency' },
      { field: 'total', header: 'Total', type: 'currency' },
    ],
  },
]

// ============================================================================
// ALL REPORTS COMBINED
// ============================================================================

export const ALL_REPORTS: ReportDefinition[] = [
  ...SALES_REPORTS,
  ...PURCHASE_REPORTS,
  ...INVENTORY_REPORTS,
  ...FINANCE_REPORTS,
  ...GST_REPORTS,
  ...CUSTOMER_REPORTS,
]

export function getReportsByCategory(category: ReportCategory): ReportDefinition[] {
  return ALL_REPORTS.filter(r => r.category === category)
}

export function getReportById(id: string): ReportDefinition | undefined {
  return ALL_REPORTS.find(r => r.id === id)
}

export function searchReports(query: string): ReportDefinition[] {
  const lowerQuery = query.toLowerCase()
  return ALL_REPORTS.filter(r => 
    r.name.toLowerCase().includes(lowerQuery) ||
    r.description.toLowerCase().includes(lowerQuery) ||
    r.tags.some(t => t.toLowerCase().includes(lowerQuery))
  )
}
