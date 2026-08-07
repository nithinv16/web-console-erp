# Production Planning Service

## Overview

The Production Planning Service provides comprehensive tools for manufacturing planning, including capacity planning, material requirements planning (MRP), production scheduling, and what-if analysis.

**Requirements:** 9.2, 9.5, 9.6

## Service: ProductionPlanningService

### Import

```typescript
import { productionPlanningService } from '@/lib/services/production-planning';
```

## Features

### 1. Capacity Planning

Monitor and optimize production resource utilization.

#### Get Capacity Resources

```typescript
const { data, error } = await productionPlanningService.getCapacityResources(companyId);

// Returns: CapacityResource[]
// - id, company_id, resource_type, resource_name
// - capacity_per_hour, capacity_per_day
// - available_hours_per_day, efficiency_percentage
// - status, cost_per_hour
```

#### Calculate Capacity Plan

```typescript
const { data, error } = await productionPlanningService.calculateCapacityPlan(
  companyId,
  '2024-01-01',  // start date
  '2024-01-31'   // end date
);

// Returns: CapacityPlan[]
// For each resource:
// - total_capacity: Total available hours
// - allocated_capacity: Hours allocated to orders
// - available_capacity: Remaining hours
// - utilization_percentage: Percentage used
// - overloaded: Boolean if over 100%
// - allocations: Array of work order allocations
```

**Use Cases:**
- Identify bottlenecks
- Detect overloaded resources
- Plan capacity additions
- Balance workload

### 2. Material Requirements Planning (MRP)

Ensure material availability for production.

#### Generate MRP

```typescript
const { data, error } = await productionPlanningService.generateMRP(
  companyId,
  30  // planning horizon in days
);

// Returns: MRPPlan
// - planning_horizon_days, start_date, end_date
// - total_requirements, total_available, total_net_requirement
// - total_planned_orders, total_cost
// - requirements: Array of material requirements
// - production_orders: Array of planned production
// - purchase_requisitions: Array of suggested purchases
```

**MRP Process:**
1. Gets all production orders in planning horizon
2. Explodes BOMs to get material requirements
3. Checks current inventory levels
4. Considers on-order quantities from POs
5. Calculates net requirements (shortfalls)
6. Generates purchase requisitions
7. Considers lead times for order dates

**Use Cases:**
- Prevent material shortages
- Optimize purchasing
- Plan procurement timing
- Estimate material costs

### 3. Production Scheduling

Visualize and manage production timeline.

#### Get Production Schedule

```typescript
const { data, error } = await productionPlanningService.getProductionSchedule(
  companyId,
  '2024-01-01',  // start date
  '2024-01-31'   // end date
);

// Returns: GanttChartData
// - tasks: Array of production tasks
//   - id, name, start, end, progress
//   - dependencies, resource, status, priority
// - resources: Array of unique resources
// - timeline: { start, end }
```

**Use Cases:**
- Visualize production timeline
- Track order progress
- Manage resource assignments
- Identify scheduling conflicts

### 4. What-If Analysis

Test scenarios before implementation.

#### Run What-If Scenario

```typescript
const scenario = {
  scenario_name: 'Add New Order',
  description: 'Test impact of adding 1000 units',
  changes: [
    {
      type: 'add_order',
      work_order_id: 'optional-id',
      new_value: { product_id: 'xxx', quantity: 1000 }
    },
    {
      type: 'change_quantity',
      work_order_id: 'order-id',
      new_value: 1500
    },
    {
      type: 'change_date',
      work_order_id: 'order-id',
      new_value: '2024-02-01'
    },
    {
      type: 'add_resource',
      resource_id: 'new-resource-id'
    }
  ]
};

const { data, error } = await productionPlanningService.runWhatIfScenario(
  companyId,
  scenario
);

// Returns: WhatIfScenario with results
// - capacity_impact: Updated capacity plans
// - mrp_impact: Updated material requirements
// - schedule_impact: Updated schedule
// - cost_impact: Estimated cost change
// - lead_time_impact: Estimated lead time change
// - feasibility: 'feasible' | 'overloaded' | 'material_shortage'
// - warnings: Array of warning messages
```

**Change Types:**
- `add_order`: Add new production order
- `remove_order`: Remove existing order
- `change_quantity`: Modify order quantity
- `change_date`: Reschedule order
- `add_resource`: Add capacity resource
- `remove_resource`: Remove resource

**Use Cases:**
- Test new orders before committing
- Evaluate resource additions
- Compare scheduling alternatives
- Assess risk of changes

## Data Types

### CapacityResource

