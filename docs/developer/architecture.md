# Architecture Overview

## System Architecture

The DukaaOn ERP system follows a modern, layered architecture built on Next.js 14 and Supabase.

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Client Layer                             │
├─────────────────────────────────────────────────────────────────┤
│  Next.js 14 App Router │ Material-UI Components │ React Hooks   │
│  TypeScript │ React Hook Form │ State Management (Context API)  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API/Service Layer                           │
├─────────────────────────────────────────────────────────────────┤
│  API Services │ Business Logic │ Validation │ Error Handling    │
│  RBAC Middleware │ Audit Logging │ Caching Layer                │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Data Access Layer                           │
├─────────────────────────────────────────────────────────────────┤
│  Supabase Client │ Query Builders │ Transaction Management      │
│  Real-time Subscriptions │ File Storage Access                  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Database Layer                              │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL (Supabase) │ Row Level Security │ Triggers          │
│  Indexes │ Views │ Functions │ Materialized Views               │
└─────────────────────────────────────────────────────────────────┘
```

## Architectural Patterns

### 1. Service Layer Pattern

All business logic is encapsulated in service classes located in `lib/services/`. Each service:

- Extends `BaseService` for common CRUD operations
- Implements domain-specific business logic
- Handles data validation and transformation
- Manages database transactions
- Provides error handling

**Example:**

```typescript
// lib/services/product.ts
export class ProductService extends BaseService<Product> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'erp_products')
  }

  async createProduct(data: CreateProductInput): Promise<Product> {
    // Validation
    // Business logic
    // Database operation
    // Return result
  }
}
```

### 2. Repository Pattern

The `BaseService` class implements the repository pattern, providing:

- `getAll()` - Fetch all records
- `getById()` - Fetch single record
- `create()` - Create new record
- `update()` - Update existing record
- `delete()` - Delete record
- `query()` - Custom queries

### 3. Middleware Pattern

Middleware functions intercept requests/responses for cross-cutting concerns:

- **Authentication**: `lib/middleware/api-auth.ts`
- **Authorization**: RBAC checks
- **Security**: CSRF, XSS protection
- **Performance**: Caching, compression
- **Logging**: Audit trails

### 4. Context Pattern

React Context API manages global state:

- **AuthContext**: User authentication state
- **CompanyContext**: Active company selection
- **NotificationContext**: Toast notifications
- **ThemeContext**: UI theme preferences

### 5. Hook Pattern

Custom hooks encapsulate reusable logic:

- **usePermissions**: RBAC permission checks
- **useCache**: Client-side caching
- **useLocaleFormatting**: Number/date formatting
- **usePagination**: Pagination logic

## Module Architecture

### Core Modules

#### 1. Authentication & Authorization
- **Location**: `contexts/AuthContext.tsx`, `lib/services/rbac.ts`
- **Purpose**: User authentication, role-based access control
- **Key Features**: OTP login, permission management, audit logging

#### 2. Multi-Company Management
- **Location**: `lib/services/company.ts`, `lib/services/warehouse.ts`
- **Purpose**: Multi-tenant support
- **Key Features**: Company switching, warehouse management

#### 3. Inventory Management
- **Location**: `lib/services/inventory.ts`, `lib/services/product.ts`
- **Purpose**: Stock tracking and management
- **Key Features**: Batch/serial tracking, expiry management, reorder alerts

#### 4. Purchase Management
- **Location**: `lib/services/purchase-order.ts`, `lib/services/supplier.ts`
- **Purpose**: Procurement workflows
- **Key Features**: PO creation, approval workflows, goods receipt

#### 5. Sales Management
- **Location**: `lib/services/sales-order.ts`, `lib/services/quotation.ts`
- **Purpose**: Sales order processing
- **Key Features**: Quotations, order fulfillment, pricing engine

#### 6. Financial Management
- **Location**: `lib/services/accounting.ts`, `lib/services/invoice.ts`
- **Purpose**: Accounting and finance
- **Key Features**: Chart of accounts, journal entries, financial reports

#### 7. Manufacturing
- **Location**: `lib/services/bom.ts`, `lib/services/production.ts`
- **Purpose**: Production planning and execution
- **Key Features**: BOM management, production orders, quality control

#### 8. Human Resources
- **Location**: `lib/services/employee.ts`, `lib/services/payroll.ts`
- **Purpose**: HR management
- **Key Features**: Employee records, attendance, payroll processing

#### 9. CRM
- **Location**: `lib/services/customer.ts`, `lib/services/interaction.ts`
- **Purpose**: Customer relationship management
- **Key Features**: Lead tracking, customer interactions, support tickets

#### 10. Business Intelligence
- **Location**: `lib/services/executive-analytics.ts`, `lib/services/report-builder.ts`
- **Purpose**: Reporting and analytics
- **Key Features**: Dashboards, custom reports, scheduled reports

## Data Flow

### 1. User Request Flow

```
User Action
    ↓
