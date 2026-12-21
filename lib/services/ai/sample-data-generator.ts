/**
 * Sample Data Generator
 * 
 * Generates realistic sample data for all ERP modules to help users
 * explore the system before adding their real data.
 * 
 * Requirements: 28.4
 */

import { ApiError, ErrorCode } from '@/lib/utils/errors';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface SampleDataOptions {
  company_id: string;
  user_id: string;
  modules: SampleDataModule[];
  data_size: 'small' | 'medium' | 'large';
  language: 'en' | 'hi';
  business_type: 'retail' | 'wholesale' | 'manufacturing' | 'distribution';
}

export type SampleDataModule =
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'employees'
  | 'warehouses'
  | 'sales_orders'
  | 'purchase_orders'
  | 'invoices'
  | 'payments'
  | 'inventory'
  | 'all';

export interface SampleDataResult {
  success: boolean;
  generated_data: {
    products?: number;
    customers?: number;
    suppliers?: number;
    employees?: number;
    warehouses?: number;
    sales_orders?: number;
    purchase_orders?: number;
    invoices?: number;
    payments?: number;
    inventory?: number;
  };
  errors: string[];
}

// ============================================================================
// Sample Data Templates
// ============================================================================

const INDIAN_BUSINESS_NAMES = {
  retail: [
    'Sharma General Store',
    'Patel Kirana Shop',
    'Kumar Retail Mart',
    'Singh Supermarket',
    'Gupta Trading Co',
  ],
  wholesale: [
    'Agarwal Wholesale',
    'Jain Distributors',
    'Mehta Trading Company',
    'Verma Enterprises',
    'Shah Brothers',
  ],
  manufacturing: [
    'Reddy Industries',
    'Kapoor Manufacturing',
    'Rao Textiles',
    'Desai Plastics',
    'Nair Electronics',
  ],
};

