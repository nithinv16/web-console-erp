# Product Management

## Overview

The Product Management module allows you to create, manage, and organize all products in your inventory. This includes setting up product details, pricing, tracking methods, and categories.

## Key Features

- ✅ Comprehensive product information management
- ✅ Multiple tracking methods (batch, serial, expiry)
- ✅ Category and brand organization
- ✅ Pricing and cost management
- ✅ Barcode generation and management
- ✅ Multi-warehouse stock visibility
- ✅ Bulk import/export
- ✅ Product images and documents

## Accessing Product Management

**Navigation:** Inventory > Products

**Required Permission:** `inventory.products.view`

---

## Creating a New Product

### Step-by-Step Guide

1. **Navigate to Products**
   - Go to **Inventory > Products**
   - Click **Add Product** button

2. **Enter Basic Information**
   
   **Required Fields:**
   - **SKU** (Stock Keeping Unit): Unique identifier
     - Example: `PROD-001`, `NESTLE-MAGGI-100G`
     - Must be unique across your company
   - **Product Name**: Descriptive name
     - Example: "Maggi 2-Minute Noodles 100g"
   - **Unit of Measure**: Base unit for the product
     - Examples: Piece, Kg, Liter, Box, Carton

   **Optional Fields:**
   - **Category**: Product category for organization
   - **Brand**: Product brand
   - **Description**: Detailed product description
   - **HSN Code**: For GST compliance (India)

3. **Set Pricing**
   
   - **Cost Price**: Your purchase cost
   - **Selling Price**: Default selling price
   - **MRP**: Maximum Retail Price (optional)
   - **Tax Rate**: GST/VAT percentage
     - Common rates: 0%, 5%, 12%, 18%, 28%

4. **Configure Tracking Method**
   
   Choose how you want to track this product:
   
   **None (Default)**
   - Simple quantity tracking
   - Best for: Non-perishable, non-serialized items
   
   **Batch Tracking**
   - Track products in batches/lots
   - Best for: Manufactured goods, bulk items
   - Example: Production batch "BATCH-2024-001"
   
   **Serial Tracking**
   - Track individual items with unique serial numbers
   - Best for: Electronics, machinery, high-value items
   - Example: Serial "SN-12345678"
   
   **Expiry Tracking**
   - Track products with expiration dates
   - Best for: Food, medicines, cosmetics
   - System alerts before expiry

5. **Set Stock Levels**
   
   - **Minimum Stock Level**: Alert threshold
   - **Maximum Stock Level**: Upper limit (optional)
   - **Reorder Point**: When to reorder
   - **Lead Time (Days)**: Supplier delivery time

6. **Add Barcode**
   
   - **Option 1**: Enter existing barcode
   - **Option 2**: Click **Generate Barcode** for automatic generation
   - System supports: EAN-13, UPC, Code 128

7. **Upload Images**
   
   - Click **Upload Images**
   - Select up to 5 images
   - First image becomes primary
   - Supported formats: JPG, PNG
   - Max size: 5MB per image

8. **Save Product**
   
   - Click **Save** to create product
   - Product is now available for transactions

### Example: Creating a Food Product

```
SKU: NESTLE-MAGGI-100G
Name: Maggi 2-Minute Noodles 100g
Category: Food & Beverages > Instant Noodles
Brand: Nestlé
Unit of Measure: Piece
Cost Price: ₹10.00
Selling Price: ₹12.00
MRP: ₹12.00
Tax Rate: 12%
HSN Code: 19023010
Tracking Method: Expiry
Min Stock: 100
Reorder Point: 200
Lead Time: 7 days
```

---

## Managing Products

### Viewing Products

**List View:**
- Shows all products in a table
- Columns: SKU, Name, Category, Stock, Price, Status
- Use filters to narrow down results

**Card View:**
- Visual grid with product images
- Quick overview of key information
- Click card to view details

### Searching Products

**Quick Search:**
- Use search box at top
- Searches: SKU, Name, Barcode
- Real-time results as you type

**Advanced Filters:**
- Category
- Brand
- Status (Active/Inactive)
- Stock level (In Stock/Low Stock/Out of Stock)
- Tracking method

### Editing Products

1. Click on product to open details
2. Click **Edit** button
3. Modify fields as needed
4. Click **Save Changes**

**Note:** SKU cannot be changed after creation

### Deactivating Products

To stop using a product without deleting:
1. Open product details
2. Click **Deactivate**
3. Confirm action
4. Product status changes to "Inactive"
5. Product won't appear in new transactions

To reactivate: Click **Activate**

### Deleting Products

⚠️ **Warning:** Products with transaction history cannot be deleted.

To delete a product:
1. Ensure no transactions exist
2. Open product details
3. Click **Delete**
4. Confirm deletion
5. Product is permanently removed

---

## Product Categories

### Creating Categories

1. Go to **Inventory > Products**
2. Click **Manage Categories**
3. Click **Add Category**
4. Enter category name
5. Select parent category (for subcategories)
6. Click **Save**

