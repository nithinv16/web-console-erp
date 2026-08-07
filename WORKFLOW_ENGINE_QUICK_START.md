# Workflow Engine - Quick Start Guide

## Overview

The Workflow Engine provides comprehensive workflow automation for business processes including approvals, notifications, and automated actions.

**Task:** 63 - Workflow Engine  
**Requirements:** 4.3, 15.2, 15.5, 20.1

## Features Implemented

✅ **Workflow Definition Builder**
- Create reusable workflow templates
- Define workflow steps and transitions
- Configure trigger conditions
- Version control

✅ **Workflow Instance Execution**
- Start workflows manually or automatically
- Track workflow progress
- Execute steps sequentially or in parallel
- Handle step completion

✅ **Approval Routing Logic**
- Multi-level approval support
- Dynamic assignee determination
- Automatic routing based on conditions
- Approval/rejection handling

✅ **Workflow Status Tracking**
- Real-time status updates
- Complete audit trail
- Step execution tracking
- Performance metrics

✅ **Workflow Notifications**
- Multi-channel notifications (email, SMS, in-app, push)
- Assignment notifications
- Reminder and escalation notifications
- Completion notifications

## Database Setup

Run the migration script:

```bash
# Using Supabase CLI
supabase db push sql/workflow_engine_migration.sql

# Or using psql
psql -h your-host -U your-user -d your-db -f sql/workflow_engine_migration.sql
```

## Quick Start

### 1. Create a Workflow Definition

```typescript
import { workflowEngineService } from '@/lib/services/workflow-engine';

const workflow = await workflowEngineService.createWorkflowDefinition({
  company_id: companyId,
  workflow_code: 'PO_APPROVAL',
  workflow_name: 'Purchase Order Approval',
  description: 'Approval workflow for purchase orders',
  entity_type: 'purchase_order',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: {
    amount_threshold: 10000
  },
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Approval',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'role',
      assignee_ids: ['manager'],
      timeout_hours: 24,
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 2,
      step_name: 'Finance Approval',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'role',
      assignee_ids: ['finance_manager'],
      timeout_hours: 48,
      is_required: true,
      parallel_execution: false
    }
  ]
});
```

### 2. Start a Workflow

```typescript
const instance = await workflowEngineService.startWorkflow({
  company_id: companyId,
  workflow_code: 'PO_APPROVAL',
  entity_type: 'purchase_order',
  entity_id: purchaseOrderId,
  entity_reference: 'PO-001',
  initiated_by: userId,
  context_data: {
    amount: 15000,
    supplier_id: supplierId
  }
});
```

### 3. Complete a Step

```typescript
const result = await workflowEngineService.completeStep({
  step_instance_id: stepInstanceId,
  completed_by: userId,
  action_taken: 'approved',
  comments: 'Approved - within budget'
});

if (result.workflowCompleted) {
  console.log('Workflow completed!');
}
```

### 4. Get User's Pending Tasks

```typescript
const tasks = await workflowEngineService.getUserPendingTasks(userId);

tasks.forEach(task => {
  console.log(`Task: ${task.step_name}`);
  console.log(`Entity: ${task.entity_reference}`);
});
```

## Common Use Cases

### Purchase Order Approval

```typescript
// Create PO approval workflow
const poWorkflow = await workflowEngineService.createWorkflowDefinition({
  company_id: companyId,
  workflow_code: 'PO_APPROVAL',
  workflow_name: 'Purchase Order Approval',
  entity_type: 'purchase_order',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: { amount_threshold: 10000 },
  steps: [
    {
      step_number: 1,
      step_name: 'Department Manager Approval',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'role',
      assignee_ids: ['department_manager'],
      timeout_hours: 24,
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 2,
      step_name: 'Finance Manager Approval',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'role',
      assignee_ids: ['finance_manager'],
      timeout_hours: 48,
      is_required: true,
      parallel_execution: false
    }
  ]
});
```

### Leave Request Approval

```typescript
// Create leave approval workflow
const leaveWorkflow = await workflowEngineService.createWorkflowDefinition({
  company_id: companyId,
  workflow_code: 'LEAVE_APPROVAL',
  workflow_name: 'Leave Request Approval',
  entity_type: 'leave_request',
  workflow_type: 'approval',
  trigger_type: 'manual',
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Approval',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'dynamic',
      assignee_ids: [],
      timeout_hours: 48,
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 2,
      step_name: 'HR Notification',
      step_type: 'notification',
      step_config: { notification_template: 'leave_approved' },
      assignee_type: 'role',
      assignee_ids: ['hr_manager'],
      is_required: true,
      parallel_execution: false
    }
  ]
});
```

### Expense Report Approval

```typescript
// Create expense approval workflow
const expenseWorkflow = await workflowEngineService.createWorkflowDefinition({
  company_id: companyId,
  workflow_code: 'EXPENSE_APPROVAL',
  workflow_name: 'Expense Report Approval',
  entity_type: 'expense_report',
  workflow_type: 'approval',
  trigger_type: 'manual',
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Review',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'role',
      assignee_ids: ['manager'],
      timeout_hours: 24,
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 2,
      step_name: 'Finance Approval',
      step_type: 'approval',
      step_config: { approval_required: true },
      assignee_type: 'role',
      assignee_ids: ['finance_manager'],
      timeout_hours: 48,
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 3,
      step_name: 'Process Payment',
      step_type: 'action',
      step_config: { action_type: 'process_payment' },
      is_required: true,
      parallel_execution: false
    }
  ]
});
```

## Integration Examples