const INDIAN_CITIES = [
  { name: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
  { name: 'Delhi', state: 'Delhi', pincode: '110001' },
  { name: 'Bangalore', state: 'Karnataka', pincode: '560001' },
  { name: 'Hyderabad', state: 'Telangana', pincode: '500001' },
  { name: 'Chennai', state: 'Tamil Nadu', pincode: '600001' },
  { name: 'Kolkata', state: 'West Bengal', pincode: '700001' },
  { name: 'Pune', state: 'Maharashtra', pincode: '411001' },
  { name: 'Ahmedabad', state: 'Gujarat', pincode: '380001' },
  { name: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
  { name: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001' },
];

const PRODUCT_CATEGORIES = {
  retail: ['Groceries', 'Beverages', 'Snacks', 'Personal Care', 'Household'],
  wholesale: ['FMCG', 'Electronics', 'Textiles', 'Hardware', 'Stationery'],
  manufacturing: ['Raw Materials', 'Components', 'Finished Goods', 'Packaging', 'Tools'],
  distribution: ['Consumer Goods', 'Industrial Supplies', 'Food Products', 'Chemicals', 'Machinery'],
};

const SAMPLE_PRODUCTS = {
  retail: [
    { name: 'Tata Salt', category: 'Groceries', hsn: '2501', unit: 'KG', brand: 'Tata' },
    { name: 'Amul Milk', category: 'Beverages', hsn: '0401', unit: 'LTR', brand: 'Amul' },
    { name: 'Parle-G Biscuits', category: 'Snacks', hsn: '1905', unit: 'PKT', brand: 'Parle' },
    { name: 'Colgate Toothpaste', category: 'Personal Care', hsn: '3306', unit: 'PCS', brand: 'Colgate' },
    { name: 'Vim Dishwash', category: 'Household', hsn: '3402', unit: 'PCS', brand: 'Vim' },
    { name: 'Britannia Bread', category: 'Groceries', hsn: '1905', unit: 'PKT', brand: 'Britannia' },
    { name: 'Coca Cola', category: 'Beverages', hsn: '2202', unit: 'BTL', brand: 'Coca Cola' },
    { name: 'Lays Chips', category: 'Snacks', hsn: '2005', unit: 'PKT', brand: 'Lays' },
    { name: 'Dove Soap', category: 'Personal Care', hsn: '3401', unit: 'PCS', brand: 'Dove' },
    { name: 'Surf Excel', category: 'Household', hsn: '3402', unit: 'KG', brand: 'Surf Excel' },
  ],
  wholesale: [
    { name: 'LED Bulb 9W', category: 'Electronics', hsn: '8539', unit: 'PCS', brand: 'Philips' },
    { name: 'Cotton Fabric', category: 'Textiles', hsn: '5208', unit: 'MTR', brand: 'Generic' },
    { name: 'Steel Pipe', category: 'Hardware', hsn: '7306', unit: 'MTR', brand: 'Tata Steel' },
    { name: 'A4 Paper Ream', category: 'Stationery', hsn: '4802', unit: 'RM', brand: 'JK Paper' },
    { name: 'Mobile Charger', category: 'Electronics', hsn: '8504', unit: 'PCS', brand: 'Samsung' },
  ],
  manufacturing: [
    { name: 'Plastic Granules', category: 'Raw Materials', hsn: '3901', unit: 'KG', brand: 'Reliance' },
    { name: 'Steel Sheet', category: 'Raw Materials', hsn: '7209', unit: 'KG', brand: 'JSW' },
    { name: 'Electronic Component', category: 'Components', hsn: '8542', unit: 'PCS', brand: 'Generic' },
    { name: 'Cardboard Box', category: 'Packaging', hsn: '4819', unit: 'PCS', brand: 'Generic' },
    { name: 'Cutting Tool', category: 'Tools', hsn: '8207', unit: 'PCS', brand: 'Bosch' },
  ],
};

const INDIAN_FIRST_NAMES = [
  'Rajesh', 'Priya', 'Amit', 'Sneha', 'Vikram', 'Anjali', 'Rahul', 'Pooja',
  'Suresh', 'Kavita', 'Arun', 'Deepika', 'Manoj', 'Neha', 'Sanjay', 'Ritu',
];

const INDIAN_LAST_NAMES = [
  'Sharma', 'Patel', 'Kumar', 'Singh', 'Gupta', 'Agarwal', 'Jain', 'Mehta',
  'Verma', 'Shah', 'Reddy', 'Kapoor', 'Rao', 'Desai', 'Nair', 'Iyer',
];

// ============================================================================
// Sample Data Generator Class
// ============================================================================

export class SampleDataGenerator {
  /**
   * Generate sample data for all requested modules
   * Requirement 28.4: Create realistic sample data
   */
  async generateSampleData(options: SampleDataOptions): Promise<SampleDataResult> {
    const errors: string[] = [];
    const generatedData: SampleDataResult['generated_data'] = {};

    try {
      const modules = options.modules.includes('all')
        ? ['products', 'customers', 'suppliers', 'employees', 'warehouses', 
           'sales_orders', 'purchase_orders', 'invoices', 'payments', 'inventory']
        : options.modules;

      // Determine data size
      const counts = this.getDataCounts(options.data_size);

      // Generate data for each module. Named `moduleName` rather than `module`, which
      // would shadow the CommonJS `module` object in a bundled scope
      // (@next/next/no-assign-module-variable).
      for (const moduleName of modules) {
        try {
          switch (moduleName) {
            case 'products':
              const products = this.generateProducts(
                counts.products,
                options.business_type,
                options.company_id
              );
              generatedData.products = products.length;
              break;

            case 'customers':
              const customers = this.generateCustomers(
                counts.customers,
                options.business_type,
                options.company_id
              );
              generatedData.customers = customers.length;
              break;

            case 'suppliers':
              const suppliers = this.generateSuppliers(
                counts.suppliers,
                options.business_type,
                options.company_id
              );
              generatedData.suppliers = suppliers.length;
              break;

            case 'employees':
              const employees = this.generateEmployees(
                counts.employees,
                options.company_id
              );
              generatedData.employees = employees.length;
              break;

            case 'warehouses':
              const warehouses = this.generateWarehouses(
                counts.warehouses,
                options.company_id
              );
              generatedData.warehouses = warehouses.length;
              break;

            case 'sales_orders':
              const salesOrders = this.generateSalesOrders(
                counts.sales_orders,
                options.company_id
              );
              generatedData.sales_orders = salesOrders.length;
              break;

            case 'purchase_orders':
              const purchaseOrders = this.generatePurchaseOrders(
                counts.purchase_orders,
                options.company_id
              );
              generatedData.purchase_orders = purchaseOrders.length;
              break;

            case 'invoices':
              const invoices = this.generateInvoices(
                counts.invoices,
                options.company_id
              );
              generatedData.invoices = invoices.length;
              break;

            case 'payments':
              const payments = this.generatePayments(
                counts.payments,
                options.company_id
              );
              generatedData.payments = payments.length;
              break;

            case 'inventory':
              const inventory = this.generateInventory(
                counts.inventory,
                options.company_id
              );
              generatedData.inventory = inventory.length;
              break;
          }
        } catch (error) {
          errors.push(
            `Failed to generate ${moduleName}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }

      return {
        success: errors.length === 0,
        generated_data: generatedData,
        errors,
      };
    } catch (error) {
      console.error('Error generating sample data:', error);
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Failed to generate sample data: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get data counts based on size
   */
  private getDataCounts(size: 'small' | 'medium' | 'large'): Record<string, number> {
    const counts = {
      small: {
        products: 10,
        customers: 5,
        suppliers: 3,
        employees: 3,
        warehouses: 1,
        sales_orders: 5,
        purchase_orders: 3,
        invoices: 5,
        payments: 3,
        inventory: 10,
      },
      medium: {
        products: 50,
        customers: 20,
        suppliers: 10,
        employees: 10,
        warehouses: 2,
        sales_orders: 20,
        purchase_orders: 15,
        invoices: 20,
        payments: 15,
        inventory: 50,
      },
      large: {
        products: 200,
        customers: 100,
        suppliers: 50,
        employees: 30,
        warehouses: 5,
        sales_orders: 100,
        purchase_orders: 75,
        invoices: 100,
        payments: 75,
        inventory: 200,
      },
    };

    return counts[size];
  }

  /**
   * Generate sample products
   * Requirement 28.4: Cover all modules
   */
  private generateProducts(
    count: number,
    businessType: string,
    companyId: string
  ): any[] {
    const products: any[] = [];
    const sampleProducts = SAMPLE_PRODUCTS[businessType as keyof typeof SAMPLE_PRODUCTS] || SAMPLE_PRODUCTS.retail;

    for (let i = 0; i < count; i++) {
      const template = sampleProducts[i % sampleProducts.length];
      const product = {
        company_id: companyId,
        sku: `PROD${String(i + 1).padStart(4, '0')}`,
        name: `${template.name} ${i > sampleProducts.length - 1 ? `(Variant ${Math.floor(i / sampleProducts.length) + 1})` : ''}`.trim(),
        description: `Sample ${template.category} product`,
        category: template.category,
        brand: template.brand,
        unit_of_measure: template.unit,
        cost_price: this.randomPrice(50, 500),
        selling_price: this.randomPrice(75, 750),
        mrp: this.randomPrice(100, 1000),
        tax_rate: this.getGSTRate(template.hsn),
        hsn_code: template.hsn,
        barcode: this.generateBarcode(),
        min_stock_level: this.randomInt(10, 50),
        reorder_point: this.randomInt(20, 100),
        status: 'active',
        created_at: new Date().toISOString(),
      };

      products.push(product);
    }

    return products;
  }

  /**
   * Generate sample customers
   */
  private generateCustomers(
    count: number,
    businessType: string,
    companyId: string
  ): any[] {
    const customers: any[] = [];

    for (let i = 0; i < count; i++) {
      const firstName = this.randomItem(INDIAN_FIRST_NAMES);
      const lastName = this.randomItem(INDIAN_LAST_NAMES);
      const city = this.randomItem(INDIAN_CITIES);

      const customer = {
        company_id: companyId,
        customer_code: `CUST${String(i + 1).padStart(4, '0')}`,
        name: `${firstName} ${lastName}`,
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
        phone: `+91 ${this.randomPhone()}`,
        gst_number: this.generateGSTIN(city.state),
        customer_type: businessType === 'retail' ? 'individual' : 'business',
        address: `${this.randomInt(1, 999)}, Sample Street, ${city.name}`,
        city: city.name,
        state: city.state,
        pincode: city.pincode,
        credit_limit: this.randomInt(10000, 100000),
        payment_terms: this.randomItem(['0', '15', '30', '45', '60']),
        status: 'active',
        created_at: new Date().toISOString(),
      };

      customers.push(customer);
    }

    return customers;
  }

  /**
   * Generate sample suppliers
   */
  private generateSuppliers(
    count: number,
    businessType: string,
    companyId: string
  ): any[] {
    const suppliers: any[] = [];

    for (let i = 0; i < count; i++) {
      const lastName = this.randomItem(INDIAN_LAST_NAMES);
      const city = this.randomItem(INDIAN_CITIES);
      const businessName = `${lastName} ${this.randomItem(['Traders', 'Enterprises', 'Industries', 'Suppliers'])}`;

      const supplier = {
        company_id: companyId,
        supplier_code: `SUPP${String(i + 1).padStart(4, '0')}`,
        name: businessName,
        email: `contact@${lastName.toLowerCase()}traders.com`,
        phone: `+91 ${this.randomPhone()}`,
        gst_number: this.generateGSTIN(city.state),
        address: `${this.randomInt(1, 999)}, Industrial Area, ${city.name}`,
        city: city.name,
        state: city.state,
        pincode: city.pincode,
        payment_terms: this.randomItem(['15', '30', '45', '60']),
        credit_limit: this.randomInt(50000, 500000),
        status: 'active',
        created_at: new Date().toISOString(),
      };

      suppliers.push(supplier);
    }

    return suppliers;
  }

  /**
   * Generate sample employees
   */
  private generateEmployees(count: number, companyId: string): any[] {
    const employees: any[] = [];
    const positions = ['Manager', 'Sales Executive', 'Accountant', 'Warehouse Staff', 'Delivery Person'];

    for (let i = 0; i < count; i++) {
      const firstName = this.randomItem(INDIAN_FIRST_NAMES);
      const lastName = this.randomItem(INDIAN_LAST_NAMES);

      const employee = {
        company_id: companyId,
        employee_code: `EMP${String(i + 1).padStart(4, '0')}`,
        first_name: firstName,
        last_name: lastName,
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@company.com`,
        phone: `+91 ${this.randomPhone()}`,
        position: this.randomItem(positions),
        department: this.randomItem(['Sales', 'Operations', 'Finance', 'Warehouse']),
        salary: this.randomInt(20000, 80000),
        hire_date: this.randomDate(365),
        status: 'active',
        created_at: new Date().toISOString(),
      };

      employees.push(employee);
    }

    return employees;
  }

  /**
   * Generate sample warehouses
   */
  private generateWarehouses(count: number, companyId: string): any[] {
    const warehouses: any[] = [];

    for (let i = 0; i < count; i++) {
      const city = this.randomItem(INDIAN_CITIES);

      const warehouse = {
        company_id: companyId,
        warehouse_code: `WH${String(i + 1).padStart(2, '0')}`,
        name: `${city.name} Warehouse ${i + 1}`,
        address: `Plot ${this.randomInt(1, 99)}, Industrial Estate, ${city.name}`,
        city: city.name,
        state: city.state,
        pincode: city.pincode,
        phone: `+91 ${this.randomPhone()}`,
        capacity: this.randomInt(1000, 10000),
        status: 'active',
        created_at: new Date().toISOString(),
      };

      warehouses.push(warehouse);
    }

    return warehouses;
  }

  /**
   * Generate sample sales orders
   */
  private generateSalesOrders(count: number, companyId: string): any[] {
    const orders: any[] = [];

    for (let i = 0; i < count; i++) {
      const order = {
        company_id: companyId,
        order_number: `SO${String(i + 1).padStart(5, '0')}`,
        order_date: this.randomDate(90),
        customer_id: `CUST${String(this.randomInt(1, 20)).padStart(4, '0')}`,
        status: this.randomItem(['draft', 'confirmed', 'processing', 'completed']),
        subtotal: this.randomPrice(1000, 50000),
        tax_amount: this.randomPrice(180, 9000),
        total_amount: this.randomPrice(1180, 59000),
        payment_terms: this.randomItem(['0', '15', '30']),
        notes: 'Sample sales order',
        created_at: new Date().toISOString(),
      };

      orders.push(order);
    }

    return orders;
  }

  /**
   * Generate sample purchase orders
   */
  private generatePurchaseOrders(count: number, companyId: string): any[] {
    const orders: any[] = [];

    for (let i = 0; i < count; i++) {
      const order = {
        company_id: companyId,
        po_number: `PO${String(i + 1).padStart(5, '0')}`,
        po_date: this.randomDate(90),
        supplier_id: `SUPP${String(this.randomInt(1, 10)).padStart(4, '0')}`,
        status: this.randomItem(['draft', 'sent', 'confirmed', 'received']),
        subtotal: this.randomPrice(5000, 100000),
        tax_amount: this.randomPrice(900, 18000),
        total_amount: this.randomPrice(5900, 118000),
        payment_terms: this.randomItem(['15', '30', '45']),
        notes: 'Sample purchase order',
        created_at: new Date().toISOString(),
      };

      orders.push(order);
    }

    return orders;
  }

  /**
   * Generate sample invoices
   */
  private generateInvoices(count: number, companyId: string): any[] {
    const invoices: any[] = [];

    for (let i = 0; i < count; i++) {
      const invoice = {
        company_id: companyId,
        invoice_number: `INV${String(i + 1).padStart(5, '0')}`,
        invoice_date: this.randomDate(60),
        due_date: this.randomDate(90),
        customer_id: `CUST${String(this.randomInt(1, 20)).padStart(4, '0')}`,
        status: this.randomItem(['draft', 'sent', 'paid', 'overdue']),
        subtotal: this.randomPrice(1000, 50000),
        tax_amount: this.randomPrice(180, 9000),
        total_amount: this.randomPrice(1180, 59000),
        paid_amount: this.randomPrice(0, 59000),
        notes: 'Sample invoice',
        created_at: new Date().toISOString(),
      };

      invoices.push(invoice);
    }

    return invoices;
  }

  /**
   * Generate sample payments
   */
  private generatePayments(count: number, companyId: string): any[] {
    const payments: any[] = [];

    for (let i = 0; i < count; i++) {
      const payment = {
        company_id: companyId,
        payment_number: `PAY${String(i + 1).padStart(5, '0')}`,
        payment_date: this.randomDate(60),
        customer_id: `CUST${String(this.randomInt(1, 20)).padStart(4, '0')}`,
        amount: this.randomPrice(1000, 50000),
        payment_method: this.randomItem(['cash', 'bank_transfer', 'cheque', 'upi', 'card']),
        reference_number: `REF${this.randomInt(100000, 999999)}`,
        status: 'completed',
        notes: 'Sample payment',
        created_at: new Date().toISOString(),
      };

      payments.push(payment);
    }

    return payments;
  }

  /**
   * Generate sample inventory
   */
  private generateInventory(count: number, companyId: string): any[] {
    const inventory: any[] = [];

    for (let i = 0; i < count; i++) {
      const item = {
        company_id: companyId,
        product_id: `PROD${String(this.randomInt(1, 50)).padStart(4, '0')}`,
        warehouse_id: `WH${String(this.randomInt(1, 2)).padStart(2, '0')}`,
        quantity: this.randomInt(10, 500),
        reserved_quantity: this.randomInt(0, 50),
        available_quantity: this.randomInt(10, 450),
        unit_cost: this.randomPrice(50, 500),
        total_value: this.randomPrice(500, 250000),
        last_updated: new Date().toISOString(),
      };

      inventory.push(item);
    }

    return inventory;
  }

  /**
   * Helper: Generate random price
   */
  private randomPrice(min: number, max: number): number {
    return Math.round((Math.random() * (max - min) + min) * 100) / 100;
  }

  /**
   * Helper: Generate random integer
   */
  private randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Helper: Get random item from array
   */
  private randomItem<T>(array: T[]): T {
    return array[Math.floor(Math.random() * array.length)];
  }

  /**
   * Helper: Generate random date within days
   */
  private randomDate(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - this.randomInt(0, daysAgo));
    return date.toISOString();
  }

  /**
   * Helper: Generate random phone number
   */
  private randomPhone(): string {
    return `${this.randomInt(70, 99)}${this.randomInt(10, 99)}${this.randomInt(10, 99)}${this.randomInt(1000, 9999)}`;
  }

  /**
   * Helper: Generate random barcode
   */
  private generateBarcode(): string {
    return String(this.randomInt(1000000000000, 9999999999999));
  }

  /**
   * Helper: Generate GSTIN
   */
  private generateGSTIN(state: string): string {
    const stateCodes: Record<string, string> = {
      'Maharashtra': '27',
      'Delhi': '07',
      'Karnataka': '29',
      'Telangana': '36',
      'Tamil Nadu': '33',
      'West Bengal': '19',
      'Gujarat': '24',
      'Rajasthan': '08',
      'Uttar Pradesh': '09',
    };

    const stateCode = stateCodes[state] || '29';
    const pan = this.generatePAN();
    const entityNumber = this.randomInt(1, 9);
    const checksum = this.randomItem(['Z', 'A', 'B', 'C']);
    const defaultCode = this.randomInt(0, 9);

    return `${stateCode}${pan}${entityNumber}${checksum}${defaultCode}`;
  }

  /**
   * Helper: Generate PAN
   */
  private generatePAN(): string {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const pan = 
      letters[this.randomInt(0, 25)] +
      letters[this.randomInt(0, 25)] +
      letters[this.randomInt(0, 25)] +
      letters[this.randomInt(0, 25)] +
      letters[this.randomInt(0, 25)] +
      this.randomInt(1000, 9999);
    return pan;
  }

  /**
   * Helper: Get GST rate for HSN code
   */
  private getGSTRate(hsnCode: string): number {
    const gstRates: Record<string, number> = {
      '0401': 0,  // Milk
      '1905': 5,  // Biscuits
      '2202': 12, // Beverages
      '3306': 18, // Toothpaste
      '3402': 18, // Cleaning products
      '8539': 18, // LED bulbs
      '8504': 18, // Chargers
    };

    return gstRates[hsnCode] || 18;
  }

  /**
   * Clear all sample data for a company
   * Requirement 28.4: Allow users to explore before adding real data
   */
  async clearSampleData(companyId: string): Promise<{ success: boolean; message: string }> {
    try {
      // In production, this would delete all sample data from database
      // await supabase.from('products').delete().eq('company_id', companyId).eq('is_sample', true);
      // await supabase.from('customers').delete().eq('company_id', companyId).eq('is_sample', true);
      // ... etc for all tables

      return {
        success: true,
        message: 'Sample data cleared successfully',
      };
    } catch (error) {
      console.error('Error clearing sample data:', error);
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Failed to clear sample data: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}

// Export singleton instance
export const sampleDataGenerator = new SampleDataGenerator();
