# Financial Analytics Service

## Overview

The Financial Analytics Service provides comprehensive financial analytics and profitability analysis for the ERP system. It enables businesses to analyze profitability by product and customer, track expenses, compare budgets vs actuals, and calculate key financial ratios.

## Features

### 1. Product Profitability Analysis
- Revenue and cost tracking by product
- Gross profit and margin calculations
- Units sold and average selling price
- Top performing products identification

### 2. Customer Profitability Analysis
- Revenue and cost tracking by customer
- Customer lifetime value calculation
- Order count and average order value
- Gross margin analysis per customer

### 3. Expense Analysis
- Expense categorization by account subtype
- Top expense accounts identification
- Expense trends over time
- Percentage distribution analysis

### 4. Budget vs Actual Comparison
- Budget variance tracking
- Percentage variance calculations
- Status indicators (under/over/on_track)
- Visual progress tracking

### 5. Financial Ratios
- **Profitability Ratios**: Gross profit margin, net profit margin, ROA, ROE
- **Liquidity Ratios**: Current ratio, quick ratio, cash ratio
- **Efficiency Ratios**: Asset turnover, inventory turnover, receivables turnover
- **Leverage Ratios**: Debt to equity, debt to assets, equity multiplier

## Usage

### Initialize the Service

```typescript
import { createClient } from '@/lib/supabase'
import { FinancialAnalyticsService } from '@/lib/services/financial-analytics'

const supabase = createClient()
const service = new FinancialAnalyticsService(supabase)
```

### Get Product Profitability

```typescript
const productProfitability = await service.getProductProfitability(
  companyId,
  '2024-01-01',
  '2024-03-31',
  10 // limit to top 10
)

// Returns array of ProductProfitability objects
productProfitability.forEach(product => {
  console.log(`${product.product_name}: ${product.gross_margin_percentage}% margin`)
})
```

### Get Customer Profitability

```typescript
const customerProfitability = await service.getCustomerProfitability(
  companyId,
  '2024-01-01',
  '2024-03-31',
  10 // limit to top 10
)

// Returns array of CustomerProfitability objects
customerProfitability.forEach(customer => {
  console.log(`${customer.customer_name}: ₹${customer.gross_profit} profit`)
})
```

### Get Expense Analysis

```typescript
const expenseAnalysis = await service.getExpenseAnalysis(
  companyId,
  '2024-01-01',
  '2024-03-31'
)

console.log(`Total Expenses: ₹${expenseAnalysis.total_expenses}`)
console.log('Categories:', expenseAnalysis.categories)
console.log('Top Expenses:', expenseAnalysis.top_expenses)
console.log('Trend:', expenseAnalysis.trend)
```

### Get Budget Comparison

```typescript
const budgetComparison = await service.getBudgetComparison(
  companyId,
  2024 // fiscal year
)

budgetComparison.forEach(budget => {
  console.log(`${budget.account_name}: ${budget.variance_percentage}% variance`)
  console.log(`Status: ${budget.status}`)
})
```

### Get Financial Ratios

```typescript
const ratios = await service.getFinancialRatios(
  companyId,
  '2024-03-31' // as of date
)

console.log('Profitability:')
console.log(`  Gross Profit Margin: ${ratios.profitability.gross_profit_margin}%`)
console.log(`  Net Profit Margin: ${ratios.profitability.net_profit_margin}%`)
console.log(`  ROA: ${ratios.profitability.return_on_assets}%`)
console.log(`  ROE: ${ratios.profitability.return_on_equity}%`)

console.log('Liquidity:')
console.log(`  Current Ratio: ${ratios.liquidity.current_ratio}`)
console.log(`  Quick Ratio: ${ratios.liquidity.quick_ratio}`)
console.log(`  Cash Ratio: ${ratios.liquidity.cash_ratio}`)
```

## Data Models

### ProductProfitability
```typescript
interface ProductProfitability {
  product_id: string
  product_name: string
  sku: string
  revenue: number
  cost: number
  gross_profit: number
  gross_margin_percentage: number
  units_sold: number
  average_selling_price: number
  average_cost: number
}
```