### Category Hierarchy

Example structure:
```
Electronics
├── Mobile Phones
│   ├── Smartphones
│   └── Feature Phones
├── Laptops
└── Accessories

Food & Beverages
├── Instant Noodles
├── Snacks
└── Beverages
```

### Benefits of Categories

- ✅ Organized product catalog
- ✅ Easy filtering and searching
- ✅ Category-wise reports
- ✅ Bulk operations on categories

---

## Tracking Methods in Detail

### Batch Tracking

**When to Use:**
- Products manufactured in batches
- Products purchased in lots
- Need to track batch-specific information

**How It Works:**
1. When receiving stock, enter batch number
2. System tracks quantity per batch
3. When selling, select which batch to use
4. Can implement FIFO (First In First Out)

**Example:**
```
Product: Wheat Flour 50kg
Batch: BATCH-2024-001
Quantity: 100 bags
Manufacturing Date: 01-Jan-2024
```

### Serial Number Tracking

**When to Use:**
- High-value items
- Items requiring warranty tracking
- Items needing individual identification

**How It Works:**
1. When receiving, enter serial numbers (one per item)
2. System tracks each serial number
3. When selling, select specific serial numbers
4. Full traceability of each item

**Example:**
```
Product: Dell Laptop XPS 15
Serial Numbers:
- SN-001234567890
- SN-001234567891
- SN-001234567892
```

### Expiry Date Tracking

**When to Use:**
- Perishable goods
- Medicines and pharmaceuticals
- Cosmetics and personal care

**How It Works:**
1. When receiving, enter expiry date
2. System tracks quantity per expiry date
3. Alerts generated before expiry (30, 15, 7 days)
4. FEFO (First Expiry First Out) picking

**Example:**
```
Product: Milk 1L
Batch: LOT-2024-001
Quantity: 50 units
Expiry Date: 15-Jan-2024
Alert: 7 days before expiry
```

---

## Pricing Management

### Setting Prices

**Cost Price:**
- Your purchase cost from supplier
- Used for profit calculations
- Can vary by supplier

**Selling Price:**
- Default price for sales
- Can be overridden in transactions
- Used in quotations and orders

**MRP (Maximum Retail Price):**
- Legal requirement in some countries
- Printed on product packaging
- Cannot sell above MRP

### Price History

System maintains price history:
- View all price changes
- See who changed prices and when
- Useful for analysis and audits

To view:
1. Open product details
2. Click **Price History** tab
3. View chronological list of changes

### Customer-Specific Pricing

Set special prices for specific customers:
1. Go to **Sales > Pricing Rules**
2. Create pricing rule
3. Select customer and product
4. Set special price
5. System applies automatically in transactions

---

## Bulk Operations

### Bulk Import

Import multiple products from Excel/CSV:

1. **Download Template**
   - Click **Import Products**
   - Download Excel template
   - Template has all required columns

2. **Fill Template**
   - One product per row
   - Follow format exactly
   - Required fields must be filled

3. **Upload File**
   - Click **Choose File**
   - Select your filled template
   - Click **Upload**

4. **Review & Confirm**
   - System validates data
   - Shows errors if any
   - Fix errors and re-upload
   - Click **Confirm Import**

**Template Columns:**
```
SKU, Name, Category, Brand, Unit, Cost Price, Selling Price, 
MRP, Tax Rate, HSN Code, Tracking Method, Min Stock, 
Reorder Point, Lead Time, Barcode, Status
```

### Bulk Export

Export products to Excel:
1. Apply filters if needed
2. Click **Export**
3. Select format (Excel/CSV)
4. File downloads automatically

### Bulk Update

Update multiple products at once:
1. Select products (checkboxes)
2. Click **Bulk Actions**
3. Choose action:
   - Update category
   - Update brand
   - Update tax rate
   - Update status
   - Update prices (by percentage)
4. Enter new values
5. Click **Apply**

---

## Product Images

### Adding Images

1. Open product details
2. Go to **Images** tab
3. Click **Upload Images**
4. Select up to 5 images
5. Images upload automatically

### Image Guidelines

**Recommended:**
- Size: 800x800 pixels
- Format: JPG or PNG
- Background: White or transparent
- Quality: High resolution
- File size: Under 2MB

**Tips:**
- Use clear, well-lit photos
- Show product from multiple angles
- Include packaging if relevant
- Avoid watermarks

### Managing Images

- **Set Primary**: Click star icon
- **Reorder**: Drag and drop
- **Delete**: Click trash icon
- **View Full Size**: Click image

---

## Product Documents

Attach documents to products:

**Supported Documents:**
- Product specifications
- Safety data sheets (SDS)
- Certificates
- User manuals
- Warranty information

**To Attach:**
1. Open product details
2. Go to **Documents** tab
3. Click **Upload Document**
4. Select file
5. Add description
6. Click **Upload**

---

## Stock Visibility

### Viewing Stock Levels

