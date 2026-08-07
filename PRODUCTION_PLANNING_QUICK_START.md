# Production Planning Module - Quick Start Guide

## Overview

The Production Planning module provides comprehensive tools for capacity planning, material requirements planning (MRP), production scheduling, and what-if analysis. This module helps optimize production resources, ensure material availability, and visualize production schedules.

**Requirements Satisfied:** 9.2, 9.5, 9.6

## Features

### 1. Capacity Planning
- **Resource Management**: Define and manage production resources (machines, labor, production lines, workstations)
- **Capacity Calculation**: Automatically calculate total, allocated, and available capacity
- **Utilization Tracking**: Monitor resource utilization percentages
- **Overload Detection**: Identify overloaded resources and bottlenecks
- **Allocation Visibility**: View detailed capacity allocations by work order

### 2. Material Requirements Planning (MRP)
- **Automated MRP Generation**: Calculate material requirements from production orders
- **Multi-Level BOM Explosion**: Flatten multi-level BOMs to get complete material lists
- **Inventory Integration**: Check current inventory and on-order quantities
- **Net Requirements**: Calculate net material requirements considering available stock
- **Purchase Requisitions**: Generate suggested purchase requisitions for shortages
- **Lead Time Planning**: Calculate order dates based on lead times
- **Cost Estimation**: Estimate total material costs for planning horizon

### 3. Production Schedule Visualization
- **Gantt Chart View**: Visual timeline of production orders
- **Resource Assignment**: View which resources are assigned to each order
- **Priority Management**: Track order priorities (urgent, high, medium, low)
- **Status Tracking**: Monitor order status (planned, released, in progress, completed)
- **Progress Monitoring**: Track production progress percentages
- **Date Management**: View planned and actual start/end dates

### 4. What-If Analysis
- **Scenario Simulation**: Test changes before implementing them
- **Impact Analysis**: See effects on capacity, materials, and costs
- **Feasibility Checking**: Determine if scenarios are feasible
- **Multiple Scenarios**: Compare different planning scenarios
- **Warning System**: Get alerts about potential issues

## Installation

### 1. Run Database Migration

```bash
# Apply the production planning migration
psql -h your-db-host -U your-db-user -d your-db-name -f sql/production_planning_migration.sql
```

Or using Supabase CLI:

```bash
supabase db push sql/production_planning_migration.sql
```

### 2. Verify Tables Created

The migration creates the following tables:
- `capacity_resources` - Production capacity resources
- `production_schedules` - Production schedules for work orders
- `material_requirements` - Material requirements for production
- `material_reservations` - Material reservations for production

### 3. Set Up Capacity Resources

Before using the planning module, you need to define your capacity resources:

```sql
-- Example: Add a production line
INSERT INTO capacity_resources (
  company_id,
  resource_type,
  resource_name,
  resource_code,
  capacity_per_hour,
  capacity_per_day,
  available_hours_per_day,
  efficiency_percentage,
  status
) VALUES (
  'your-company-id',
  'production_line',
  'Production Line 1',
  'PL-001',
  10,  -- Can produce 10 units per hour
  80,  -- Can produce 80 units per day
  8,   -- 8 working hours per day
  95,  -- 95% efficiency
  'active'
);

-- Example: Add a machine
INSERT INTO capacity_resources (
  company_id,
  resource_type,
  resource_name,
  resource_code,
  capacity_per_hour,
  capacity_per_day,
  available_hours_per_day,
  efficiency_percentage,
  cost_per_hour,
  status
) VALUES (
  'your-company-id',
  'machine',
  'CNC Machine 1',
  'CNC-001',
  5,    -- Can produce 5 units per hour
  40,   -- Can produce 40 units per day
  8,    -- 8 working hours per day
  90,   -- 90% efficiency
  500,  -- ₹500 per hour operating cost
  'active'
);
```

## Usage

### Accessing the Module

Navigate to: **Manufacturing > Production Planning**

Or directly: `/manufacturing/planning`

### Planning Horizon

Select your planning horizon from the dropdown:
- 7 Days - Short-term planning
- 14 Days - Two-week planning
- 30 Days - Monthly planning (default)
- 60 Days - Two-month planning
- 90 Days - Quarterly planning

### Tab 1: Capacity Planning

**Purpose**: Monitor and optimize resource utilization

**Key Metrics**:
- Total Capacity: Available capacity in hours
- Allocated Capacity: Hours already allocated to orders
- Available Capacity: Remaining capacity
- Utilization Percentage: How much capacity is being used

**Actions**:
1. Review each resource's utilization
2. Identify overloaded resources (>100% utilization)
3. View detailed allocations by work order
4. Consider adding capacity or rescheduling if overloaded

**Interpretation**:
- **Green (0-85%)**: Healthy utilization
- **Yellow (85-100%)**: Near capacity
- **Red (>100%)**: Overloaded - action required

### Tab 2: Material Requirements Planning (MRP)

**Purpose**: Ensure material availability for production

**MRP Summary Shows**:
- Total Requirements: All materials needed
- Available: Current inventory
- Net Requirement: Shortfall that needs to be ordered
- Estimated Cost: Total cost of required materials

**Material Requirements Table**:
- **Required**: Quantity needed for production orders
- **Available**: Current inventory on hand
- **On Order**: Quantity in open purchase orders
- **Net Requirement**: Additional quantity needed (highlighted in red if > 0)
- **Planned Order**: Suggested order quantity
- **Order Date**: When to place the order (considering lead time)
- **Required Date**: When materials are needed