### CustomerProfitability
```typescript
interface CustomerProfitability {
  customer_id: string
  customer_name: string
  revenue: number
  cost: number
  gross_profit: number
  gross_margin_percentage: number
  order_count: number
  average_order_value: number
  lifetime_value: number
}
```

### ExpenseAnalysis
```typescript
interface ExpenseAnalysis {
  total_expenses: number
  categories: ExpenseCategory[]
  top_expenses: Array<{
    account_name: string
    amount: number
    percentage: number
  }>
  trend: Array<{
    period: string
    amount: number
  }>
}
```

### BudgetComparison
```typescript
interface BudgetComparison {
  account_id: string
  account_name: string
  account_type: string
  budgeted_amount: number
  actual_amount: number
  variance: number
  variance_percentage: number
  status: 'under' | 'over' | 'on_track'
}
```

### FinancialRatios
```typescript
interface FinancialRatios {
  profitability: {
    gross_profit_margin: number
    net_profit_margin: number
    return_on_assets: number
    return_on_equity: number
  }
  liquidity: {
    current_ratio: number
    quick_ratio: number
    cash_ratio: number
  }
  efficiency: {
    asset_turnover: number
    inventory_turnover: number
    receivables_turnover: number
  }
  leverage: {
    debt_to_equity: number
    debt_to_assets: number
    equity_multiplier: number
  }
}
```

## Dashboard

The Financial Analytics Dashboard (`app/dashboard/financial/page.tsx`) provides a comprehensive UI for viewing all financial analytics:

### Features
- **Summary Cards**: Key financial ratios at a glance
- **Tabbed Interface**: Separate views for each analytics category
- **Interactive Charts**: Bar charts, pie charts, and line charts using Recharts
- **Data Tables**: Detailed tabular views with sorting and formatting
- **Status Indicators**: Color-coded chips and progress bars
- **Date Filtering**: Customizable date ranges for analysis

### Navigation
Access the dashboard at: `/dashboard/financial`

## Database Requirements

### Required Tables
- `sales_orders` - Sales order data
- `sales_order_items` - Order line items
- `erp_products` - Product master data
- `customers` - Customer master data
- `chart_of_accounts` - Account structure
- `journal_entries` - Financial transactions
- `journal_entry_lines` - Transaction details
- `budgets` - Budget data (optional)
- `current_inventory` - Inventory balances

### Required Fields
- Products must have `cost_price` for profitability calculations
- Accounts must have `account_subtype` for expense categorization
- Journal entries must be in 'posted' status to be included

## Performance Considerations

1. **Date Range**: Limit analysis to reasonable date ranges (e.g., quarterly or yearly)
2. **Limits**: Use the `limit` parameter for top N queries
3. **Caching**: Consider caching results for frequently accessed periods
4. **Indexes**: Ensure proper indexes on:
   - `sales_orders.order_date`
   - `journal_entries.entry_date`
   - `sales_order_items.product_id`
   - `sales_orders.customer_id`

## Best Practices

1. **Regular Analysis**: Run profitability analysis monthly or quarterly
2. **Budget Tracking**: Set up budgets at the beginning of fiscal year
3. **Ratio Monitoring**: Track financial ratios monthly to identify trends
4. **Expense Review**: Review top expenses regularly for cost optimization
5. **Customer Focus**: Identify and nurture high-profit customers

## Troubleshooting

### No Data Showing
- Verify sales orders exist in the date range
- Check that orders are in confirmed/shipped/delivered status
- Ensure products have cost_price set
- Verify journal entries are posted

### Incorrect Calculations
- Check that all transactions are properly recorded
- Verify account types are correctly set
- Ensure fiscal year dates are correct
- Review budget data for accuracy

### Performance Issues
- Reduce date range
- Add database indexes
- Limit result sets
- Consider materialized views for complex calculations

## Requirements Fulfilled

- **Requirement 11.4**: Profitability by product and customer analysis
- **Requirement 11.5**: Financial ratio calculations and comparative analysis

## Related Services

- `financial-reports.ts` - Financial statement generation
- `accounting.ts` - Chart of accounts management
- `executive-analytics.ts` - Executive-level KPIs
- `sales-analytics.ts` - Sales pipeline analytics