From product details:
1. Go to **Stock** tab
2. View stock by warehouse
3. See:
   - On-hand quantity
   - Reserved quantity
   - Available quantity
   - In-transit quantity

### Stock Movements

View all stock movements:
1. Go to **Movements** tab
2. See chronological list:
   - Date and time
   - Transaction type
   - Quantity
   - Warehouse
   - Reference
   - User

### Stock Valuation

View product valuation:
1. Go to **Valuation** tab
2. See:
   - Total quantity
   - Average cost
   - Total value
   - Valuation method (FIFO/Weighted Average)

---

## Barcode Management

### Generating Barcodes

**Automatic Generation:**
1. Open product
2. Click **Generate Barcode**
3. System creates unique barcode
4. Barcode saved automatically

**Manual Entry:**
1. Open product
2. Enter barcode in field
3. System validates uniqueness
4. Save product

### Printing Barcode Labels

1. Select products
2. Click **Print Labels**
3. Choose label template
4. Set quantity per product
5. Click **Print**
6. Print to label printer or PDF

### Scanning Barcodes

Use barcode scanner or mobile camera:
1. Click **Scan** on any product field
2. Allow camera access
3. Point at barcode
4. System finds product automatically

---

## Reports

### Product Reports

Available reports:
- **Product List**: All products with details
- **Stock Summary**: Current stock levels
- **Low Stock Report**: Products below reorder point
- **Expiring Products**: Items expiring soon
- **Product Valuation**: Stock value by product
- **ABC Analysis**: Products by value contribution
- **Slow Moving Items**: Products with low turnover

### Generating Reports

1. Go to **Reports > Inventory**
2. Select report type
3. Set filters:
   - Date range
   - Category
   - Warehouse
   - Status
4. Click **Generate**
5. Export to PDF/Excel if needed

---

## Best Practices

### Naming Conventions

✅ **Good:**
- "Maggi 2-Minute Noodles 100g"
- "Dell Laptop XPS 15 i7 16GB"
- "Paracetamol 500mg Tablet"

❌ **Avoid:**
- "Product 1"
- "Item"
- "ABC"

### SKU Conventions

Create meaningful SKUs:
```
Format: [BRAND]-[PRODUCT]-[VARIANT]
Examples:
- NESTLE-MAGGI-100G
- DELL-XPS15-I7-16GB
- PARA-500MG-TAB
```

### Category Organization

- Keep hierarchy simple (max 3 levels)
- Use consistent naming
- Group related products
- Review and reorganize periodically

### Data Quality

- ✅ Enter complete information
- ✅ Use consistent units
- ✅ Keep prices updated
- ✅ Add clear descriptions
- ✅ Upload quality images
- ✅ Set accurate stock levels
- ✅ Review data regularly

### Regular Maintenance

**Weekly:**
- Review low stock alerts
- Update prices if needed
- Check for duplicates

**Monthly:**
- Review inactive products
- Update categories
- Clean up data
- Generate stock reports

**Quarterly:**
- Audit product data
- Review tracking methods
- Optimize categories
- Archive obsolete products

---

## Troubleshooting

### Cannot Create Product

**Issue:** Save button is disabled

**Solutions:**
- Check all required fields are filled
- Ensure SKU is unique
- Verify prices are valid numbers
- Check you have create permission

### Duplicate SKU Error

**Issue:** "SKU already exists"

**Solutions:**
- Choose a different SKU
- Check if product already exists
- Search for existing product
- Contact administrator if needed

### Barcode Not Scanning

**Issue:** Scanner doesn't recognize barcode

**Solutions:**
- Ensure barcode is clear and undamaged
- Check scanner is configured correctly
- Try manual entry
- Regenerate barcode if needed

### Stock Not Updating

**Issue:** Stock level doesn't change after transaction

**Solutions:**
- Check transaction is completed
- Verify warehouse is correct
- Refresh the page
- Check audit log for updates
- Contact administrator if issue persists

---

## Keyboard Shortcuts

- `Ctrl + N` - New product
- `Ctrl + S` - Save product
- `Ctrl + F` - Search products
- `Ctrl + E` - Edit product
- `Esc` - Cancel/Close
- `Ctrl + P` - Print barcode labels

---

## Related Topics

- [Inventory Tracking](./04-inventory-tracking.md)
- [Batch & Serial Tracking](./05-batch-serial-tracking.md)
- [Barcode Integration](./08-barcode-integration.md)
- [Purchase Orders](./10-purchase-orders.md)
- [Sales Orders](./15-sales-orders.md)

---

## Video Tutorials

📹 [Creating Your First Product](../video-tutorials.md#creating-first-product)  
📹 [Bulk Import Products](../video-tutorials.md#bulk-import-products)  
📹 [Setting Up Batch Tracking](../video-tutorials.md#batch-tracking)  
📹 [Barcode Generation and Printing](../video-tutorials.md#barcode-generation)

---

**Need Help?** Contact your system administrator or check the [FAQ](../faq.md).