```typescript
interface CapacityResource {
  id: string;
  company_id: string;
  resource_type: 'machine' | 'labor' | 'production_line' | 'workstation';
  resource_name: string;
  capacity_per_hour: number;
  capacity_per_day: number;
  available_hours_per_day: number;
  efficiency_percentage: number;
  status: 'active' | 'maintenance' | 'inactive';
  cost_per_hour?: number;
}
```

### CapacityPlan

```typescript
interface CapacityPlan {
  resource_id: string;
  resource_name: string;
  resource_type: string;
  total_capacity: number;
  allocated_capacity: number;
  available_capacity: number;
  utilization_percentage: number;
  overloaded: boolean;
  allocations: Array<{
    work_order_id: string;
    work_order_number: string;
    product_name: string;
    allocated_hours: number;
    scheduled_date: string;
  }>;
}
```

### MRPRequirement

```typescript
interface MRPRequirement {
  product_id: string;
  product_name: string;
  sku: string;
  required_quantity: number;
  available_quantity: number;
  on_order_quantity: number;
  net_requirement: number;
  planned_order_quantity: number;
  order_date: string;
  required_date: string;
  lead_time_days: number;
  unit_cost: number;
  total_cost: number;
  source: 'production' | 'purchase';
}
```

### MRPPlan

```typescript
interface MRPPlan {
  planning_horizon_days: number;
  start_date: string;
  end_date: string;
  total_requirements: number;
  total_available: number;
  total_net_requirement: number;
  total_planned_orders: number;
  total_cost: number;
  requirements: MRPRequirement[];
  production_orders: Array<{
    product_id: string;
    product_name: string;
    quantity: number;
    start_date: string;
    due_date: string;
  }>;
  purchase_requisitions: Array<{
    product_id: string;
    product_name: string;
    quantity: number;
    required_date: string;
  }>;
}
```

## Integration Examples

### Example 1: Daily Capacity Check

```typescript
async function checkDailyCapacity(companyId: string) {
  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const { data: capacityPlan } = await productionPlanningService.calculateCapacityPlan(
    companyId,
    today,
    tomorrow
  );

  if (capacityPlan) {
    const overloaded = capacityPlan.filter(plan => plan.overloaded);
    if (overloaded.length > 0) {
      console.warn('Overloaded resources:', overloaded.map(p => p.resource_name));
      // Send alerts, reschedule, etc.
    }
  }
}
```

### Example 2: Weekly MRP Run

```typescript
async function runWeeklyMRP(companyId: string) {
  const { data: mrpPlan } = await productionPlanningService.generateMRP(
    companyId,
    7  // 7-day horizon
  );

  if (mrpPlan && mrpPlan.purchase_requisitions.length > 0) {
    console.log('Purchase requisitions needed:', mrpPlan.purchase_requisitions);
    
    // Auto-create purchase orders
    for (const req of mrpPlan.purchase_requisitions) {
      // await createPurchaseOrder(req);
    }
  }
}
```

### Example 3: Schedule Optimization

```typescript
async function optimizeSchedule(companyId: string) {
  const startDate = new Date().toISOString().split('T')[0];
  const endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0];

  const { data: schedule } = await productionPlanningService.getProductionSchedule(
    companyId,
    startDate,
    endDate
  );

  if (schedule) {
    // Analyze schedule for conflicts
    const conflicts = schedule.tasks.filter(task => {
      // Check for overlapping tasks on same resource
      return schedule.tasks.some(other => 
        other.id !== task.id &&
        other.resource === task.resource &&
        task.start < other.end &&
        task.end > other.start
      );
    });

    if (conflicts.length > 0) {
      console.warn('Scheduling conflicts detected:', conflicts);
    }
  }
}
```

### Example 4: What-If Analysis for New Order

```typescript
async function testNewOrder(
  companyId: string,
  productId: string,
  quantity: number,
  dueDate: string
) {
  const scenario = {
    scenario_name: 'New Order Impact',
    description: `Test adding ${quantity} units of product`,
    changes: [
      {
        type: 'add_order' as const,
        new_value: {
          product_id: productId,
          quantity: quantity,
          due_date: dueDate
        }
      }
    ]
  };

  const { data: result } = await productionPlanningService.runWhatIfScenario(
    companyId,
    scenario
  );

  if (result) {
    console.log('Feasibility:', result.results.feasibility);
    console.log('Cost Impact:', result.results.cost_impact);
    console.log('Warnings:', result.results.warnings);

    if (result.results.feasibility === 'feasible') {
      // Proceed with order
      return true;
    } else {
      // Show warnings to user
      return false;
    }
  }
}
```

