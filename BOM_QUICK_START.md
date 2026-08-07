# Bill of Materials (BOM) - Quick Start Guide

## Overview
The Bill of Materials (BOM) module allows you to define the components and materials required to manufacture products. It supports multi-level BOMs, versioning, and automatic cost calculations.

## Accessing the BOM Module

Navigate to: **Manufacturing → Bill of Materials**

## Creating Your First BOM

### Step 1: Select a Product
1. Use the product dropdown at the top of the page
2. Search by SKU or product name
3. Select the product you want to create a BOM for

### Step 2: Create BOM
1. Click the **"Create BOM"** button
2. Set the **Effective Date** (defaults to today)
3. The product information will be displayed

### Step 3: Add Components
1. Click **"Add Component"** to add a row
2. For each component:
   - **Component**: Select the component product from dropdown
   - **Quantity**: Enter the quantity required per unit
   - **Unit Cost**: Auto-filled from product cost (can override)
   - **Waste %**: Enter expected waste percentage (0-100)
   - **Optional**: Mark if component is optional
   - **Notes**: Add any relevant notes

3. Add multiple components as needed
4. Remove components using the delete icon

### Step 4: Review Costs
1. Switch to the **"Cost Breakdown"** tab
2. Review:
   - Material Cost
   - Waste Cost
   - Total Cost
   - Detailed line-item breakdown

### Step 5: Save
1. Click **"Save BOM"**
2. The BOM is now active and ready to use

## Viewing BOM Details

### Components Tab
- View all components in the BOM
- See quantities, costs, and waste percentages
- Identify optional components
- Delete individual components

### Multi-Level BOM Tab
- View hierarchical structure if components have their own BOMs
- See quantity requirements at each level
- Understand total material requirements
- View cost rollup through levels

### Flattened BOM Tab
- See aggregated material requirements
- View total quantities needed across all levels
- Useful for purchasing and inventory planning
- Shows consolidated costs

### Versions Tab
- View all historical BOM versions
- See effective dates for each version
- Identify the active version
- Expand to see component details for each version

## Editing a BOM

1. Select the product
2. Click **"Edit"** button
3. Modify components, quantities, or costs
4. Save changes

**Note**: Editing creates a new version. The old version is automatically expired.

## Copying a BOM

1. Select the source product
2. Click **"Copy"** button
3. The form opens with all components pre-filled
4. Select a different product
5. Modify as needed
6. Save

## Understanding BOM Costs

### Material Cost
Sum of (Quantity × Unit Cost) for all components

### Waste Cost
Material Cost × (Waste Percentage / 100)

### Total Cost
Material Cost + Waste Cost

### Profit Margin
((Selling Price - Total Cost) / Selling Price) × 100

## Multi-Level BOMs

### What is a Multi-Level BOM?
When a component in your BOM also has its own BOM, you have a multi-level BOM.

**Example:**
- Product: Bicycle
  - Component: Wheel (has its own BOM)
    - Sub-component: Rim
    - Sub-component: Spokes
    - Sub-component: Tire
  - Component: Frame
  - Component: Handlebars

### Viewing Multi-Level BOMs
1. Select product with multi-level BOM
2. Go to **"Multi-Level BOM"** tab
3. See hierarchical tree structure
4. Indentation shows levels
5. Quantities are calculated at each level

### Flattened View
The **"Flattened BOM"** tab shows all raw materials aggregated:
- Rim: 2 units (for 2 wheels)
- Spokes: 72 units (36 per wheel × 2)
- Tire: 2 units
- Frame: 1 unit
- Handlebars: 1 unit

## BOM Versioning

### Why Versions?
- Track changes over time
- Maintain historical records
- Compare costs across versions
- Audit trail for changes

### How Versioning Works
1. Each BOM has an **Effective Date**
2. When you edit, a new version is created
3. Old version gets an **Expiry Date** (set to new version's effective date)
4. Only one version is active at a time

### Viewing Versions
1. Go to **"Versions"** tab
2. See all versions listed
3. Active version is marked with green chip
4. Expand any version to see its components

## Best Practices

### 1. Accurate Quantities
- Use precise quantities (supports 3 decimal places)
- Account for cutting, trimming, or processing losses
- Review and update regularly

### 2. Waste Percentages
- Set realistic waste percentages based on historical data
- Common ranges:
  - Cutting operations: 5-10%
  - Chemical processes: 2-5%
  - Assembly: 1-2%
- Update based on actual production data

### 3. Optional Components
- Mark components as optional if they're not always used
- Examples: gift wrapping, custom labels, special packaging
- Helps with accurate cost estimation

### 4. Regular Reviews
- Review BOMs quarterly
- Update costs when supplier prices change
- Adjust waste percentages based on actual data
- Archive obsolete versions

### 5. Multi-Level BOMs
- Use for complex products
- Keep sub-assemblies as separate products
- Makes BOMs reusable across products
- Easier to maintain and update

## Common Use Cases

### 1. Product Costing
- Calculate true product cost including waste
- Compare with selling price
- Determine profit margins
- Make pricing decisions

### 2. Material Planning
- Use flattened BOM for purchasing
- Calculate material requirements for production orders
- Plan inventory levels
- Identify long-lead-time items

### 3. Production Planning
- Validate material availability before production
- Generate material requisitions
- Track material consumption
- Identify bottlenecks

### 4. Cost Analysis
- Compare BOM versions to see cost trends
- Identify cost-saving opportunities
- Analyze impact of supplier price changes
- Optimize waste reduction

## Troubleshooting

### "Circular dependency detected"
**Problem**: A product is listed as its own component (directly or indirectly)

**Solution**: 
- Review the BOM structure
- Remove the circular reference
- Ensure no component chain loops back to the parent

### "Component not found"
**Problem**: Selected component doesn't exist or is inactive

**Solution**:
- Verify component product exists
- Check if component is marked as active
- Refresh the product list

### "Failed to save BOM"
**Problem**: Database constraint violation or validation error

**Solution**:
- Ensure all required fields are filled
- Check that quantities are positive
- Verify waste percentages are 0-100
- Ensure effective date is valid

### Cost Calculation Issues
**Problem**: Costs don't match expectations

**Solution**:
- Verify unit costs for all components
- Check waste percentages
- Review multi-level BOM calculations
- Ensure all components have cost prices set

## Tips and Tricks

### 1. Quick Cost Updates
- Edit BOM to create new version
- Update only the unit costs
- Save to preserve quantities with new costs

### 2. Template BOMs
- Create BOM for a template product
- Copy to new products
- Modify quantities as needed
- Saves time for similar products

### 3. Material Availability Check
- Before creating production orders
- Use the validation feature (coming in Task 37)
- Identifies shortages early
- Helps with procurement planning

### 4. Export for Analysis
- Use flattened BOM view
- Copy data for spreadsheet analysis
- Share with procurement team
- Use for supplier negotiations

## Next Steps

After setting up BOMs:
1. **Create Production Orders** (Task 37)
2. **Track Material Consumption** (Task 38)
3. **Analyze Production Costs** (Task 39)
4. **Implement Quality Checks** (Task 40)

## Support

For issues or questions:
1. Check this guide first
2. Review the Task 36 Completion Summary
3. Contact your system administrator
4. Refer to the full ERP documentation

## Related Modules

- **Products**: Define products before creating BOMs
- **Inventory**: Check material availability
- **Production Orders**: Use BOMs for production
- **Purchasing**: Generate requisitions from BOMs
- **Costing**: Feed BOM costs into product costing

---

**Last Updated**: November 8, 2025
**Module Version**: 1.0
**Task Reference**: Task 36 - Bill of Materials (BOM)