**Actions**:
1. Review materials with net requirements (red rows)
2. Check suggested purchase requisitions
3. Click "Create PO" to generate purchase orders
4. Monitor lead times to ensure timely delivery

### Tab 3: Production Schedule

**Purpose**: Visualize and manage production timeline

**Schedule View Shows**:
- Work order details
- Priority levels
- Current status
- Assigned resources
- Start and end dates
- Progress percentage

**Status Indicators**:
- **Planned**: Not yet started
- **In Progress**: Currently being produced
- **Completed**: Finished
- **Cancelled**: Cancelled order

**Priority Levels**:
- **Urgent**: Highest priority (red)
- **High**: High priority (orange)
- **Medium**: Normal priority (blue)
- **Low**: Low priority (gray)

### What-If Analysis

**Purpose**: Test scenarios before making changes

**Coming Soon**:
- Add/remove production orders
- Change quantities and dates
- Add/remove resources
- View capacity impact
- View material impact
- Compare scenarios

## Integration with Other Modules

### Production Orders
- Planning module reads from production orders
- Uses planned start/end dates for scheduling
- Considers order priorities and status

### Bill of Materials (BOM)
- MRP uses BOM to calculate material requirements
- Supports multi-level BOM explosion
- Includes waste percentages in calculations

### Inventory
- Checks current inventory levels
- Considers reserved quantities
- Integrates with warehouse management

### Purchase Orders
- Tracks on-order quantities
- Generates purchase requisitions
- Links to supplier management

## Best Practices

### 1. Capacity Planning
- Define all production resources accurately
- Update capacity when resources change
- Monitor utilization regularly
- Plan for maintenance downtime
- Consider efficiency factors

### 2. Material Requirements Planning
- Run MRP regularly (daily or weekly)
- Review net requirements promptly
- Create purchase orders for shortages
- Consider lead times in planning
- Maintain accurate BOMs

### 3. Production Scheduling
- Prioritize orders appropriately
- Assign resources efficiently
- Balance workload across resources
- Update progress regularly
- Reschedule when needed

### 4. Planning Horizon
- Use appropriate horizon for your business
- Shorter horizons for fast-moving products
- Longer horizons for long lead times
- Review and adjust regularly

## Troubleshooting

### Issue: No capacity resources shown
**Solution**: Add capacity resources in the database or settings

### Issue: MRP shows no requirements
**Solution**: 
- Ensure production orders exist in planning horizon
- Verify BOMs are defined for products
- Check order status (should be 'planned' or 'released')

### Issue: Capacity always shows 0%
**Solution**:
- Verify capacity_per_day is set correctly
- Check that production orders have planned dates
- Ensure orders are assigned to resources

### Issue: Material requirements incorrect
**Solution**:
- Verify BOM quantities are correct
- Check BOM effective dates
- Ensure inventory data is up to date

## API Usage

### Get Capacity Plan

```typescript
import { productionPlanningService } from '@/lib/services/production-planning';

const { data, error } = await productionPlanningService.calculateCapacityPlan(
  companyId,
  '2024-01-01',
  '2024-01-31'
);
```

### Generate MRP

```typescript
const { data, error } = await productionPlanningService.generateMRP(
  companyId,
  30 // planning horizon in days
);
```

### Get Production Schedule

```typescript
const { data, error } = await productionPlanningService.getProductionSchedule(
  companyId,
  '2024-01-01',
  '2024-01-31'
);
```

### Run What-If Scenario

```typescript
const scenario = {
  scenario_name: 'Add New Order',
  description: 'Test impact of adding 1000 units',
  changes: [
    {
      type: 'add_order',
      new_value: { product_id: 'xxx', quantity: 1000 }
    }
  ]
};

const { data, error } = await productionPlanningService.runWhatIfScenario(
  companyId,
  scenario
);
```

## Database Schema

### capacity_resources
- Stores production resources (machines, labor, lines)
- Tracks capacity per hour/day
- Monitors status and efficiency

### production_schedules
- Links work orders to resources
- Stores scheduled dates and times
- Tracks actual vs planned

### material_requirements
- Stores calculated material needs
- Tracks availability and shortages
- Links to work orders

### material_reservations
- Reserves materials for production
- Tracks consumption
- Manages batch/serial numbers

## Performance Considerations

### Large Data Sets
- MRP calculation can be intensive for many orders
- Consider running MRP during off-peak hours
- Use appropriate planning horizons
- Index database tables properly

### Optimization Tips
- Keep BOMs up to date
- Archive old production orders
- Regular database maintenance
- Use caching for frequently accessed data

## Future Enhancements

### Planned Features
- Advanced Gantt chart visualization
- Drag-and-drop scheduling
- Automated scheduling optimization
- Constraint-based planning
- Integration with shop floor systems
- Real-time capacity updates
- Mobile app for planning
- AI-powered demand forecasting

## Support

For issues or questions:
1. Check this documentation
2. Review the troubleshooting section
3. Check database logs for errors
4. Contact system administrator

## Related Documentation

- [Production Order Management](./TASK_37_COMPLETION_SUMMARY.md)
- [Bill of Materials](./BOM_QUICK_START.md)
- [Work Order Management](./TASK_38_COMPLETION_SUMMARY.md)
- [Quality Control](./QUALITY_CONTROL_QUICK_START.md)
- [Inventory Management](./INVENTORY_TRANSACTION_QUICK_START.md)

---

**Module Version**: 1.0.0  
**Last Updated**: 2024  
**Requirements**: 9.2, 9.5, 9.6
