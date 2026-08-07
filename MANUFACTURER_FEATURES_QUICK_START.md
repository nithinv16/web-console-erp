# Manufacturer Features - Quick Start Guide

## Overview

This guide provides a quick start for using the manufacturer-specific features in the ERP system. These features are designed for local manufacturers who need to manage production, track costs, handle quality control, and manage by-products.

## Features Implemented

### 1. Enhanced BOM Support (Requirement 10.1)
- **Multi-level BOM**: Support for raw materials, semi-finished goods, and finished goods
- **BOM Versioning**: Track changes to BOM over time with effective dates
- **BOM Substitutes**: Define alternative materials for components
- **Cost Calculation**: Automatic cost calculation with waste percentage
- **Multi-level Explosion**: Recursive BOM expansion to show all material requirements

**Key Service**: `BOMService` (lib/services/bom.ts)

### 2. Production Planning (Requirement 10.2)
- **Production Plans**: Create and manage production plans
- **Material Availability**: Check raw material availability before production
- **Shortage Management**: Automatically identify material shortages
- **Purchase Requisitions**: Generate purchase requisitions for shortages

**Key Service**: `ProductionPlanningService` (lib/services/production-planning.ts)

### 3. Production Stage Tracking (Requirement 10.3)
- **Stage Definition**: Define production stages (material issue, WIP, quality check, finished goods receipt)
- **Stage Tracking**: Track progress through production stages
- **Status Management**: Monitor stage status (pending, in progress, completed, failed, skipped)

**Key Methods**: 
- `getProductionStages()`
- `createProductionStage()`
- `getStageTracking()`
- `updateStageTracking()`

### 4. Production Cost Calculation (Requirement 10.4)
- **Cost Components**: Track raw material, labor, overhead, and packing costs
- **Labor Tracking**: Record hours worked and calculate labor costs
- **Overhead Allocation**: Allocate overhead costs based on various methods
- **Cost Breakdown**: Generate detailed cost breakdown per work order

**Key Methods**:
- `addCostComponent()`
- `addLaborCost()`
- `calculateProductionCost()`

### 5. Batch Manufacturing (Requirement 10.5)
- **Batch Creation**: Create production batches with batch numbers
- **Manufacturing Dates**: Track manufacturing and expiry dates
- **Batch Status**: Manage batch status (in production, completed, quarantined, released, scrapped)
- **Traceability**: Track which input batches were used to create output batches

**Key Methods**:
- `createProductionBatch()`
- `updateBatchStatus()`
- `addBatchTraceability()`

### 6. Job Work Tracking (Requirement 10.6)
- **Job Work Orders**: Create orders for outsourced production
- **Materials Sent**: Track materials sent to job workers
- **Finished Goods**: Record finished goods received from job workers
- **Quality Status**: Track quality status of received goods

**Key Methods**:
- `createJobWorkOrder()`
- `addJobWorkMaterialsSent()`
- `recordJobWorkFinishedGoods()`

### 7. Quality Control (Requirement 10.7)
- **Quality Templates**: Define quality check templates with parameters
- **Inspections**: Record quality inspection results
- **Defect Management**: Quarantine defective items
- **Rework Orders**: Generate rework orders for defective items
- **Scrap Orders**: Generate scrap orders for items beyond repair

**Key Methods**:
- `createQualityCheckTemplate()`
- `createQualityInspection()`
- `quarantineDefectiveItems()`
- `generateReworkOrder()`
- `generateScrapOrder()`

### 8. Production Dashboard (Requirement 10.8)
- **Production Efficiency**: Track production completion percentage
- **Material Consumption Variance**: Monitor material usage vs. planned
- **Cost Variance**: Track actual cost vs. estimated cost
- **Schedule Variance**: Monitor schedule adherence

**Database Views**:
- `production_efficiency_view`
- `material_consumption_variance_view`

### 9. By-Product and Co-Product Accounting (Requirement 10.9)
- **Output Types**: Support for main product, by-product, co-product, and waste
- **Cost Allocation**: Allocate production costs using various methods:
  - Sales value method
  - Physical quantity method
  - Net realizable value method
  - Standard cost method

**Key Methods**:
- `recordProductionOutput()`
- `allocateProductionCosts()`

### 10. Production Reports (Requirement 10.10)
- **Batch-wise Cost Analysis**: Detailed cost breakdown per batch
- **Material Consumption Reports**: Track material usage and variances
- **Production Efficiency Reports**: Monitor production performance

**Key Methods**:
- `getBatchCostAnalysis()`
- `getMaterialConsumptionReport()`
- `getProductionEfficiencyReport()`

## Database Migration

Run the manufacturer features migration to create all necessary tables:

```bash
# Apply the migration
psql -d your_database -f sql/manufacturer_features_migration.sql
```

### Tables Created

**BOM Tables**:
- `bill_of_materials` - Main BOM table
- `bom_substitutes` - Alternative materials
- `product_types` - Product categorization

**Production Planning**:
- `production_plans` - Production planning
- `material_shortages` - Material shortage tracking

**Production Stages**:
- `production_stages` - Stage definitions
- `production_stage_tracking` - Stage progress tracking

**Production Costs**:
- `production_cost_components` - Cost breakdown
- `labor_costs` - Labor tracking
- `overhead_allocations` - Overhead allocation

**Batch Manufacturing**:
- `production_batches` - Batch information
- `batch_traceability` - Batch traceability

**Job Work**:
- `job_work_orders` - Job work orders
- `job_work_materials_sent` - Materials sent
- `job_work_finished_goods` - Goods received

**Quality Control**:
- `quality_check_templates` - Quality templates
- `quality_check_parameters` - Quality parameters
- `quality_inspection_records` - Inspection records
- `quality_inspection_results` - Inspection results
- `defective_items` - Defect tracking