## Best Practices

### 1. Planning Horizon Selection

```typescript
// Short-term tactical planning
const shortTerm = 7;  // 1 week

// Medium-term operational planning
const mediumTerm = 30;  // 1 month

// Long-term strategic planning
const longTerm = 90;  // 3 months

// Choose based on:
// - Product lead times
// - Material lead times
// - Production cycle times
// - Business planning cycles
```

### 2. Regular MRP Runs

```typescript
// Run MRP daily for critical materials
// Run MRP weekly for standard materials
// Run MRP monthly for long lead time items

// Schedule with cron or similar
async function scheduledMRPRun() {
  const companies = await getActiveCompanies();
  
  for (const company of companies) {
    try {
      await runWeeklyMRP(company.id);
    } catch (error) {
      console.error(`MRP failed for ${company.name}:`, error);
    }
  }
}
```

### 3. Capacity Monitoring

```typescript
// Monitor capacity utilization
// Alert when approaching limits
// Plan capacity additions proactively

async function monitorCapacity(companyId: string) {
  const { data: capacityPlan } = await productionPlanningService.calculateCapacityPlan(
    companyId,
    startDate,
    endDate
  );

  if (capacityPlan) {
    for (const plan of capacityPlan) {
      if (plan.utilization_percentage > 85) {
        // Send warning
        console.warn(`${plan.resource_name} at ${plan.utilization_percentage}%`);
      }
      if (plan.overloaded) {
        // Send alert
        console.error(`${plan.resource_name} is overloaded!`);
      }
    }
  }
}
```

### 4. Error Handling

```typescript
async function safelyRunMRP(companyId: string) {
  try {
    const { data, error } = await productionPlanningService.generateMRP(
      companyId,
      30
    );

    if (error) {
      console.error('MRP generation failed:', error);
      // Log error, notify admin, etc.
      return null;
    }

    return data;
  } catch (error) {
    console.error('Unexpected error in MRP:', error);
    // Handle exception
    return null;
  }
}
```

## Performance Considerations

### Large Data Sets

```typescript
// For companies with many orders:
// 1. Use appropriate planning horizons
// 2. Consider pagination for UI display
// 3. Run MRP during off-peak hours
// 4. Cache results when appropriate

// Example: Paginated schedule view
async function getPaginatedSchedule(
  companyId: string,
  page: number,
  pageSize: number
) {
  const { data: schedule } = await productionPlanningService.getProductionSchedule(
    companyId,
    startDate,
    endDate
  );

  if (schedule) {
    const start = page * pageSize;
    const end = start + pageSize;
    return {
      tasks: schedule.tasks.slice(start, end),
      total: schedule.tasks.length,
      page,
      pageSize
    };
  }
}
```

## Troubleshooting

### Issue: MRP shows no requirements

**Possible Causes:**
- No production orders in planning horizon
- Production orders have wrong status
- BOMs not defined for products
- BOM effective dates don't match

**Solution:**
```typescript
// Check production orders
const orders = await getProductionOrders(companyId, {
  status: ['planned', 'released'],
  date_from: startDate,
  date_to: endDate
});

// Check BOMs
const bom = await bomService.getBOMByProduct(companyId, productId);
```

### Issue: Capacity always shows 0%

**Possible Causes:**
- No capacity resources defined
- Resources have 0 capacity_per_day
- Orders not assigned to resources
- Orders outside date range

**Solution:**
```typescript
// Verify resources exist
const { data: resources } = await productionPlanningService.getCapacityResources(companyId);

// Check resource configuration
if (resources) {
  resources.forEach(r => {
    if (r.capacity_per_day === 0) {
      console.warn(`Resource ${r.resource_name} has 0 capacity`);
    }
  });
}
```

## Related Services

- **ProductionService**: Production order management
- **BOMService**: Bill of materials management
- **InventoryService**: Inventory tracking
- **PurchaseOrderService**: Purchase order management
- **WarehouseService**: Warehouse management

## Database Tables

- `capacity_resources`: Production resources
- `production_schedules`: Production schedules
- `material_requirements`: Material requirements
- `material_reservations`: Material reservations

## See Also

- [Production Planning Quick Start](../../PRODUCTION_PLANNING_QUICK_START.md)
- [Task 41 Completion Summary](../../TASK_41_COMPLETION_SUMMARY.md)
- [Production Order Service](./production.ts)
- [BOM Service](./bom.ts)

---

**Version**: 1.0.0  
**Last Updated**: 2024  
**Requirements**: 9.2, 9.5, 9.6
