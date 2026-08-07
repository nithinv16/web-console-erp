# ERP Integration Guide

## Overview

This guide explains how ERP components are connected with regular seller components to provide a unified experience across the application.

## Architecture

The integration layer connects:
- **ERP Tables**: `erp_products`, `sales_orders`, `customers` (company-based)
- **Seller Tables**: `products`, `orders`, `profiles` (seller-based)

## Integration Services

### 1. Product Integration (`lib/services/integration/product-integration.ts`)

**Purpose**: Unifies ERP products and seller products

**Features**:
- Combines products from both `erp_products` and `products` tables
- Syncs products bidirectionally
- Maps company IDs to seller IDs
- Provides unified product queries

**Usage**:
```typescript
import { integrationService } from '@/lib/services/integration'

// Get unified products
const { products, total } = await integrationService.products.getUnifiedProducts({
  companyId: 'company-uuid',
  sellerId: 'seller-uuid',
  search: 'product name',
  category: 'category-id',
  status: 'active'
})

// Sync ERP product to seller
await integrationService.products.syncERPToSeller(erpProductId, sellerId)

// Sync seller product to ERP
await integrationService.products.syncSellerToERP(sellerProductId, companyId)
```

### 2. Order Integration (`lib/services/integration/order-integration.ts`)

**Purpose**: Unifies ERP sales orders and seller orders

**Features**:
- Combines orders from both `sales_orders` and `orders` tables
- Maps order statuses between systems
- Provides unified order queries

**Usage**:
```typescript
// Get unified orders
const { orders, total } = await integrationService.orders.getUnifiedOrders({
  companyId: 'company-uuid',
  sellerId: 'seller-uuid',
  status: 'pending',
  search: 'order number'
})

// Sync ERP order to seller
await integrationService.orders.syncERPToSeller(erpOrderId, sellerId)
```

### 3. Customer Integration (`lib/services/integration/customer-integration.ts`)

**Purpose**: Unifies ERP customers and seller profiles

**Features**:
- Combines customers from `customers` table and `profiles` table
- Syncs customer data bidirectionally
- Maps business details to customer records

**Usage**:
```typescript
// Get unified customers
const { customers, total } = await integrationService.customers.getUnifiedCustomers({
  companyId: 'company-uuid',
  sellerId: 'seller-uuid',
  search: 'customer name'
})

// Sync customer from ERP to seller
await integrationService.customers.syncERPToSeller(erpCustomerId)

// Sync customer from seller to ERP
await integrationService.customers.syncSellerToERP(profileId, companyId)
```

## React Hooks

### `useERPIntegration()`

Provides basic ERP integration state:
```typescript
import { useERPIntegration } from '@/hooks/useERPIntegration'

const { companyId, sellerId, hasERP, loading } = useERPIntegration()
```

### `useUnifiedProducts()`

Fetches unified products:
```typescript
import { useUnifiedProducts } from '@/hooks/useERPIntegration'

const { products, loading, total } = useUnifiedProducts({
  search: 'product name',
  category: 'category-id',
  status: 'active'
})
```

### `useUnifiedOrders()`

Fetches unified orders:
```typescript
import { useUnifiedOrders } from '@/hooks/useERPIntegration'

const { orders, loading, total } = useUnifiedOrders({
  status: 'pending',
  search: 'order number'
})
```

### `useUnifiedCustomers()`

Fetches unified customers:
```typescript
import { useUnifiedCustomers } from '@/hooks/useERPIntegration'

const { customers, loading, total } = useUnifiedCustomers({
  search: 'customer name'
})
```

## Updated Components

### Products Page (`app/products/page.tsx`)
- Now shows both ERP and seller products
- Automatically fetches company ID from seller ID
- Displays unified product list

### Inventory Page (`app/inventory/page.tsx`)
- Shows unified inventory from both systems
- Real-time sync between ERP and seller inventory
- Combined stock levels

### Orders Page (`app/orders/page.tsx`)
- Shows both ERP sales orders and seller orders
- Real-time subscriptions for both tables
- Unified order management

### Customers Page (`app/customers/page.tsx`)
- Shows unified customer list
- Combines ERP customers and seller profiles
- Integrated customer management

## Data Flow

```
┌─────────────────┐         ┌──────────────────┐
│  ERP Components │         │ Seller Components│
│                 │         │                  │
│ erp_products    │◄───────►│ products         │
│ sales_orders    │◄───────►│ orders           │
│ customers       │◄───────►│ profiles         │
└─────────────────┘         └──────────────────┘
         ▲                           ▲
         │                           │
         └───────────┬───────────────┘
                     │
         ┌───────────▼───────────┐
         │ Integration Services │
         │                      │
         │ - ProductIntegration │
         │ - OrderIntegration   │
         │ - CustomerIntegration│
         └──────────────────────┘
```

## Company/Seller Mapping

The integration service automatically maps:
- **Seller → Company**: Uses seller's email or business_details.company_id
- **Company → Seller**: Uses company's email to find matching profile

## Sync Strategies

### Automatic Sync
- Products are synced when viewed in unified views
- Orders are synced when created in either system
- Customers are synced when accessed

### Manual Sync
```typescript
// Sync all data for a seller
const results = await integrationService.syncAllForSeller(sellerId, companyId)
// Returns: { products: number, orders: number, customers: number }
```

## Best Practices

1. **Always use unified services** when displaying data to users
2. **Check for company ID** before showing ERP-specific features
3. **Handle both data sources** gracefully when company is not set up
4. **Use React hooks** for easy integration in components
5. **Sync data** when creating/updating in either system

## Migration Path

For existing sellers:
1. Create company record from seller details
2. Link company to seller via email or business_details
3. Run initial sync to populate ERP tables
4. Enable unified views

## Troubleshooting

### Products not showing
- Check if company ID is set
- Verify seller has company linked
- Check sync status

### Orders not syncing
- Verify both tables have data
- Check company/seller mapping
- Review sync logs

### Customers missing
- Ensure profiles have business_details
- Check customer sync status
- Verify company ID mapping

