# Locale Formatting Integration Examples

## Real-World Integration Examples

This document provides practical examples of integrating locale-specific formatting into various parts of the ERP system.

## 1. Invoice Generation

### Component Example

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';
import { Invoice } from '@/types/erp';

interface InvoiceDisplayProps {
  invoice: Invoice;
}

export function InvoiceDisplay({ invoice }: InvoiceDisplayProps) {
  const formatting = useLocaleFormatting();

  return (
    <div className="invoice">
      <header>
        <h1>Invoice #{invoice.invoice_number}</h1>
        <p>Date: {formatting.formatLongDate(invoice.invoice_date)}</p>
        {invoice.due_date && (
          <p>Due: {formatting.formatLongDate(invoice.due_date)}</p>
        )}
      </header>

      <section className="billing-info">
        <div>
          <h3>Bill To:</h3>
          <p>{invoice.customer_name}</p>
          <p>{formatting.formatAddress(invoice.billing_address, { multiline: true })}</p>
        </div>
      </section>

      <table className="items">
        <thead>
          <tr>
            <th>Description</th>
            <th>Quantity</th>
            <th>Unit Price</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item) => (
            <tr key={item.id}>
              <td>{item.description}</td>
              <td>{formatting.formatNumber(item.quantity)}</td>
              <td>{formatting.formatCurrency(item.unit_price)}</td>
              <td>{formatting.formatCurrency(item.total_amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="totals">
        <div>
          <span>Subtotal:</span>
          <span>{formatting.formatCurrency(invoice.subtotal)}</span>
        </div>
        <div>
          <span>Tax ({formatting.formatPercentage(invoice.tax_rate)}):</span>
          <span>{formatting.formatCurrency(invoice.tax_amount)}</span>
        </div>
        <div className="total">
          <span>Total:</span>
          <span>{formatting.formatCurrency(invoice.total_amount)}</span>
        </div>
      </div>
    </div>
  );
}
```

### PDF Generation Example

```typescript
import { formatCurrencyByLocale, formatDateByLocale } from '@/lib/utils/locale-formatting';
import { Locale } from '@/i18n';

export async function generateInvoicePDF(invoice: Invoice, locale: Locale) {
  const doc = {
    header: {
      invoiceNumber: invoice.invoice_number,
      date: formatDateByLocale(invoice.invoice_date, locale, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }),
      dueDate: invoice.due_date
        ? formatDateByLocale(invoice.due_date, locale, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })
        : null,
    },
    items: invoice.items.map((item) => ({
      description: item.description,
      quantity: formatNumberByLocale(item.quantity, locale),
      unitPrice: formatCurrencyByLocale(item.unit_price, locale),
      total: formatCurrencyByLocale(item.total_amount, locale),
    })),
    totals: {
      subtotal: formatCurrencyByLocale(invoice.subtotal, locale),
      tax: formatCurrencyByLocale(invoice.tax_amount, locale),
      total: formatCurrencyByLocale(invoice.total_amount, locale),
    },
  };

  // Generate PDF with formatted data
  return await pdfGenerator.create(doc);
}
```

## 2. Sales Dashboard

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

export function SalesDashboard({ data }: { data: SalesData }) {
  const formatting = useLocaleFormatting();

  return (
    <div className="dashboard">
      <div className="kpi-cards">
        <Card>
          <h3>Total Revenue</h3>
          <p className="value">{formatting.formatCurrency(data.totalRevenue)}</p>
          <p className="change">
            {formatting.formatPercentage(data.revenueGrowth, { signDisplay: 'always' })}
          </p>
        </Card>

        <Card>
          <h3>Orders</h3>
          <p className="value">{formatting.formatInteger(data.totalOrders)}</p>
          <p className="change">
            {formatting.formatPercentage(data.orderGrowth, { signDisplay: 'always' })}
          </p>
        </Card>

        <Card>
          <h3>Average Order Value</h3>
          <p className="value">{formatting.formatCurrency(data.avgOrderValue)}</p>
        </Card>
      </div>

      <div className="charts">
        <h3>Sales Trend</h3>
        <LineChart
          data={data.trend.map((point) => ({
            date: formatting.formatShortDate(point.date),
            value: point.value,
            formattedValue: formatting.formatCurrency(point.value),
          }))}
        />
      </div>

      <div className="recent-orders">
        <h3>Recent Orders</h3>
        <table>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th>Date</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {data.recentOrders.map((order) => (
              <tr key={order.id}>
                <td>{order.order_number}</td>
                <td>{order.customer_name}</td>
                <td>{formatting.formatRelativeTime(order.order_date)}</td>
                <td>{formatting.formatCurrency(order.total_amount)}</td>
                <td>{order.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

## 3. Product Listing

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

export function ProductList({ products }: { products: Product[] }) {
  const formatting = useLocaleFormatting();

  return (
    <div className="product-grid">
      {products.map((product) => (
        <Card key={product.id}>
          <img src={product.image_url} alt={product.name} />
          <h3>{product.name}</h3>
          <p className="price">{formatting.formatCurrency(product.selling_price)}</p>
          {product.mrp && product.mrp > product.selling_price && (
            <p className="mrp">
              <s>{formatting.formatCurrency(product.mrp)}</s>
              <span className="discount">
                {formatting.formatPercentage(
                  ((product.mrp - product.selling_price) / product.mrp) * 100
                )}
                {' off'}
              </span>
            </p>
          )}
          <p className="stock">
            {product.available_quantity > 0
              ? `${formatting.formatInteger(product.available_quantity)} in stock`
              : 'Out of stock'}
          </p>
          {product.unit_of_measure && (
            <p className="unit">
              Price per {formatting.formatUnit(1, product.unit_of_measure)}
            </p>
          )}
        </Card>
      ))}
    </div>
  );
}
```

