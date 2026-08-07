# Product Management Module

## Overview

The Product Management module provides comprehensive functionality for managing products with advanced inventory tracking capabilities including batch, serial, and expiry date tracking.

## Features

### 1. Product Service (`lib/services/product.ts`)

The `ProductService` class extends `BaseService` and provides:

- **Advanced Filtering**: Search and filter products by multiple criteria
- **Product CRUD Operations**: Create, read, update, and delete products
- **SKU & Barcode Lookup**: Find products by SKU or barcode
- **Image Management**: Upload and manage multiple product images
- **Bulk Import**: Import products from CSV files
- **Inventory Tracking**: View product inventory across warehouses
- **Low Stock Alerts**: Identify products below reorder point
- **Validation**: Automatic validation of prices, stock levels, and SKU uniqueness

#### Key Methods

```typescript
// Get products with advanced filtering
getProducts(filters: ProductFilters, options?: PaginationOptions)

// Create a new product
createProduct(productData: ProductInsert)

// Update existing product
updateProduct(id: string, productData: ProductUpdate)

// Delete product (soft delete)
deleteProduct(id: string)

// Get product by SKU or barcode
getProductBySKU(companyId: string, sku: string)
getProductByBarcode(companyId: string, barcode: string)

// Upload product images
uploadProductImages(productId: string, files: File[])

// Bulk import products
bulkImportProducts(companyId: string, products: ProductInsert[])

// Get product inventory across warehouses
getProductInventory(productId: string)

// Get low stock products
getLowStockProducts(companyId: string)
```

### 2. Product Form Component (`components/products/ProductForm.tsx`)

A comprehensive form for creating and editing products with:

- **Basic Information**: SKU, name, description, category, brand
- **Pricing**: Cost price, selling price, MRP, tax rate, HSN code
- **Inventory Settings**: Unit of measure, stock levels, reorder point, lead time
- **Tracking Method Selection**: Choose between none, batch, serial, or expiry tracking
- **Image Upload**: Upload multiple product images with preview
- **Validation**: Real-time validation of prices and stock levels
- **Responsive Design**: Works on desktop and mobile devices

#### Tracking Methods

1. **No Tracking**: Standard inventory tracking by quantity
2. **Batch Tracking**: Track products by batch/lot numbers
3. **Serial Tracking**: Track individual items by serial numbers
4. **Expiry Tracking**: Track products with expiry dates

### 3. Product Import Component (`components/products/ProductImport.tsx`)

Bulk import products from CSV files:

- **Template Download**: Download CSV template with correct format
- **File Upload**: Upload CSV files for bulk import
- **Validation**: Validate data before import
- **Error Reporting**: Detailed error messages for failed imports
- **Progress Tracking**: Visual progress indicator during import
- **Results Summary**: Display successful and failed imports

#### CSV Template Format

```csv
sku,name,description,category_id,brand,unit_of_measure,cost_price,selling_price,mrp,tax_rate,hsn_code,barcode,min_stock_level,max_stock_level,reorder_point,lead_time_days,tracking_method,status,weight
PROD001,Sample Product,Sample description,,Sample Brand,PCS,100,150,180,18,1234,BAR001,10,100,20,7,none,active,0.5
```

### 4. Products Page (`app/inventory/products/page.tsx`)

Main products management interface with:

- **Product List**: Paginated table of all products
- **Advanced Filters**: Search, category, status, tracking method filters
- **Quick Actions**: Edit, delete products from the list
- **Bulk Import**: Import products from CSV
- **Empty State**: Helpful message when no products exist
- **Responsive Design**: Mobile-friendly interface

## Usage Examples

### Creating a Product

```typescript
import { ProductService } from '@/lib/services/product'
import { createClient } from '@/lib/supabase'

const supabase = createClient()
const productService = new ProductService(supabase)

const newProduct = await productService.createProduct({
  company_id: 'company-id',
  sku: 'PROD001',
  name: 'Sample Product',
  description: 'Product description',
  unit_of_measure: 'PCS',
  cost_price: 100,
  selling_price: 150,
  tax_rate: 18,
  min_stock_level: 10,
  tracking_method: 'batch',
  status: 'active',
  images: [],
  attributes: {},
})
```

### Searching Products

