# Code Style Guide

This document defines the coding standards and style guidelines for the DukaaOn ERP System.

## Table of Contents

1. [General Principles](#general-principles)
2. [TypeScript Guidelines](#typescript-guidelines)
3. [React Guidelines](#react-guidelines)
4. [Naming Conventions](#naming-conventions)
5. [File Organization](#file-organization)
6. [Comments and Documentation](#comments-and-documentation)
7. [Error Handling](#error-handling)
8. [Testing Style](#testing-style)
9. [SQL Style](#sql-style)
10. [Git Practices](#git-practices)

## General Principles

### Code Quality Principles

1. **Readability First**: Code is read more often than written
2. **Consistency**: Follow existing patterns in the codebase
3. **Simplicity**: Prefer simple solutions over clever ones
4. **Maintainability**: Write code that's easy to change
5. **Performance**: Optimize when necessary, not prematurely

### SOLID Principles

- **S**ingle Responsibility Principle
- **O**pen/Closed Principle
- **L**iskov Substitution Principle
- **I**nterface Segregation Principle
- **D**ependency Inversion Principle

## TypeScript Guidelines

### Type Annotations

```typescript
// ✅ Good: Explicit types for function parameters and return values
function calculateTotal(items: OrderItem[], taxRate: number): number {
  return items.reduce((sum, item) => sum + item.price, 0) * (1 + taxRate)
}

// ❌ Bad: Implicit any types
function calculateTotal(items, taxRate) {
  return items.reduce((sum, item) => sum + item.price, 0) * (1 + taxRate)
}
```

### Interfaces vs Types

```typescript
// ✅ Good: Use interfaces for object shapes
interface User {
  id: string
  name: string
  email: string
}

// ✅ Good: Use types for unions, intersections, and primitives
type Status = 'active' | 'inactive' | 'pending'
type UserWithRole = User & { role: string }

// ❌ Bad: Using type for simple object shapes
type User = {
  id: string
  name: string
}
```

### Enums

```typescript
// ✅ Good: Use const enums for better performance
const enum OrderStatus {
  Draft = 'draft',
  Confirmed = 'confirmed',
  Shipped = 'shipped',
  Delivered = 'delivered'
}

// ✅ Good: Use string enums for clarity
enum ErrorCode {
  NotFound = 'NOT_FOUND',
  Unauthorized = 'UNAUTHORIZED',
  ValidationError = 'VALIDATION_ERROR'
}

// ❌ Bad: Numeric enums without explicit values
enum Status {
  Active,
  Inactive
}
```

### Generics

```typescript
// ✅ Good: Use generics for reusable code
interface ApiResponse<T> {
  data: T
  error?: string
  meta?: {
    page: number
    total: number
  }
}

function fetchData<T>(url: string): Promise<ApiResponse<T>> {
  // Implementation
}

// Usage
const products = await fetchData<Product[]>('/api/products')
```

### Type Guards

```typescript
// ✅ Good: Use type guards for runtime type checking
function isProduct(item: unknown): item is Product {
  return (
    typeof item === 'object' &&
    item !== null &&
    'id' in item &&
    'name' in item &&
    'price' in item
  )
}

if (isProduct(data)) {
  // TypeScript knows data is Product here
  console.log(data.name)
}
```

### Utility Types

```typescript
// ✅ Good: Use built-in utility types
type PartialProduct = Partial<Product>
type ReadonlyProduct = Readonly<Product>
type ProductKeys = keyof Product
type ProductName = Pick<Product, 'name'>
type ProductWithoutId = Omit<Product, 'id'>
```

## React Guidelines

### Component Structure

```typescript
// ✅ Good: Functional component with proper structure
import { useState, useEffect } from 'react'
import { Box, Button, TextField } from '@mui/material'

interface ProductFormProps {
  product?: Product
  onSubmit: (data: Product) => Promise<void>
  onCancel: () => void
}

export function ProductForm({ product, onSubmit, onCancel }: ProductFormProps) {
  // 1. Hooks
  const [name, setName] = useState(product?.name ?? '')
  const [loading, setLoading] = useState(false)
  
  // 2. Effects
  useEffect(() => {
    // Side effects
  }, [])
  
  // 3. Event handlers
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await onSubmit({ ...product, name })
    } finally {
      setLoading(false)
    }
  }
  
  // 4. Render
  return (
    <Box component="form" onSubmit={handleSubmit}>
      <TextField
        label="Product Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        fullWidth
      />
      <Button type="submit" disabled={loading}>
        Save
      </Button>
      <Button onClick={onCancel}>
        Cancel
      </Button>
    </Box>
  )
}
```

### Hooks Best Practices

```typescript
// ✅ Good: Custom hook with proper naming and return type
function useProduct(productId: string) {
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  
  useEffect(() => {
    let cancelled = false
    
    async function fetchProduct() {
      try {
        const data = await productService.getById(productId)
        if (!cancelled) {
          setProduct(data)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err as Error)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    
    fetchProduct()
    
    return () => {
      cancelled = true
    }
  }, [productId])
  
  return { product, loading, error }
}

// ❌ Bad: Hook without cleanup or error handling
function useProduct(productId) {
  const [product, setProduct] = useState(null)
  
  useEffect(() => {
    productService.getById(productId).then(setProduct)
  }, [productId])
  
  return product
}
```

### Props Destructuring

```typescript
// ✅ Good: Destructure props in function signature
function UserCard({ name, email, avatar }: UserCardProps) {
  return (
    <Card>
      <Avatar src={avatar} />
      <Typography>{name}</Typography>
      <Typography>{email}</Typography>
    </Card>
  )
}

// ❌ Bad: Using props object
function UserCard(props: UserCardProps) {
  return (
    <Card>
      <Avatar src={props.avatar} />
      <Typography>{props.name}</Typography>
      <Typography>{props.email}</Typography>
    </Card>
  )
}
```

### Conditional Rendering

```typescript
// ✅ Good: Clear conditional rendering
function ProductList({ products, loading, error }: ProductListProps) {
  if (loading) {
    return <CircularProgress />
  }
  
  if (error) {
    return <Alert severity="error">{error.message}</Alert>
  }
  
  if (products.length === 0) {
    return <EmptyState message="No products found" />
  }
  
  return (
    <List>
      {products.map(product => (
        <ProductItem key={product.id} product={product} />
      ))}
    </List>
  )
}

// ❌ Bad: Nested ternaries
function ProductList({ products, loading, error }) {
  return loading ? (
    <CircularProgress />
  ) : error ? (
    <Alert severity="error">{error.message}</Alert>
  ) : products.length === 0 ? (
    <EmptyState />
  ) : (
    <List>{/* ... */}</List>
  )
}
```

## Naming Conventions

### Variables and Functions

```typescript
// ✅ Good: Descriptive camelCase names
const userCount = 10
const isAuthenticated = true
const hasPermission = false

function calculateTotalPrice(items: OrderItem[]): number {
  // Implementation
}

async function fetchUserData(userId: string): Promise<User> {
  // Implementation
}

// ❌ Bad: Unclear or abbreviated names
const cnt = 10
const auth = true
const perm = false

function calc(items) {
  // Implementation
}
```

### Constants

```typescript
// ✅ Good: UPPER_SNAKE_CASE for constants
const MAX_RETRY_ATTEMPTS = 3
const DEFAULT_PAGE_SIZE = 20
const API_BASE_URL = 'https://api.example.com'

// ❌ Bad: camelCase for constants
const maxRetryAttempts = 3
const defaultPageSize = 20
```

### Classes and Interfaces

```typescript
// ✅ Good: PascalCase for classes and interfaces
class ProductService {
  // Implementation
}

interface UserProfile {
  id: string
  name: string
}

// ❌ Bad: camelCase or snake_case
class productService {
  // Implementation
}

interface user_profile {
  id: string
}
```

### Components

```typescript
// ✅ Good: PascalCase for components
export function ProductList() {
  // Implementation
}

export function UserProfileCard() {
  // Implementation
}

// ❌ Bad: camelCase for components
export function productList() {
  // Implementation
}
```

### Files and Folders

```
// ✅ Good: kebab-case for files
product-service.ts
user-profile.tsx
order-form.tsx

// ✅ Good: PascalCase for component files
ProductList.tsx
UserCard.tsx

// ❌ Bad: Mixed conventions
Product_Service.ts
userProfile.tsx
```

### Boolean Variables

```typescript
// ✅ Good: Use is/has/can prefix
const isLoading = true
const hasPermission = false
const canEdit = true
const shouldUpdate = false

// ❌ Bad: No prefix
const loading = true
const permission = false
```

## File Organization

### Project Structure

```
src/
├── app/                    # Next.js app directory
│   ├── api/               # API routes
│   ├── (auth)/            # Auth route group
│   └── [locale]/          # Localized routes
├── components/            # React components
│   ├── common/           # Shared components
│   ├── layout/           # Layout components
│   └── [feature]/        # Feature-specific components
├── contexts/             # React contexts
├── hooks/                # Custom hooks
├── lib/                  # Core libraries
│   ├── api/             # API client
│   ├── middleware/      # Middleware
│   ├── services/        # Business logic
│   └── utils/           # Utilities
├── types/                # TypeScript types
└── __tests__/           # Tests
```

### Import Order

```typescript
// ✅ Good: Organized imports
// 1. External dependencies
import { useState, useEffect } from 'react'
import { Box, Button } from '@mui/material'

// 2. Internal modules
import { ProductService } from '@/lib/services/product'
import { useAuth } from '@/contexts/AuthContext'

// 3. Components
import { ProductForm } from '@/components/products/ProductForm'

// 4. Types
import type { Product } from '@/types/erp'

// 5. Styles (if any)
import styles from './ProductList.module.css'
```

## Comments and Documentation

### JSDoc Comments

```typescript
/**
 * Calculates the total price including tax
 * 
 * @param items - Array of order items
 * @param taxRate - Tax rate as decimal (e.g., 0.18 for 18%)
 * @returns Total price including tax
 * 
 * @example
 * ```typescript
 * const total = calculateTotal([
 *   { price: 100, quantity: 2 }
 * ], 0.18)
 * // Returns: 236
 * ```
 */
function calculateTotal(items: OrderItem[], taxRate: number): number {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  return subtotal * (1 + taxRate)
}
```

### Inline Comments

```typescript
// ✅ Good: Explain why, not what
// Use exponential backoff to avoid overwhelming the server
const delay = Math.pow(2, retryCount) * 1000

// ❌ Bad: Stating the obvious
// Multiply by 1000 to convert to milliseconds
const delay = seconds * 1000
```

### TODO Comments

```typescript
// ✅ Good: TODO with context and assignee
// TODO(john): Implement caching to improve performance
// See issue #123 for details

// ❌ Bad: Vague TODO
// TODO: fix this
```

## Error Handling

### Try-Catch Blocks

```typescript
// ✅ Good: Specific error handling
async function createProduct(data: CreateProductInput): Promise<Product> {
  try {
    const validated = await validateProduct(data)
    const product = await productService.create(validated)
    return product
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new ServiceError('Invalid product data', error)
    }
    if (error instanceof DuplicateError) {
      throw new ServiceError('Product SKU already exists', error)
    }
    throw new ServiceError('Failed to create product', error)
  }
}

// ❌ Bad: Generic error handling
async function createProduct(data) {
  try {
    return await productService.create(data)
  } catch (error) {
    console.error(error)
    throw error
  }
}
```

### Custom Errors

```typescript
// ✅ Good: Custom error classes
export class ValidationError extends Error {
  constructor(
    message: string,
    public field: string,
    public value: unknown
  ) {
    super(message)
    this.name = 'ValidationError'
  }
}

export class ServiceError extends Error {
  constructor(
    message: string,
    public cause?: Error
  ) {
    super(message)
    this.name = 'ServiceError'
  }
}
```

## Testing Style

### Test Structure

```typescript
// ✅ Good: Clear test structure
describe('ProductService', () => {
  describe('createProduct', () => {
    it('should create product with valid data', async () => {
      // Arrange
      const service = new ProductService(mockSupabase)
      const productData = { name: 'Test Product', sku: 'TEST-001' }
      
      // Act
      const result = await service.createProduct(productData)
      
      // Assert
      expect(result).toHaveProperty('id')
      expect(result.name).toBe(productData.name)
    })
    
    it('should throw error for duplicate SKU', async () => {
      // Arrange
      const service = new ProductService(mockSupabase)
      const productData = { name: 'Test', sku: 'DUPLICATE' }
      
      // Act & Assert
      await expect(service.createProduct(productData))
        .rejects
        .toThrow(DuplicateError)
    })
  })
})
```

### Test Naming

```typescript
// ✅ Good: Descriptive test names
it('should return empty array when no products exist')
it('should filter products by category')
it('should throw ValidationError for negative price')

// ❌ Bad: Vague test names
it('works')
it('test product')
it('should pass')
```

## SQL Style

### Query Formatting

```sql
-- ✅ Good: Readable SQL formatting
SELECT
  p.id,
  p.name,
  p.sku,
  c.name AS category_name,
  i.quantity
FROM erp_products p
LEFT JOIN product_categories c ON c.id = p.category_id
LEFT JOIN current_inventory i ON i.product_id = p.id
WHERE p.company_id = $1
  AND p.status = 'active'
ORDER BY p.name ASC
LIMIT 20 OFFSET 0;

-- ❌ Bad: Unreadable SQL
select p.id,p.name,p.sku,c.name as category_name,i.quantity from erp_products p left join product_categories c on c.id=p.category_id left join current_inventory i on i.product_id=p.id where p.company_id=$1 and p.status='active' order by p.name asc limit 20 offset 0;
```

### Table and Column Names

```sql
-- ✅ Good: snake_case for tables and columns
CREATE TABLE erp_products (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ❌ Bad: Mixed case
CREATE TABLE ErpProducts (
  Id UUID PRIMARY KEY,
  CompanyId UUID NOT NULL,
  ProductName VARCHAR(255) NOT NULL
);
```

## Git Practices

### Commit Messages

```bash
# ✅ Good: Clear, descriptive commit messages
feat(inventory): add batch tracking support
fix(sales): correct tax calculation for international orders
docs(api): update authentication guide
refactor(services): extract common validation logic

# ❌ Bad: Vague commit messages
update code
fix bug
changes
wip
```

### Branch Names

```bash
# ✅ Good: Descriptive branch names
feature/batch-tracking
fix/tax-calculation-bug
docs/api-authentication
refactor/validation-logic

# ❌ Bad: Unclear branch names
my-branch
test
fix
update
```

## Linting and Formatting

### ESLint Configuration

The project uses ESLint with the following key rules:

- `no-console`: Warn (use proper logging)
- `no-unused-vars`: Error
- `@typescript-eslint/explicit-function-return-type`: Warn
- `@typescript-eslint/no-explicit-any`: Error

### Prettier Configuration

```json
{
  "semi": false,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100
}
```

### Running Linters

```bash
# Check for linting errors
npm run lint

# Fix auto-fixable errors
npm run lint:fix

# Format code
npm run format
```

## IDE Configuration

### VS Code Settings

```json
{
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  },
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true
}
```

### Recommended Extensions

- ESLint
- Prettier
- TypeScript and JavaScript Language Features
- GitLens
- Error Lens

## Resources

- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [React Documentation](https://react.dev/)
- [Airbnb JavaScript Style Guide](https://github.com/airbnb/javascript)
- [Clean Code JavaScript](https://github.com/ryanmcdermott/clean-code-javascript)