### Purchase Order Service Integration

```typescript
// In lib/services/purchase-order.ts
import { workflowEngineService } from './workflow-engine';

async createPurchaseOrder(input: CreatePurchaseOrderInput) {
  // Create PO
  const po = await this.create(input);
  
  // Check if approval required
  if (po.total_amount >= 10000) {
    // Start approval workflow
    await workflowEngineService.startWorkflow({
      company_id: po.company_id,
      workflow_code: 'PO_APPROVAL',
      entity_type: 'purchase_order',
      entity_id: po.id,
      entity_reference: po.po_number,
      initiated_by: input.created_by,
      context_data: {
        amount: po.total_amount,
        supplier_id: po.supplier_id
      }
    });
    
    // Update PO status
    await this.update(po.id, { status: 'pending_approval' });
  }
  
  return po;
}
```

### Leave Request Service Integration

```typescript
// In lib/services/leave.ts
import { workflowEngineService } from './workflow-engine';

async createLeaveRequest(input: CreateLeaveRequestInput) {
  // Create leave request
  const leave = await this.create(input);
  
  // Start approval workflow
  await workflowEngineService.startWorkflow({
    company_id: leave.company_id,
    workflow_code: 'LEAVE_APPROVAL',
    entity_type: 'leave_request',
    entity_id: leave.id,
    entity_reference: leave.request_number,
    initiated_by: leave.employee_id,
    context_data: {
      employee_id: leave.employee_id,
      leave_type: leave.leave_type,
      days_count: leave.days_count
    }
  });
  
  return leave;
}
```

## API Endpoints (Future)

```typescript
// app/api/workflows/route.ts
import { workflowEngineService } from '@/lib/services/workflow-engine';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get('company_id');
  
  const workflows = await workflowEngineService.getWorkflowDefinitions(companyId);
  return Response.json(workflows);
}

export async function POST(request: Request) {
  const input = await request.json();
  const workflow = await workflowEngineService.createWorkflowDefinition(input);
  return Response.json(workflow);
}
```

## UI Components (Future)

### Workflow Builder Component

```typescript
// components/workflow/WorkflowBuilder.tsx
'use client';

import { useState } from 'react';
import { workflowEngineService } from '@/lib/services/workflow-engine';

export function WorkflowBuilder() {
  const [steps, setSteps] = useState([]);
  
  const handleSave = async () => {
    await workflowEngineService.createWorkflowDefinition({
      // ... workflow data
      steps: steps
    });
  };
  
  return (
    <div>
      {/* Workflow builder UI */}
    </div>
  );
}
```

### Pending Tasks Component

```typescript
// components/workflow/PendingTasks.tsx
'use client';

import { useEffect, useState } from 'react';
import { workflowEngineService } from '@/lib/services/workflow-engine';

export function PendingTasks({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState([]);
  
  useEffect(() => {
    loadTasks();
  }, [userId]);
  
  const loadTasks = async () => {
    const data = await workflowEngineService.getUserPendingTasks(userId);
    setTasks(data);
  };
  
  return (
    <div>
      {tasks.map(task => (
        <div key={task.workflow_step_instance_id}>
          <h3>{task.step_name}</h3>
          <p>{task.entity_reference}</p>
        </div>
      ))}
    </div>
  );
}
```

## Testing

```typescript
// Test workflow creation
const workflow = await workflowEngineService.createWorkflowDefinition({
  company_id: testCompanyId,
  workflow_code: 'TEST_WORKFLOW',
  workflow_name: 'Test Workflow',
  entity_type: 'test_entity',
  workflow_type: 'approval',
  trigger_type: 'manual',
  steps: [
    {
      step_number: 1,
      step_name: 'Test Step',
      step_type: 'approval',
      step_config: {},
      is_required: true,
      parallel_execution: false
    }
  ]
});

console.log('Workflow created:', workflow.id);

// Test workflow execution
const instance = await workflowEngineService.startWorkflow({
  company_id: testCompanyId,
  workflow_code: 'TEST_WORKFLOW',
  entity_type: 'test_entity',
  entity_id: 'test-entity-id',
  initiated_by: testUserId
});

console.log('Workflow started:', instance.id);
```

## Troubleshooting

### Workflow Not Starting
- Check if workflow definition exists and is active
- Verify trigger conditions are met
- Check user permissions

### Step Not Completing
- Verify step instance exists
- Check if user is assigned to the step
- Verify step status is 'pending'

### Notifications Not Sent
- Check notification configuration
- Verify recipient exists
- Check notification service status

## Best Practices

1. **Workflow Design**
   - Keep workflows simple and focused
   - Use clear, descriptive names
   - Set reasonable timeouts

2. **Testing**
   - Test all workflow paths
   - Verify timeout and escalation
   - Test with sample data

3. **Monitoring**
   - Track completion rates
   - Monitor average times
   - Identify bottlenecks

4. **Security**
   - Verify user permissions
   - Use RLS policies
   - Audit all actions

## Next Steps

1. Create workflow definitions for your business processes
2. Integrate with existing services (PO, leave, expense)
3. Build UI components for workflow management
4. Set up monitoring and alerts
5. Configure notification templates

## Related Documentation

- [Workflow Engine README](lib/services/WORKFLOW_ENGINE_README.md)
- [Workflow Service (Legacy)](lib/services/workflow.ts)
- [Database Migration](sql/workflow_engine_migration.sql)

## Support

For issues or questions:
1. Check workflow history for errors
2. Review audit trail
3. Verify workflow configuration
4. Check notification status
