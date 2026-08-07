# Workflow Engine Service

## Overview

The Workflow Engine Service provides a comprehensive, flexible workflow automation system for the ERP. It supports defining reusable workflow templates, executing workflow instances, managing approval routing, and sending notifications.

**Requirements:** 4.3, 15.2, 15.5, 20.1

## Features

### 1. Workflow Definition Builder
- Create reusable workflow templates
- Define multiple workflow types (approval, sequential, parallel, conditional)
- Configure trigger conditions (manual, automatic, scheduled)
- Version control for workflow definitions

### 2. Workflow Steps
- Multiple step types: approval, notification, action, condition, wait
- Flexible assignee configuration (user, role, department, dynamic)
- Timeout and escalation settings
- Parallel execution support

### 3. Workflow Execution
- Start workflow instances automatically or manually
- Track workflow status and progress
- Execute steps sequentially or in parallel
- Handle step completion and transitions

### 4. Approval Routing
- Automatic routing based on conditions
- Multi-level approval support
- Dynamic assignee determination
- Approval/rejection handling

### 5. Workflow Notifications
- Multi-channel notifications (email, SMS, in-app, push)
- Assignment notifications
- Reminder notifications
- Escalation notifications
- Completion notifications

### 6. Workflow Tracking
- Complete audit trail
- Workflow history
- Step execution tracking
- Performance metrics

## Database Schema

### Core Tables

1. **workflow_definitions** - Reusable workflow templates
2. **workflow_steps** - Individual steps in a workflow
3. **workflow_transitions** - Valid transitions between steps
4. **workflow_instances** - Active workflow executions
5. **workflow_step_instances** - Step execution tracking
6. **workflow_history** - Complete audit trail
7. **workflow_notifications** - Notification tracking

## Usage Examples

### 1. Create a Workflow Definition

```typescript
import { workflowEngineService } from '@/lib/services/workflow-engine';

// Create a purchase order approval workflow
const workflow = await workflowEngineService.createWorkflowDefinition({
  company_id: 'company-uuid',
  workflow_code: 'PO_APPROVAL',
  workflow_name: 'Purchase Order Approval',
  description: 'Multi-level approval for purchase orders',
  entity_type: 'purchase_order',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: {
    amount_threshold: 10000
  },
  steps: [
    {
      step_number: 1,
      step_name: 'Department Manager Approval',
      step_type: 'approval',
      step_config: {
        approval_required: true,
        allow_rejection: true
      },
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
      step_config: {
        approval_required: true,
        allow_rejection: true
      },
      assignee_type: 'role',
      assignee_ids: ['finance_manager'],
      timeout_hours: 48,
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 3,
      step_name: 'Send PO to Supplier',
      step_type: 'notification',
      step_config: {
        notification_template: 'po_supplier_email'
      },
      is_required: true,
      parallel_execution: false
    }
  ]
});
```

### 2. Start a Workflow Instance

```typescript
// Start workflow for a purchase order
const instance = await workflowEngineService.startWorkflow({
  company_id: 'company-uuid',
  workflow_code: 'PO_APPROVAL',
  entity_type: 'purchase_order',
  entity_id: 'po-uuid',
  entity_reference: 'PO-001',
  initiated_by: 'user-uuid',
  context_data: {
    amount: 15000,
    supplier_id: 'supplier-uuid',
    department_id: 'dept-uuid'
  }
});
```

### 3. Complete a Workflow Step

```typescript
// Approve a step
const result = await workflowEngineService.completeStep({
  step_instance_id: 'step-instance-uuid',
  completed_by: 'user-uuid',
  action_taken: 'approved',
  comments: 'Approved - within budget',
  execution_data: {
    approval_date: new Date().toISOString()
  }
});

if (result.workflowCompleted) {
  console.log('Workflow completed!');
} else if (result.nextStep) {
  console.log(`Moving to next step: ${result.nextStep.step_name}`);
}
```

