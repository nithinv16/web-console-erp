# Product Management Module - Quick Start Guide

## Getting Started

The Product Management module allows you to manage your product catalog with advanced inventory tracking capabilities.

## Accessing the Module

Navigate to: **Inventory → Products** (`/inventory/products`)

## Creating Your First Product

### Step 1: Click "Add Product"
Click the "Add Product" button in the top-right corner.

### Step 2: Fill in Basic Information
- **SKU**: Unique product identifier (e.g., PROD001)
- **Barcode**: Optional barcode for scanning
- **Product Name**: Full product name
- **Description**: Detailed product description
- **Category**: Select from existing categories
- **Brand**: Product brand name

### Step 3: Set Pricing
- **Cost Price**: Your purchase cost
- **Selling Price**: Your selling price (must be ≥ cost price)
- **MRP**: Maximum Retail Price (optional)
- **Tax Rate**: GST/Tax percentage (default: 18%)
- **HSN Code**: HSN code for GST compliance

### Step 4: Configure Inventory Settings
- **Unit of Measure**: PCS, KG, L, etc.
- **Weight**: Product weight in kg
- **Min Stock Level**: Minimum quantity to maintain
- **Max Stock Level**: Maximum quantity to store
- **Reorder Point**: When to reorder (triggers alerts)
- **Lead Time**: Days to receive from supplier

### Step 5: Choose Tracking Method
Select how you want to track this product:

- **No Tracking**: Standard quantity tracking
- **Batch Tracking**: Track by batch/lot numbers (for bulk items)
- **Serial Tracking**: Track individual items (for electronics, etc.)
- **Expiry Tracking**: Track expiry dates (for perishables)

### Step 6: Upload Images (Optional)
- Click "Upload Images"
- Select one or more product images
- Preview and remove unwanted images
- Images help with product identification

### Step 7: Save
Click "Create" to save your product.

## Searching and Filtering Products

### Search Bar
Type in the search box to find products by:
- Product name
- SKU
- Barcode

### Filters
Use the filter dropdowns to narrow down results:
- **Category**: Filter by product category
- **Status**: Active, Inactive, or Discontinued
- **Tracking**: Filter by tracking method

### Refresh
Click the "Refresh" button to reload the product list.

## Editing Products

1. Find the product in the list
2. Click the **Edit** icon (pencil)
3. Make your changes
4. Click "Update" to save

**Note**: SKU cannot be changed after creation.

## Deleting Products

1. Find the product in the list
2. Click the **Delete** icon (trash)
3. Confirm the deletion

**Important**: Products with existing inventory cannot be deleted. They will be marked as "Discontinued" instead.

## Bulk Import Products

### Step 1: Download Template
1. Click the "Import" button
2. Click "Download Template"
3. Open the CSV file in Excel or Google Sheets

### Step 2: Fill in Product Data
The template includes these columns:
- sku (required)
- name (required)
- description
- category_id
- brand
- unit_of_measure (required)
- cost_price (required)
- selling_price (required)
- mrp
- tax_rate (required)
- hsn_code
- barcode
- min_stock_level (required)
- max_stock_level
- reorder_point
- lead_time_days
- tracking_method (none/batch/serial/expiry)
- status (active/inactive/discontinued)
- weight

### Step 3: Upload CSV
1. Click "Select CSV File"
2. Choose your filled template
3. Click "Import"

### Step 4: Review Results
- Green chip shows successful imports
- Red chip shows errors
- Error table lists specific issues with row numbers

## Understanding Product Status

### Active
- Product is available for sale
- Appears in product selection lists
- Can be added to orders

### Inactive
- Product is temporarily unavailable
- Does not appear in product selection
- Can be reactivated later

### Discontinued
- Product is permanently discontinued
- Cannot be added to new orders
- Historical data is preserved

## Understanding Tracking Methods

### No Tracking
- Simple quantity tracking
- Best for: Office supplies, consumables
- Example: Pens, paper, cleaning supplies

### Batch Tracking
- Track products by batch/lot numbers
- Best for: Manufactured goods, bulk items
- Example: Food items, chemicals, raw materials
- Use when: Multiple batches with different properties

### Serial Tracking
- Track individual items by serial number
- Best for: High-value items, electronics
- Example: Laptops, phones, machinery
- Use when: Need to track individual item history

### Expiry Tracking
- Track products with expiry dates
- Best for: Perishable goods, medicines
- Example: Food, pharmaceuticals, cosmetics
- Use when: Need to manage product expiration

## Best Practices

### 1. Use Meaningful SKUs
- Create a SKU naming convention
- Example: CAT-BRAND-SIZE (ELEC-DELL-15)
- Keep it short but descriptive

### 2. Set Accurate Reorder Points
- Calculate based on:
  - Average daily sales
  - Lead time from supplier
  - Safety stock buffer
- Formula: (Daily Sales × Lead Time) + Safety Stock

### 3. Choose the Right Tracking Method
- Consider product value
- Consider regulatory requirements
- Consider operational complexity

### 4. Upload Product Images
- Use clear, high-quality images
- Show product from multiple angles
- Helps with identification and sales

### 5. Keep Information Updated
- Review prices regularly
- Update stock levels
- Maintain accurate descriptions

### 6. Use Categories
- Organize products into logical categories
- Makes searching easier
- Helps with reporting

### 7. Regular Audits
- Review inactive products
- Check for duplicate SKUs
- Verify pricing accuracy

## Common Issues and Solutions

### Issue: "Product with this SKU already exists"
**Solution**: Each SKU must be unique. Check if the product already exists or use a different SKU.

### Issue: "Cost price cannot be greater than selling price"
**Solution**: Ensure your selling price is higher than your cost price. Check for data entry errors.

### Issue: "Cannot delete product with existing inventory"
**Solution**: Products with inventory are marked as "Discontinued" instead of deleted. This preserves historical data.

### Issue: CSV import shows many errors
**Solution**: 
- Download the template again
- Ensure all required fields are filled
- Check data types (numbers should be numbers, not text)
- Verify SKUs are unique

### Issue: Images not uploading
**Solution**:
- Check file size (should be < 5MB)
- Use supported formats (JPG, PNG, GIF)
- Check internet connection
- Try uploading fewer images at once

## Tips for Efficient Product Management

1. **Start Small**: Add a few products first to understand the system
2. **Use Import**: For large catalogs, use CSV import instead of manual entry
3. **Set Up Categories First**: Create categories before adding products
4. **Consistent Naming**: Use consistent naming conventions
5. **Regular Updates**: Schedule regular reviews of product data
6. **Use Filters**: Learn to use filters effectively for quick access
7. **Document Conventions**: Write down your SKU and naming conventions

## Next Steps

After setting up products, you can:

1. **Set Up Inventory**: Add initial stock quantities
2. **Create Purchase Orders**: Order products from suppliers
3. **Create Sales Orders**: Sell products to customers
4. **Track Inventory**: Monitor stock levels and movements
5. **Generate Reports**: Analyze product performance

## Need Help?

- Check the full documentation: `lib/services/PRODUCT_MODULE_README.md`
- Review the design document: `.kiro/specs/comprehensive-erp-system/design.md`
- See requirements: `.kiro/specs/comprehensive-erp-system/requirements.md`

## Video Tutorials (Coming Soon)

- Creating your first product
- Bulk importing products
- Setting up tracking methods
- Managing product images
- Using advanced filters

---

**Module Version**: 1.0
**Last Updated**: 2025-10-10