React Component
    ↓
Custom Hook (optional)
    ↓
Service Layer
    ↓
Supabase Client
    ↓
PostgreSQL Database
    ↓
Row Level Security Check
    ↓
Response
    ↓
Service Layer (transform)
    ↓
Component (render)
```

### 2. Authentication Flow

```
User Login
    ↓
Supabase Auth (OTP)
    ↓
AuthContext (load user + permissions)
    ↓
Store in Context
    ↓
Protected Routes Check
    ↓
Render Application
```

### 3. API Request Flow

```
External Client
    ↓
API Route (/app/api/v1/*)
    ↓
API Authentication Middleware
    ↓
Rate Limiting
    ↓
Service Layer
    ↓
Database Operation
    ↓
JSON Response
```

## Security Architecture

### Row Level Security (RLS)

All database tables implement RLS policies:

```sql
-- Example: Products table RLS
CREATE POLICY "Users can view products in their company"
ON erp_products FOR SELECT
USING (company_id IN (
  SELECT company_id FROM user_companies WHERE user_id = auth.uid()
));
```

### Permission System

Three-level permission model:

1. **Module Level**: Access to entire module (e.g., "inventory")
2. **Action Level**: Specific actions (e.g., "create", "read", "update", "delete")
3. **Condition Level**: Additional constraints (e.g., "own_records_only")

### Audit Trail

All critical operations are logged:

```typescript
await auditService.log({
  user_id: userId,
  action: 'product.create',
  resource_type: 'product',
  resource_id: product.id,
  changes: { before: null, after: product }
})
```

## Performance Architecture

### Caching Strategy

1. **Browser Cache**: Static assets (images, CSS, JS)
2. **Service Worker**: Offline support via PWA
3. **React Query**: Server state caching
4. **Database**: Materialized views for complex reports

### Optimization Techniques

1. **Code Splitting**: Route-based splitting with Next.js
2. **Lazy Loading**: Dynamic imports for heavy components
3. **Virtual Scrolling**: For large lists
4. **Pagination**: Server-side pagination for tables
5. **Indexing**: Database indexes on frequently queried columns

## Scalability Considerations

### Horizontal Scaling

- Stateless API design
- Session storage in database
- CDN for static assets
- Load balancing ready

### Vertical Scaling

- Connection pooling
- Query optimization
- Efficient data structures
- Resource monitoring

## Integration Architecture

### API Layer

RESTful APIs at `/app/api/v1/*`:

- **Authentication**: API keys or Bearer tokens
- **Rate Limiting**: Per-key limits
- **Versioning**: URL-based versioning
- **Documentation**: OpenAPI/Swagger

### Webhook System

Event-driven integrations:

- Configurable webhook endpoints
- Retry logic with exponential backoff
- Signature verification
- Event filtering

### Third-Party Integrations

- **Payment Gateways**: Razorpay, Stripe
- **Logistics**: Delhivery API
- **Email**: SMTP/SendGrid
- **SMS**: Twilio

## Deployment Architecture

### Development Environment

- Local Supabase instance
- Hot reload enabled
- Debug logging
- Mock external services

### Staging Environment

- Separate Supabase project
- Production-like configuration
- Integration testing
- Performance profiling

### Production Environment

- Production Supabase project
- CDN (Vercel Edge Network)
- Automated backups
- Monitoring and alerting
- Error tracking (Sentry)

## Technology Decisions

### Why Next.js?

- Server-side rendering for SEO
- API routes for backend logic
- File-based routing
- Built-in optimization
- Great developer experience

### Why Supabase?

- PostgreSQL database
- Built-in authentication
- Row Level Security
- Real-time subscriptions
- File storage
- Generous free tier

### Why Material-UI?

- Comprehensive component library
- Customizable theming
- Accessibility built-in
- Active community
- Enterprise-ready

### Why TypeScript?

- Type safety
- Better IDE support
- Refactoring confidence
- Self-documenting code
- Catches errors early

## Future Architecture Considerations

### Microservices

Potential split into services:

- Core ERP service
- Reporting service
- Integration service
- Notification service

### Event Sourcing

For audit trail and temporal queries:

- Event store for all state changes
- Replay capability
- Point-in-time queries

### GraphQL

Alternative to REST:

- Flexible queries
- Reduced over-fetching
- Type-safe API
- Real-time subscriptions

## References

- [Next.js Documentation](https://nextjs.org/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Material-UI Documentation](https://mui.com/material-ui/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