### 4. Get User's Pending Tasks

```typescript
// Get all pending workflow tasks for a user
const tasks = await workflowEngineService.getUserPendingTasks('user-uuid');

tasks.forEach(task => {
  console.log(`Task: ${task.step_name}`);
  console.log(`Entity: ${task.entity_reference}`);
  console.log(`Assigned: ${task.assigned_at}`);
});
```

### 5. Cancel a Workflow

```typescript
// Cancel a workflow instance
await workflowEngineService.cancelWorkflow(
  'workflow-instance-uuid',
  'user-uuid',
  'Purchase order cancelled by requester'
);
```

### 6. Get Workflow History

```typescript
// Get complete history of a workflow
const history = await workflowEngineService.getWorkflowHistory('workflow-instance-uuid');

history.forEach(entry => {
  console.log(`${entry.action_at}: ${entry.action_type} by ${entry.action_by_user?.full_name}`);
});
```

## Workflow Types

### 1. Approval Workflow
Sequential approval process with multiple levels.

```typescript
workflow_type: 'approval'
```

### 2. Sequential Workflow
Steps execute one after another in order.

```typescript
workflow_type: 'sequential'
```

### 3. Parallel Workflow
Multiple steps can execute simultaneously.

```typescript
workflow_type: 'parallel'
```

### 4. Conditional Workflow
Steps execute based on conditions.

```typescript
workflow_type: 'conditional'
```

## Step Types

### 1. Approval Step
Requires user approval/rejection.

```typescript
step_type: 'approval'
step_config: {
  approval_required: true,
  allow_rejection: true,
  require_comments: false
}
```

### 2. Notification Step
Sends notifications to users.

```typescript
step_type: 'notification'
step_config: {
  notification_template: 'template_code',
  channels: ['email', 'in_app']
}
```

### 3. Action Step
Executes automated actions.

```typescript
step_type: 'action'
step_config: {
  action_type: 'update_status',
  action_params: {
    status: 'approved'
  }
}
```

### 4. Condition Step
Evaluates conditions and routes accordingly.

```typescript
step_type: 'condition'
step_config: {
  condition_expression: {
    field: 'amount',
    operator: 'greater_than',
    value: 10000
  }
}
```

### 5. Wait Step
Pauses workflow for a specified duration.

```typescript
step_type: 'wait'
step_config: {
  wait_duration_hours: 24,
  wait_until_date: '2024-12-31'
}
```

## Assignee Types

### 1. User
Assign to specific users.

```typescript
assignee_type: 'user'
assignee_ids: ['user-uuid-1', 'user-uuid-2']
```

### 2. Role
Assign to users with specific roles.

```typescript
assignee_type: 'role'
assignee_ids: ['manager', 'admin']
```

### 3. Department
Assign to users in specific departments.

```typescript
assignee_type: 'department'
assignee_ids: ['dept-uuid-1']
```

### 4. Dynamic
Determine assignee at runtime based on context.

```typescript
assignee_type: 'dynamic'
step_config: {
  assignee_field: 'department_manager_id'
}
```

## Trigger Types

### 1. Manual
Workflow must be started manually.

```typescript
trigger_type: 'manual'
```

### 2. Automatic
Workflow starts automatically when conditions are met.

```typescript
trigger_type: 'automatic'
trigger_conditions: {
  amount_threshold: 10000,
  entity_status: 'pending_approval'
}
```

### 3. Scheduled
Workflow starts on a schedule.

```typescript
trigger_type: 'scheduled'
trigger_conditions: {
  schedule: 'daily',
  time: '09:00'
}
```

## Notification Channels

### 1. Email
Send email notifications.

```typescript
channel: 'email'
```

### 2. SMS
Send SMS notifications.

```typescript
channel: 'sms'
```

### 3. In-App
Show in-app notifications.

```typescript
channel: 'in_app'
```

### 4. Push
Send push notifications to mobile devices.