## 4. Financial Reports

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

export function ProfitLossReport({ data }: { data: ProfitLossData }) {
  const formatting = useLocaleFormatting();

  return (
    <div className="report">
      <header>
        <h1>Profit & Loss Statement</h1>
        <p>
          Period: {formatting.formatDateRange(data.startDate, data.endDate)}
        </p>
      </header>

      <section>
        <h2>Revenue</h2>
        <table>
          <tbody>
            <tr>
              <td>Sales Revenue</td>
              <td className="amount">{formatting.formatCurrency(data.salesRevenue)}</td>
            </tr>
            <tr>
              <td>Other Income</td>
              <td className="amount">{formatting.formatCurrency(data.otherIncome)}</td>
            </tr>
            <tr className="total">
              <td>Total Revenue</td>
              <td className="amount">{formatting.formatCurrency(data.totalRevenue)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Expenses</h2>
        <table>
          <tbody>
            <tr>
              <td>Cost of Goods Sold</td>
              <td className="amount">{formatting.formatCurrency(data.cogs)}</td>
            </tr>
            <tr>
              <td>Operating Expenses</td>
              <td className="amount">{formatting.formatCurrency(data.opex)}</td>
            </tr>
            <tr className="total">
              <td>Total Expenses</td>
              <td className="amount">{formatting.formatCurrency(data.totalExpenses)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="summary">
        <table>
          <tbody>
            <tr className="net-profit">
              <td>Net Profit</td>
              <td className="amount">{formatting.formatCurrency(data.netProfit)}</td>
            </tr>
            <tr>
              <td>Profit Margin</td>
              <td className="amount">
                {formatting.formatPercentage((data.netProfit / data.totalRevenue) * 100)}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
```

## 5. Order Form

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';
import { useState } from 'react';

export function OrderForm() {
  const formatting = useLocaleFormatting();
  const [items, setItems] = useState<OrderItem[]>([]);

  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const taxRate = 0.18; // 18% GST
  const taxAmount = subtotal * taxRate;
  const total = subtotal + taxAmount;

  return (
    <form>
      <h2>Create Order</h2>

      <div className="customer-info">
        <label>
          Customer:
          <CustomerSelect />
        </label>
        <label>
          Order Date:
          <input
            type="date"
            placeholder={formatting.getDateFormatPattern()}
          />
        </label>
      </div>

      <div className="items">
        <h3>Items</h3>
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Quantity</th>
              <th>Unit Price</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index}>
                <td>
                  <ProductSelect
                    value={item.product_id}
                    onChange={(product) => updateItem(index, { product })}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(index, { quantity: parseFloat(e.target.value) })
                    }
                  />
                </td>
                <td>{formatting.formatCurrency(item.unit_price)}</td>
                <td>{formatting.formatCurrency(item.total)}</td>
                <td>
                  <button onClick={() => removeItem(index)}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={addItem}>Add Item</button>
      </div>

      <div className="totals">
        <div>
          <span>Subtotal:</span>
          <span>{formatting.formatCurrency(subtotal)}</span>
        </div>
        <div>
          <span>Tax ({formatting.formatPercentage(taxRate * 100)}):</span>
          <span>{formatting.formatCurrency(taxAmount)}</span>
        </div>
        <div className="total">
          <span>Total:</span>
          <span>{formatting.formatCurrency(total)}</span>
        </div>
      </div>

      <button type="submit">Create Order</button>
    </form>
  );
}
```

## 6. Inventory Report

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

export function InventoryReport({ items }: { items: InventoryItem[] }) {
  const formatting = useLocaleFormatting();

  return (
    <div className="inventory-report">
      <h2>Inventory Status</h2>
      <p>As of {formatting.formatDateTime(new Date())}</p>

      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>SKU</th>
            <th>Quantity</th>
            <th>Unit</th>
            <th>Value</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.product_name}</td>
              <td>{item.sku}</td>
              <td>{formatting.formatNumber(item.quantity)}</td>
              <td>{item.unit_of_measure}</td>
              <td>{formatting.formatCurrency(item.value)}</td>
              <td>
                {item.quantity <= item.reorder_point && (
                  <span className="warning">Low Stock</span>
                )}
                {item.quantity > item.reorder_point && (
                  <span className="success">In Stock</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>Total Inventory Value:</td>
            <td>
              {formatting.formatCurrency(
                items.reduce((sum, item) => sum + item.value, 0)
              )}
            </td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
```

## 7. Customer Profile

```typescript
import { useLocaleFormatting } from '@/hooks/useLocaleFormatting';

export function CustomerProfile({ customer }: { customer: Customer }) {
  const formatting = useLocaleFormatting();

  return (
    <div className="customer-profile">
      <header>
        <h1>{customer.name}</h1>
        <p>Customer since {formatting.formatMediumDate(customer.created_at)}</p>
      </header>

      <section className="contact-info">
        <h2>Contact Information</h2>
        <dl>
          <dt>Email:</dt>
          <dd>{customer.email}</dd>

          <dt>Phone:</dt>
          <dd>{formatting.formatPhoneNumber(customer.phone)}</dd>

          <dt>Address:</dt>
          <dd>{formatting.formatAddress(customer.address, { multiline: true })}</dd>
        </dl>
      </section>

      <section className="financial-info">
        <h2>Financial Information</h2>
        <dl>
          <dt>Credit Limit:</dt>
          <dd>{formatting.formatCurrency(customer.credit_limit)}</dd>

          <dt>Outstanding Balance:</dt>
          <dd>{formatting.formatCurrency(customer.outstanding_balance)}</dd>

          <dt>Available Credit:</dt>
          <dd>
            {formatting.formatCurrency(
              customer.credit_limit - customer.outstanding_balance
            )}
          </dd>

          <dt>Total Purchases:</dt>
          <dd>{formatting.formatCurrency(customer.total_purchases)}</dd>
        </dl>
      </section>

      <section className="recent-orders">
        <h2>Recent Orders</h2>
        <table>
          <thead>
            <tr>
              <th>Order #</th>
              <th>Date</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {customer.recent_orders.map((order) => (
              <tr key={order.id}>
                <td>{order.order_number}</td>
                <td>{formatting.formatRelativeTime(order.order_date)}</td>
                <td>{formatting.formatCurrency(order.total_amount)}</td>
                <td>{order.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
```

## 8. Email Templates

```typescript
import { formatCurrencyByLocale, formatDateByLocale } from '@/lib/utils/locale-formatting';
import { Locale } from '@/i18n';

export function generateOrderConfirmationEmail(order: Order, locale: Locale) {
  return `
    <html>
      <body>
        <h1>Order Confirmation</h1>
        <p>Thank you for your order!</p>
        
        <h2>Order Details</h2>
        <p>Order Number: ${order.order_number}</p>
        <p>Order Date: ${formatDateByLocale(order.order_date, locale, {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })}</p>
        
        <h2>Items</h2>
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Quantity</th>
              <th>Price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${order.items
              .map(
                (item) => `
              <tr>
                <td>${item.product_name}</td>
                <td>${formatNumberByLocale(item.quantity, locale)}</td>
                <td>${formatCurrencyByLocale(item.unit_price, locale)}</td>
                <td>${formatCurrencyByLocale(item.total_amount, locale)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        
        <h2>Order Total</h2>
        <p>Subtotal: ${formatCurrencyByLocale(order.subtotal, locale)}</p>
        <p>Tax: ${formatCurrencyByLocale(order.tax_amount, locale)}</p>
        <p><strong>Total: ${formatCurrencyByLocale(order.total_amount, locale)}</strong></p>
      </body>
    </html>
  `;
}
```

## 9. Data Export

```typescript
import { formatNumberByLocale, formatCurrencyByLocale, formatDateByLocale } from '@/lib/utils/locale-formatting';
import { Locale } from '@/i18n';

export function exportToCSV(data: any[], locale: Locale) {
  const headers = ['Date', 'Product', 'Quantity', 'Unit Price', 'Total'];
  
  const rows = data.map((row) => [
    formatDateByLocale(row.date, locale, { year: 'numeric', month: '2-digit', day: '2-digit' }),
    row.product_name,
    formatNumberByLocale(row.quantity, locale),
    formatCurrencyByLocale(row.unit_price, locale),
    formatCurrencyByLocale(row.total, locale),
  ]);

  const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
  
  return csv;
}
```

## 10. API Response Formatting

```typescript
import { formatCurrencyByLocale, formatDateByLocale } from '@/lib/utils/locale-formatting';
import { Locale } from '@/i18n';

export async function GET(request: Request) {
  const locale = request.headers.get('Accept-Language')?.split(',')[0] as Locale || 'en';
  
  const orders = await getOrders();
  
  const formattedOrders = orders.map((order) => ({
    id: order.id,
    order_number: order.order_number,
    order_date: formatDateByLocale(order.order_date, locale),
    total_amount: formatCurrencyByLocale(order.total_amount, locale),
    status: order.status,
  }));

  return Response.json({
    data: formattedOrders,
    locale,
  });
}
```

## Best Practices

1. **Always use locale formatting** for user-facing data
2. **Use the hook** in React components for automatic locale detection
3. **Use direct imports** in server-side code and utilities
4. **Format at display time**, not at storage time
5. **Store raw values** in the database
6. **Test with multiple locales** to ensure proper display
7. **Handle null/undefined** gracefully (functions do this automatically)
8. **Choose appropriate formats** for context (short for tables, long for details)

## Common Patterns

### Pattern 1: Table Display
```typescript
// Use short formats for compact display
formatting.formatShortDate(date)
formatting.formatCompactNumber(value)
```

### Pattern 2: Detail View
```typescript
// Use long formats for detailed information
formatting.formatLongDate(date)
formatting.formatCurrency(value)
```

### Pattern 3: Reports
```typescript
// Use medium formats for balance
formatting.formatMediumDate(date)
formatting.formatCurrency(value)
```

### Pattern 4: Exports
```typescript
// Use locale-specific formats
formatDateByLocale(date, locale)
formatCurrencyByLocale(value, locale)
```

---

**For more examples and documentation:**
- [Complete Guide](./LOCALE_FORMATTING_GUIDE.md)
- [Quick Start](./LOCALE_FORMATTING_QUICK_START.md)
- [Examples Page](/examples/locale-formatting)