```typescript
const { products, total } = await productService.getProducts(
  {
    company_id: 'company-id',
    search: 'laptop',
    category_id: 'electronics',
    status: 'active',
  },
  {
    limit: 10,
    offset: 0,
    orderBy: { column: 'name', ascending: true },
  }
)
```

### Uploading Product Images

```typescript
const imageFiles = [file1, file2, file3]
const imageUrls = await productService.uploadProductImages(
  productId,
  imageFiles
)
```

### Bulk Importing Products

```typescript
const products = [
  {
    sku: 'PROD001',
    name: 'Product 1',
    cost_price: 100,
    selling_price: 150,
    // ... other fields
  },
  // ... more products
]

const result = await productService.bulkImportProducts(companyId, products)
console.log(`Success: ${result.success.length}, Errors: ${result.errors.length}`)
```

## Database Schema

The module uses the `erp_products` table with the following key fields:

- `id`: UUID primary key
- `company_id`: Foreign key to companies table
- `category_id`: Foreign key to product_categories table
- `sku`: Unique product identifier
- `name`: Product name
- `description`: Product description
- `brand`: Product brand
- `unit_of_measure`: Unit (PCS, KG, L, etc.)
- `cost_price`: Purchase cost
- `selling_price`: Selling price
- `mrp`: Maximum retail price
- `tax_rate`: Tax percentage
- `hsn_code`: HSN code for GST
- `barcode`: Product barcode
- `min_stock_level`: Minimum stock level
- `max_stock_level`: Maximum stock level
- `reorder_point`: Reorder point for automatic alerts
- `lead_time_days`: Lead time in days
- `tracking_method`: Tracking method (none, batch, serial, expiry)
- `status`: Product status (active, inactive, discontinued)
- `images`: Array of image URLs
- `attributes`: JSON object for custom attributes
- `weight`: Product weight
- `dimensions`: Product dimensions

## Validation Rules

1. **SKU Uniqueness**: SKU must be unique per company
2. **Price Validation**: Cost price must be less than or equal to selling price
3. **Stock Levels**: Min stock level must be less than max stock level
4. **Reorder Point**: Should be between min and max stock levels
5. **Required Fields**: SKU, name, unit of measure, cost price, selling price, tax rate, min stock level
6. **Delete Validation**: Cannot delete products with existing inventory

## Integration Points

### With Inventory Module
- Products are linked to inventory transactions
- Current inventory is tracked per warehouse
- Batch/serial/expiry tracking based on product settings

### With Purchase Orders
- Products are selected in purchase order line items
- Cost price is used for purchase order calculations

### With Sales Orders
- Products are selected in sales order line items
- Selling price is used for sales order calculations
- Inventory availability is checked before order confirmation

### With Barcode Module
- Products can be scanned using barcode
- Barcode lookup for quick product identification

## Best Practices

1. **Use Unique SKUs**: Ensure SKUs are unique and meaningful
2. **Set Reorder Points**: Configure reorder points to avoid stockouts
3. **Choose Appropriate Tracking**: Select tracking method based on product type
4. **Upload Images**: Add product images for better identification
5. **Regular Updates**: Keep product information up to date
6. **Bulk Import**: Use bulk import for adding multiple products
7. **Category Organization**: Organize products into categories
8. **Price Management**: Regularly review and update prices

## Error Handling

The module includes comprehensive error handling:

- **Validation Errors**: Clear messages for validation failures
- **Duplicate SKU**: Prevents duplicate SKU creation
- **Database Errors**: Handles database connection and query errors
- **File Upload Errors**: Handles image upload failures
- **Import Errors**: Detailed error reporting for bulk imports

## Future Enhancements

- Product variants (size, color, etc.)
- Product bundles and kits
- Price history tracking
- Product lifecycle management
- Advanced search with filters
- Product comparison
- Product reviews and ratings
- Integration with e-commerce platforms

## Related Modules

- **Inventory Management**: Track product inventory
- **Purchase Orders**: Order products from suppliers
- **Sales Orders**: Sell products to customers
- **Barcode Management**: Scan and print barcodes
- **Warehouse Management**: Manage product locations

## Support

For issues or questions about the Product Management module, please refer to:
- Design Document: `.kiro/specs/comprehensive-erp-system/design.md`
- Requirements: `.kiro/specs/comprehensive-erp-system/requirements.md`
- Tasks: `.kiro/specs/comprehensive-erp-system/tasks.md`