```typescript
channel: 'push'
```

## Escalation Configuration

Configure automatic escalation when steps timeout:

```typescript
escalation_config: {
  escalate_to_role: 'senior_manager',
  escalate_after_hours: 24,
  escalation_message: 'This approval is overdue'
}
```

## Best Practices

### 1. Workflow Design
- Keep workflows simple and focused
- Use clear, descriptive step names
- Set reasonable timeout values
- Plan for error scenarios

### 2. Assignee Configuration
- Use roles instead of specific users when possible
- Provide fallback assignees
- Consider workload distribution

### 3. Notifications
- Don't over-notify users
- Use appropriate channels for urgency
- Provide clear action items in notifications

### 4. Testing
- Test workflows with sample data
- Verify all transition paths
- Test timeout and escalation scenarios

### 5. Monitoring
- Monitor workflow completion rates
- Track average completion times
- Identify bottlenecks

## Integration with Existing Systems

### Purchase Orders
```typescript
// In purchase order service
if (amount >= threshold) {
  await workflowEngineService.startWorkflow({
    workflow_code: 'PO_APPROVAL',
    entity_type: 'purchase_order',
    entity_id: po.id,
    entity_reference: po.po_number,
    // ...
  });
}
```

### Leave Requests
```typescript
// In leave service
await workflowEngineService.startWorkflow({
  workflow_code: 'LEAVE_APPROVAL',
  entity_type: 'leave_request',
  entity_id: leave.id,
  entity_reference: leave.request_number,
  // ...
});
```

### Expense Reports
```typescript
// In expense service
await workflowEngineService.startWorkflow({
  workflow_code: 'EXPENSE_APPROVAL',
  entity_type: 'expense_report',
  entity_id: expense.id,
  entity_reference: expense.report_number,
  // ...
});
```

## Database Functions

### get_user_pending_workflow_tasks
Returns all pending workflow tasks for a user.

```sql
SELECT * FROM get_user_pending_workflow_tasks('user-uuid');
```

### is_workflow_step_overdue
Checks if a workflow step has exceeded its timeout.

```sql
SELECT is_workflow_step_overdue('step-instance-uuid');
```

## Error Handling

The service throws `ApiError` with appropriate error codes:

- `NOT_FOUND` - Workflow or step not found
- `VALIDATION_ERROR` - Invalid input or state
- `DATABASE_ERROR` - Database operation failed

```typescript
try {
  await workflowEngineService.startWorkflow(input);
} catch (error) {
  if (error instanceof ApiError) {
    console.error(`Error ${error.code}: ${error.message}`);
  }
}
```

## Performance Considerations

1. **Indexing** - All foreign keys and status fields are indexed
2. **Pagination** - Use pagination for large result sets
3. **Caching** - Cache workflow definitions
4. **Async Processing** - Use background jobs for heavy operations

## Security

1. **Row Level Security** - All tables have RLS policies
2. **Company Isolation** - Users can only access their company's workflows
3. **Audit Trail** - All actions are logged
4. **Permission Checks** - Verify user permissions before actions

## Future Enhancements

1. **Visual Workflow Builder** - Drag-and-drop workflow designer
2. **Advanced Conditions** - Complex conditional logic
3. **Workflow Templates** - Pre-built workflow templates
4. **Analytics Dashboard** - Workflow performance metrics
5. **SLA Monitoring** - Track and alert on SLA breaches
6. **Integration Webhooks** - Trigger external systems
7. **Workflow Versioning** - Manage multiple workflow versions
8. **Parallel Approvals** - Multiple approvers at same level

## Support

For issues or questions:
1. Check the workflow history for errors
2. Review the audit trail
3. Check notification status
4. Verify workflow definition configuration

## Related Services

- `workflow.ts` - Basic approval workflow (legacy)
- `notification.ts` - Notification service (Task 64)
- `audit.ts` - Audit logging service