**Production Outputs**:
- `production_outputs` - By-products and co-products

## Usage Examples

### Example 1: Create a Production Plan

```typescript
import { ProductionPlanningService } from '@/lib/services/production-planning'

const planningService = new ProductionPlanningService(supabase)

const plan = await planningService.createProductionPlan(
  company_id,
  {
    product_id: 'product-uuid',
    planned_quantity: 1000,
    start_date: '2024-01-01',
    end_date: '2024-01-31',
    notes: 'Q1 production plan'
  },
  warehouse_id
)

// Check material availability
const availability = await planningService.checkMaterialAvailability(
  company_id,
  product_id,
  1000,
  warehouse_id
)

// Generate purchase requisitions for shortages
const result = await planningService.generatePurchaseRequisitions(
  plan.id,
  company_id
)
```

### Example 2: Track Production Stages

```typescript
import { ManufacturerService } from '@/lib/services/manufacturer'

const manufacturerService = new ManufacturerService(supabase)

// Get stages for a work order
const stages = await manufacturerService.getStageTracking(work_order_id)

// Update stage status
await manufacturerService.updateStageTracking(stage_id, {
  status: 'in_progress',
  started_at: new Date().toISOString(),
  performed_by: user_id
})

// Complete stage
await manufacturerService.updateStageTracking(stage_id, {
  status: 'completed',
  completed_at: new Date().toISOString()
})
```

### Example 3: Record Production Costs

```typescript
// Add raw material cost
await manufacturerService.addCostComponent(work_order_id, {
  cost_type: 'raw_material',
  description: 'Steel sheets',
  quantity: 100,
  unit_cost: 50,
  total_cost: 5000
})

// Add labor cost
await manufacturerService.addLaborCost(work_order_id, {
  employee_id: 'employee-uuid',
  hours_worked: 8,
  hourly_rate: 15,
  work_date: '2024-01-15'
})

// Calculate total cost
const costBreakdown = await manufacturerService.calculateProductionCost(work_order_id)
```

### Example 4: Create Production Batch

```typescript
const batch = await manufacturerService.createProductionBatch(company_id, {
  work_order_id: 'wo-uuid',
  batch_number: 'BATCH-2024-001',
  product_id: 'product-uuid',
  quantity_produced: 500,
  manufacturing_date: '2024-01-15',
  expiry_date: '2025-01-15'
})

// Add traceability
await manufacturerService.addBatchTraceability(batch.id, {
  input_product_id: 'raw-material-uuid',
  input_batch_number: 'RM-BATCH-001',
  quantity_used: 100
})
```

### Example 5: Quality Inspection

```typescript
// Create quality check template
const template = await manufacturerService.createQualityCheckTemplate(company_id, {
  name: 'Final Product Inspection',
  product_id: 'product-uuid',
  check_type: 'final',
  parameters: [
    {
      parameter_name: 'Weight',
      parameter_type: 'numeric',
      min_value: 95,
      max_value: 105,
      target_value: 100,
      unit_of_measure: 'grams',
      is_mandatory: true,
      sequence_number: 1
    }
  ]
})

// Perform inspection
const inspection = await manufacturerService.createQualityInspection(company_id, {
  template_id: template.id,
  batch_id: 'batch-uuid',
  product_id: 'product-uuid',
  inspection_date: '2024-01-15',
  overall_result: 'pass',
  quantity_inspected: 100,
  quantity_accepted: 98,
  quantity_rejected: 2,
  results: [
    {
      parameter_id: 'param-uuid',
      measured_value: 102,
      result: 'pass'
    }
  ]
})

// Quarantine defective items
await manufacturerService.quarantineDefectiveItems(company_id, {
  inspection_id: inspection.id,
  product_id: 'product-uuid',
  quantity: 2,
  defect_type: 'Underweight',
  disposition: 'rework'
})
```

### Example 6: By-Product Accounting

```typescript
// Record production outputs
await manufacturerService.recordProductionOutput(work_order_id, [
  {
    product_id: 'main-product-uuid',
    output_type: 'main_product',
    quantity_produced: 1000,
    batch_number: 'BATCH-001'
  },
  {
    product_id: 'by-product-uuid',
    output_type: 'by_product',
    quantity_produced: 50,
    batch_number: 'BATCH-001-BP'
  }
])

// Allocate costs
await manufacturerService.allocateProductionCosts(
  work_order_id,
  'sales_value'
)
```

### Example 7: Generate Reports

```typescript
// Batch cost analysis
const batchAnalysis = await manufacturerService.getBatchCostAnalysis(company_id, {
  start_date: '2024-01-01',
  end_date: '2024-01-31'
})

// Material consumption report
const consumptionReport = await manufacturerService.getMaterialConsumptionReport(company_id, {
  work_order_id: 'wo-uuid'
})

// Production efficiency report
const efficiencyReport = await manufacturerService.getProductionEfficiencyReport(company_id, {
  status: 'completed',
  start_date: '2024-01-01',
  end_date: '2024-01-31'
})
```

## Next Steps

1. **Run the migration**: Apply the database migration to create all tables
2. **Set up product types**: Categorize your products as raw materials, semi-finished, or finished goods
3. **Create BOMs**: Define bill of materials for your products
4. **Define production stages**: Set up your production workflow stages
5. **Create quality templates**: Define quality check parameters for your products
6. **Start production planning**: Create production plans and track execution

## Support

For issues or questions, refer to:
- Design document: `.kiro/specs/production-readiness/design.md`
- Requirements document: `.kiro/specs/production-readiness/requirements.md`
- Service implementations: `lib/services/manufacturer.ts`, `lib/services/production-planning.ts`, `lib/services/bom.ts`

