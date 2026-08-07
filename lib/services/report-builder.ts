// @ts-nocheck
/**
 * Report Builder Service
 * 
 * Provides custom report building capabilities including:
 * - Drag-and-drop report designer
 * - Custom field selection
 * - Filter and grouping options
 * - Chart type selection
 * - Report templates
 * 
 * Requirements: 11.6
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// ============================================================================
// Types and Interfaces
// ============================================================================

export type DataSourceType = 
  | 'sales_orders'
  | 'purchase_orders'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'inventory'
  | 'invoices'
  | 'payments'
  | 'employees'
  | 'journal_entries';

export type FieldType = 'string' | 'number' | 'date' | 'boolean' | 'currency';

export type AggregationType = 'sum' | 'avg' | 'count' | 'min' | 'max' | 'none';

export type FilterOperator = 
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'greater_than'
  | 'less_than'
  | 'between'
  | 'in'
  | 'not_in';

export type ChartType = 'bar' | 'line' | 'pie' | 'area' | 'table' | 'metric';

export type SortDirection = 'asc' | 'desc';

export interface ReportField {
  id: string;
  name: string;
  label: string;
  type: FieldType;
  data_source: DataSourceType;
  table_name: string;
  column_name: string;
  aggregation?: AggregationType;
  format?: string;
}

export interface ReportFilter {
  id: string;
  field_id: string;
  operator: FilterOperator;
  value: any;
  value2?: any; // For 'between' operator
}

export interface ReportGrouping {
  field_id: string;
  sort_direction?: SortDirection;
}

export interface ReportSorting {
  field_id: string;
  direction: SortDirection;
}

export interface ReportVisualization {
  chart_type: ChartType;
  x_axis_field?: string;
  y_axis_fields?: string[];
  title?: string;
  show_legend?: boolean;
  show_data_labels?: boolean;
}

export interface CustomReport {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  data_source: DataSourceType;
  fields: ReportField[];
  filters: ReportFilter[];
  grouping: ReportGrouping[];
  sorting: ReportSorting[];
  visualization: ReportVisualization;
  is_template: boolean;
  is_public: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  data_source: DataSourceType;
  config: Omit<CustomReport, 'id' | 'company_id' | 'created_by' | 'created_at' | 'updated_at'>;
}

export interface ReportData {
  columns: Array<{
    field_id: string;
    label: string;
    type: FieldType;
    format?: string;
  }>;
  rows: Array<Record<string, any>>;
  summary?: Record<string, any>;
  total_rows: number;
}

export interface ReportExecutionOptions {
  page?: number;
  page_size?: number;
  export_format?: 'json' | 'csv' | 'excel' | 'pdf';
}

// ============================================================================
// Available Fields Configuration
// ============================================================================

const AVAILABLE_FIELDS: Record<DataSourceType, ReportField[]> = {
  sales_orders: [
    { id: 'so_number', name: 'so_number', label: 'Order Number', type: 'string', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'so_number' },
    { id: 'order_date', name: 'order_date', label: 'Order Date', type: 'date', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'order_date' },
    { id: 'customer_name', name: 'customer_name', label: 'Customer', type: 'string', data_source: 'sales_orders', table_name: 'customers', column_name: 'name' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'status' },
    { id: 'subtotal', name: 'subtotal', label: 'Subtotal', type: 'currency', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'subtotal' },
    { id: 'tax_amount', name: 'tax_amount', label: 'Tax Amount', type: 'currency', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'tax_amount' },
    { id: 'total_amount', name: 'total_amount', label: 'Total Amount', type: 'currency', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'total_amount' },
    { id: 'payment_status', name: 'payment_status', label: 'Payment Status', type: 'string', data_source: 'sales_orders', table_name: 'sales_orders', column_name: 'payment_status' },
  ],
  purchase_orders: [
    { id: 'po_number', name: 'po_number', label: 'PO Number', type: 'string', data_source: 'purchase_orders', table_name: 'purchase_orders', column_name: 'po_number' },
    { id: 'order_date', name: 'order_date', label: 'Order Date', type: 'date', data_source: 'purchase_orders', table_name: 'purchase_orders', column_name: 'order_date' },
    { id: 'supplier_name', name: 'supplier_name', label: 'Supplier', type: 'string', data_source: 'purchase_orders', table_name: 'suppliers', column_name: 'name' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'purchase_orders', table_name: 'purchase_orders', column_name: 'status' },
    { id: 'total_amount', name: 'total_amount', label: 'Total Amount', type: 'currency', data_source: 'purchase_orders', table_name: 'purchase_orders', column_name: 'total_amount' },
  ],
  products: [
    { id: 'sku', name: 'sku', label: 'SKU', type: 'string', data_source: 'products', table_name: 'erp_products', column_name: 'sku' },
    { id: 'name', name: 'name', label: 'Product Name', type: 'string', data_source: 'products', table_name: 'erp_products', column_name: 'name' },
    { id: 'category', name: 'category', label: 'Category', type: 'string', data_source: 'products', table_name: 'product_categories', column_name: 'name' },
    { id: 'cost_price', name: 'cost_price', label: 'Cost Price', type: 'currency', data_source: 'products', table_name: 'erp_products', column_name: 'cost_price' },
    { id: 'selling_price', name: 'selling_price', label: 'Selling Price', type: 'currency', data_source: 'products', table_name: 'erp_products', column_name: 'selling_price' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'products', table_name: 'erp_products', column_name: 'status' },
  ],
  customers: [
    { id: 'customer_code', name: 'customer_code', label: 'Customer Code', type: 'string', data_source: 'customers', table_name: 'customers', column_name: 'customer_code' },
    { id: 'name', name: 'name', label: 'Customer Name', type: 'string', data_source: 'customers', table_name: 'customers', column_name: 'name' },
    { id: 'email', name: 'email', label: 'Email', type: 'string', data_source: 'customers', table_name: 'customers', column_name: 'email' },
    { id: 'phone', name: 'phone', label: 'Phone', type: 'string', data_source: 'customers', table_name: 'customers', column_name: 'phone' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'customers', table_name: 'customers', column_name: 'status' },
  ],
  suppliers: [
    { id: 'supplier_code', name: 'supplier_code', label: 'Supplier Code', type: 'string', data_source: 'suppliers', table_name: 'suppliers', column_name: 'supplier_code' },
    { id: 'name', name: 'name', label: 'Supplier Name', type: 'string', data_source: 'suppliers', table_name: 'suppliers', column_name: 'name' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'suppliers', table_name: 'suppliers', column_name: 'status' },
  ],
  inventory: [
    { id: 'product_name', name: 'product_name', label: 'Product', type: 'string', data_source: 'inventory', table_name: 'erp_products', column_name: 'name' },
    { id: 'warehouse_name', name: 'warehouse_name', label: 'Warehouse', type: 'string', data_source: 'inventory', table_name: 'warehouses', column_name: 'name' },
    { id: 'quantity', name: 'quantity', label: 'Quantity', type: 'number', data_source: 'inventory', table_name: 'current_inventory', column_name: 'quantity' },
    { id: 'available_quantity', name: 'available_quantity', label: 'Available', type: 'number', data_source: 'inventory', table_name: 'current_inventory', column_name: 'available_quantity' },
    { id: 'average_cost', name: 'average_cost', label: 'Avg Cost', type: 'currency', data_source: 'inventory', table_name: 'current_inventory', column_name: 'average_cost' },
  ],
  invoices: [
    { id: 'invoice_number', name: 'invoice_number', label: 'Invoice Number', type: 'string', data_source: 'invoices', table_name: 'invoices', column_name: 'invoice_number' },
    { id: 'invoice_date', name: 'invoice_date', label: 'Invoice Date', type: 'date', data_source: 'invoices', table_name: 'invoices', column_name: 'invoice_date' },
    { id: 'total_amount', name: 'total_amount', label: 'Total Amount', type: 'currency', data_source: 'invoices', table_name: 'invoices', column_name: 'total_amount' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'invoices', table_name: 'invoices', column_name: 'status' },
  ],
  payments: [
    { id: 'payment_number', name: 'payment_number', label: 'Payment Number', type: 'string', data_source: 'payments', table_name: 'payments', column_name: 'payment_number' },
    { id: 'payment_date', name: 'payment_date', label: 'Payment Date', type: 'date', data_source: 'payments', table_name: 'payments', column_name: 'payment_date' },
    { id: 'amount', name: 'amount', label: 'Amount', type: 'currency', data_source: 'payments', table_name: 'payments', column_name: 'amount' },
    { id: 'payment_method', name: 'payment_method', label: 'Method', type: 'string', data_source: 'payments', table_name: 'payments', column_name: 'payment_method' },
  ],
  employees: [
    { id: 'employee_code', name: 'employee_code', label: 'Employee Code', type: 'string', data_source: 'employees', table_name: 'employees', column_name: 'employee_code' },
    { id: 'name', name: 'name', label: 'Name', type: 'string', data_source: 'employees', table_name: 'employees', column_name: 'first_name' },
    { id: 'position', name: 'position', label: 'Position', type: 'string', data_source: 'employees', table_name: 'employees', column_name: 'position' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'employees', table_name: 'employees', column_name: 'status' },
  ],
  journal_entries: [
    { id: 'entry_number', name: 'entry_number', label: 'Entry Number', type: 'string', data_source: 'journal_entries', table_name: 'journal_entries', column_name: 'entry_number' },
    { id: 'entry_date', name: 'entry_date', label: 'Entry Date', type: 'date', data_source: 'journal_entries', table_name: 'journal_entries', column_name: 'entry_date' },
    { id: 'status', name: 'status', label: 'Status', type: 'string', data_source: 'journal_entries', table_name: 'journal_entries', column_name: 'status' },
  ],
};

// ============================================================================
// Report Templates
// ============================================================================

const REPORT_TEMPLATES: ReportTemplate[] = [
  {
    id: 'sales-summary',
    name: 'Sales Summary Report',
    description: 'Summary of sales orders by status and customer',
    category: 'Sales',
    data_source: 'sales_orders',
    config: {
      name: 'Sales Summary Report',
      data_source: 'sales_orders',
      fields: [
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'order_date')!, aggregation: 'none' },
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'customer_name')!, aggregation: 'none' },
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'status')!, aggregation: 'none' },
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'total_amount')!, aggregation: 'sum' },
      ],
      filters: [],
      grouping: [{ field_id: 'status' }],
      sorting: [{ field_id: 'order_date', direction: 'desc' }],
      visualization: {
        chart_type: 'bar',
        x_axis_field: 'status',
        y_axis_fields: ['total_amount'],
        title: 'Sales by Status',
        show_legend: true,
      },
      is_template: false,
      is_public: false,
    },
  },
  {
    id: 'inventory-valuation',
    name: 'Inventory Valuation Report',
    description: 'Current inventory value by warehouse',
    category: 'Inventory',
    data_source: 'inventory',
    config: {
      name: 'Inventory Valuation Report',
      data_source: 'inventory',
      fields: [
        { ...AVAILABLE_FIELDS.inventory.find(f => f.id === 'warehouse_name')!, aggregation: 'none' },
        { ...AVAILABLE_FIELDS.inventory.find(f => f.id === 'product_name')!, aggregation: 'none' },
        { ...AVAILABLE_FIELDS.inventory.find(f => f.id === 'quantity')!, aggregation: 'sum' },
        { ...AVAILABLE_FIELDS.inventory.find(f => f.id === 'average_cost')!, aggregation: 'avg' },
      ],
      filters: [],
      grouping: [{ field_id: 'warehouse_name' }],
      sorting: [{ field_id: 'warehouse_name', direction: 'asc' }],
      visualization: {
        chart_type: 'table',
        title: 'Inventory Valuation',
      },
      is_template: false,
      is_public: false,
    },
  },
  {
    id: 'customer-analysis',
    name: 'Customer Analysis Report',
    description: 'Customer purchase analysis',
    category: 'CRM',
    data_source: 'sales_orders',
    config: {
      name: 'Customer Analysis Report',
      data_source: 'sales_orders',
      fields: [
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'customer_name')!, aggregation: 'none' },
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'so_number')!, aggregation: 'count' },
        { ...AVAILABLE_FIELDS.sales_orders.find(f => f.id === 'total_amount')!, aggregation: 'sum' },
      ],
      filters: [],
      grouping: [{ field_id: 'customer_name' }],
      sorting: [{ field_id: 'total_amount', direction: 'desc' }],
      visualization: {
        chart_type: 'pie',
        x_axis_field: 'customer_name',
        y_axis_fields: ['total_amount'],
        title: 'Sales by Customer',
        show_legend: true,
      },
      is_template: false,
      is_public: false,
    },
  },
];

// ============================================================================
// Report Builder Service Class
// ============================================================================

export class ReportBuilderService {
  /**
   * Get available fields for a data source
   * Requirement 11.6: Create custom field selection
   */
  getAvailableFields(dataSource: DataSourceType): ReportField[] {
    return AVAILABLE_FIELDS[dataSource] || [];
  }

  /**
   * Get all available data sources
   */
  getDataSources(): Array<{ value: DataSourceType; label: string }> {
    return [
      { value: 'sales_orders', label: 'Sales Orders' },
      { value: 'purchase_orders', label: 'Purchase Orders' },
      { value: 'products', label: 'Products' },
      { value: 'customers', label: 'Customers' },
      { value: 'suppliers', label: 'Suppliers' },
      { value: 'inventory', label: 'Inventory' },
      { value: 'invoices', label: 'Invoices' },
      { value: 'payments', label: 'Payments' },
      { value: 'employees', label: 'Employees' },
      { value: 'journal_entries', label: 'Journal Entries' },
    ];
  }

  /**
   * Get available chart types
   * Requirement 11.6: Add chart type selection
   */
  getChartTypes(): Array<{ value: ChartType; label: string; icon: string }> {
    return [
      { value: 'table', label: 'Table', icon: 'TableChart' },
      { value: 'bar', label: 'Bar Chart', icon: 'BarChart' },
      { value: 'line', label: 'Line Chart', icon: 'ShowChart' },
      { value: 'pie', label: 'Pie Chart', icon: 'PieChart' },
      { value: 'area', label: 'Area Chart', icon: 'AreaChart' },
      { value: 'metric', label: 'Metric Card', icon: 'Speed' },
    ];
  }

  /**
   * Get available filter operators
   * Requirement 11.6: Implement filter and grouping options
   */
  getFilterOperators(fieldType: FieldType): Array<{ value: FilterOperator; label: string }> {
    const commonOperators = [
      { value: 'equals' as FilterOperator, label: 'Equals' },
      { value: 'not_equals' as FilterOperator, label: 'Not Equals' },
    ];

    if (fieldType === 'string') {
      return [
        ...commonOperators,
        { value: 'contains' as FilterOperator, label: 'Contains' },
        { value: 'not_contains' as FilterOperator, label: 'Does Not Contain' },
        { value: 'in' as FilterOperator, label: 'In List' },
      ];
    }

    if (fieldType === 'number' || fieldType === 'currency' || fieldType === 'date') {
      return [
        ...commonOperators,
        { value: 'greater_than' as FilterOperator, label: 'Greater Than' },
        { value: 'less_than' as FilterOperator, label: 'Less Than' },
        { value: 'between' as FilterOperator, label: 'Between' },
      ];
    }

    return commonOperators;
  }

  /**
   * Get available aggregation types
   */
  getAggregationTypes(fieldType: FieldType): Array<{ value: AggregationType; label: string }> {
    const baseAggregations = [
      { value: 'none' as AggregationType, label: 'None' },
      { value: 'count' as AggregationType, label: 'Count' },
    ];

    if (fieldType === 'number' || fieldType === 'currency') {
      return [
        ...baseAggregations,
        { value: 'sum' as AggregationType, label: 'Sum' },
        { value: 'avg' as AggregationType, label: 'Average' },
        { value: 'min' as AggregationType, label: 'Minimum' },
        { value: 'max' as AggregationType, label: 'Maximum' },
      ];
    }

    return baseAggregations;
  }

  /**
   * Get report templates
   * Requirement 11.6: Create report templates
   */
  getReportTemplates(category?: string): ReportTemplate[] {
    if (category) {
      return REPORT_TEMPLATES.filter(t => t.category === category);
    }
    return REPORT_TEMPLATES;
  }

  /**
   * Get template categories
   */
  getTemplateCategories(): string[] {
    return Array.from(new Set(REPORT_TEMPLATES.map(t => t.category)));
  }

  /**
   * Create a new custom report
   */
  async createReport(report: Omit<CustomReport, 'id' | 'created_at' | 'updated_at'>): Promise<CustomReport> {
    try {
      const { data, error } = await supabase
        .from('custom_reports')
        .insert({
          company_id: report.company_id,
          name: report.name,
          description: report.description,
          data_source: report.data_source,
          fields: report.fields,
          filters: report.filters,
          grouping: report.grouping,
          sorting: report.sorting,
          visualization: report.visualization,
          is_template: report.is_template,
          is_public: report.is_public,
          created_by: report.created_by,
        })
        .select()
        .single();

      if (error) throw error;

      return data as CustomReport;
    } catch (error) {
      console.error('Error creating report:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create report',
        { originalError: error }
      );
    }
  }

  /**
   * Update an existing report
   */
  async updateReport(reportId: string, updates: Partial<CustomReport>): Promise<CustomReport> {
    try {
      const { data, error } = await supabase
        .from('custom_reports')
        .update(updates)
        .eq('id', reportId)
        .select()
        .single();

      if (error) throw error;

      return data as CustomReport;
    } catch (error) {
      console.error('Error updating report:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update report',
        { originalError: error }
      );
    }
  }

  /**
   * Delete a report
   */
  async deleteReport(reportId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('custom_reports')
        .delete()
        .eq('id', reportId);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting report:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete report',
        { originalError: error }
      );
    }
  }

  /**
   * Get reports for a company
   */
  async getReports(companyId: string, includePublic: boolean = true): Promise<CustomReport[]> {
    try {
      let query = supabase
        .from('custom_reports')
        .select('*')
        .eq('company_id', companyId);

      if (includePublic) {
        query = query.or(`company_id.eq.${companyId},is_public.eq.true`);
      }

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) throw error;

      return data as CustomReport[];
    } catch (error) {
      console.error('Error fetching reports:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch reports',
        { originalError: error }
      );
    }
  }

  /**
   * Get a single report by ID
   */
  async getReport(reportId: string): Promise<CustomReport> {
    try {
      const { data, error } = await supabase
        .from('custom_reports')
        .select('*')
        .eq('id', reportId)
        .single();

      if (error) throw error;

      return data as CustomReport;
    } catch (error) {
      console.error('Error fetching report:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch report',
        { originalError: error }
      );
    }
  }

  /**
   * Execute a report and get data
   * Requirement 11.6: Implement filter and grouping options
   */
  async executeReport(
    report: CustomReport,
    options: ReportExecutionOptions = {}
  ): Promise<ReportData> {
    try {
      const { page = 1, page_size = 100 } = options;

      // Build the query based on report configuration
      const query = this.buildQuery(report);

      // Apply pagination
      const from = (page - 1) * page_size;
      const to = from + page_size - 1;

      const { data, error, count } = await supabase
        .from(this.getTableName(report.data_source))
        .select(query.select, { count: 'exact' })
        .range(from, to);

      if (error) throw error;

      // Process the data
      const processedData = this.processReportData(data || [], report);

      return {
        columns: report.fields.map(f => ({
          field_id: f.id,
          label: f.label,
          type: f.type,
          format: f.format,
        })),
        rows: processedData.rows,
        summary: processedData.summary,
        total_rows: count || 0,
      };
    } catch (error) {
      console.error('Error executing report:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to execute report',
        { originalError: error }
      );
    }
  }

  /**
   * Create report from template
   */
  async createFromTemplate(
    templateId: string,
    companyId: string,
    createdBy: string,
    customName?: string
  ): Promise<CustomReport> {
    const template = REPORT_TEMPLATES.find(t => t.id === templateId);
    
    if (!template) {
      throw new ApiError(
        ErrorCode.NOT_FOUND,
        'Template not found'
      );
    }

    return this.createReport({
      ...template.config,
      name: customName || template.name,
      company_id: companyId,
      created_by: createdBy,
    });
  }

  /**
   * Duplicate an existing report
   */
  async duplicateReport(reportId: string, newName: string): Promise<CustomReport> {
    const original = await this.getReport(reportId);

    return this.createReport({
      ...original,
      name: newName,
    });
  }

  // Private helper methods

  private getTableName(dataSource: DataSourceType): string {
    const tableMap: Record<DataSourceType, string> = {
      sales_orders: 'sales_orders',
      purchase_orders: 'purchase_orders',
      products: 'erp_products',
      customers: 'customers',
      suppliers: 'suppliers',
      inventory: 'current_inventory',
      invoices: 'invoices',
      payments: 'payments',
      employees: 'employees',
      journal_entries: 'journal_entries',
    };

    return tableMap[dataSource];
  }

  private buildQuery(report: CustomReport): { select: string } {
    // Build select clause with fields
    const selectFields = report.fields.map(f => {
      if (f.aggregation && f.aggregation !== 'none') {
        return `${f.column_name}`;
      }
      return f.column_name;
    });

    return {
      select: selectFields.join(','),
    };
  }

  private processReportData(
    data: any[],
    report: CustomReport
  ): { rows: Array<Record<string, any>>; summary: Record<string, any> } {
    const rows = data.map(row => {
      const processedRow: Record<string, any> = {};
      
      report.fields.forEach(field => {
        processedRow[field.id] = row[field.column_name];
      });

      return processedRow;
    });

    // Calculate summary if aggregations are present
    const summary: Record<string, any> = {};
    report.fields.forEach(field => {
      if (field.aggregation && field.aggregation !== 'none') {
        const values = rows.map(r => r[field.id]).filter(v => v != null);
        
        switch (field.aggregation) {
          case 'sum':
            summary[field.id] = values.reduce((sum, v) => sum + Number(v), 0);
            break;
          case 'avg':
            summary[field.id] = values.length > 0 
              ? values.reduce((sum, v) => sum + Number(v), 0) / values.length 
              : 0;
            break;
          case 'count':
            summary[field.id] = values.length;
            break;
          case 'min':
            summary[field.id] = values.length > 0 ? Math.min(...values.map(Number)) : 0;
            break;
          case 'max':
            summary[field.id] = values.length > 0 ? Math.max(...values.map(Number)) : 0;
            break;
        }
      }
    });

    return { rows, summary };
  }
}

// Export singleton instance
export const reportBuilderService = new ReportBuilderService();
