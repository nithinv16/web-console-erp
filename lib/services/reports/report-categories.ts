// @ts-nocheck
/**
 * Report Categories
 * 
 * Defines report categories with metadata
 * Requirements: 16.1
 */

import { ReportCategory } from './report-definitions'

export interface CategoryInfo {
  id: ReportCategory
  label: string
  description: string
  icon: string
  color: string
  reportCount: number
}

export const REPORT_CATEGORIES: CategoryInfo[] = [
  {
    id: 'sales',
    label: 'Sales Reports',
    description: 'Sales orders, customer analysis, and revenue reports',
    icon: 'TrendingUp',
    color: '#4caf50',
    reportCount: 10,
  },
  {
    id: 'purchases',
    label: 'Purchase Reports',
    description: 'Purchase orders, supplier analysis, and procurement reports',
    icon: 'ShoppingCart',
    color: '#2196f3',
    reportCount: 8,
  },
  {
    id: 'inventory',
    label: 'Inventory Reports',
    description: 'Stock levels, valuation, and movement reports',
    icon: 'Inventory',
    color: '#ff9800',
    reportCount: 10,
  },
  {
    id: 'finance',
    label: 'Finance Reports',
    description: 'P&L, balance sheet, cash flow, and financial statements',
    icon: 'AccountBalance',
    color: '#9c27b0',
    reportCount: 10,
  },
  {
    id: 'gst',
    label: 'GST Reports',
    description: 'GSTR-1, GSTR-3B, tax liability, and compliance reports',
    icon: 'Receipt',
    color: '#f44336',
    reportCount: 8,
  },
  {
    id: 'customer',
    label: 'Customer Analytics',
    description: 'Customer aging, segmentation, and behavior analysis',
    icon: 'People',
    color: '#00bcd4',
    reportCount: 6,
  },
  {
    id: 'supplier',
    label: 'Supplier Reports',
    description: 'Supplier performance, aging, and payment reports',
    icon: 'LocalShipping',
    color: '#795548',
    reportCount: 5,
  },
  {
    id: 'hr',
    label: 'HR Reports',
    description: 'Employee, payroll, and attendance reports',
    icon: 'Work',
    color: '#607d8b',
    reportCount: 5,
  },
  {
    id: 'manufacturing',
    label: 'Manufacturing Reports',
    description: 'Production, BOM, and work order reports',
    icon: 'Factory',
    color: '#3f51b5',
    reportCount: 4,
  },
  {
    id: 'analytics',
    label: 'Business Analytics',
    description: 'KPIs, trends, and executive dashboards',
    icon: 'Analytics',
    color: '#e91e63',
    reportCount: 6,
  },
]

export function getCategoryInfo(category: ReportCategory): CategoryInfo | undefined {
  return REPORT_CATEGORIES.find(c => c.id === category)
}

export function getTotalReportCount(): number {
  return REPORT_CATEGORIES.reduce((sum, cat) => sum + cat.reportCount, 0)
}
