# Workflow Configuration Service - README

## Overview

The Workflow Configuration module provides a comprehensive interface for administrators to define and manage automated business process workflows. It integrates with the Workflow Engine Service to enable approval rules, thresholds, routing logic, and escalation settings.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                  Workflow Configuration UI                   │
│              (app/settings/workflows/page.tsx)               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  Workflow Engine Service                     │
│              (lib/services/workflow-engine.ts)               │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      Database Layer                          │
│  workflow_definitions │ workflow_steps │ workflow_transitions│
└─────────────────────────────────────────────────────────────┘
```

## Key Features

### 1. Approval Rule Builder
- Visual step configuration interface
- Multiple step types (Approval, Notification, Action, Condition, Wait)
- Flexible assignee configuration (User, Role, Department, Dynamic)
- Step ordering and sequencing
- Required vs optional steps
- Parallel execution support

### 2. Threshold Configuration
- Amount-based thresholds for automatic triggering
- Configurable trigger conditions
- Field-based conditional logic
- Support for multiple trigger types (Manual, Automatic, Scheduled)

### 3. Routing Rules
- Sequential routing (steps execute in order)
- Parallel routing (simultaneous execution)
- Conditional routing (based on workflow type)
- Dynamic assignee determination
- Step-to-step transitions

### 4. Escalation Settings
- Timeout configuration per step
- Escalation enable/disable toggle
- Escalation target user configuration
- Escalation time threshold
- Automatic escalation when timeouts exceeded

## Usage

### Creating a Workflow

```typescript
import { workflowEngineService } from '@/lib/services/workflow-engine'

const workflow = await workflowEngineService.createWorkflowDefinition({
  company_id: 'company-uuid',
  workflow_code: 'PO_APPROVAL',
  workflow_name: 'Purchase Order Approval',
  description: 'Approval workflow for purchase orders',
  entity_type: 'purchase_order',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: {
    threshold_amount: 50000
  },
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Approval',
      step_type: 'approval',
      step_config: {},
      assignee_type: 'role',
      assignee_ids: ['manager-role-id'],
      timeout_hours: 24,
      escalation_config: {
        escalate_to: 'director-user-id',
        escalation_hours: 48
      },
      is_required: true,
      parallel_execution: false
    },
    {
      step_number: 2,
      step_name: 'Finance Review',
      step_type: 'approval',
      step_config: {},
      assignee_type: 'department',
      assignee_ids: ['finance-dept-id'],
      timeout_hours: 24,
      is_required: true,
      parallel_execution: false
    }
  ]
})
```

### Loading Workflows

```typescript
// Get all workflows for a company
const workflows = await workflowEngineService.getWorkflowDefinitions(companyId)

// Get workflows for specific entity type
const poWorkflows = await workflowEngineService.getWorkflowDefinitions(
  companyId,
  'purchase_order'
)

// Get specific workflow by code
const workflow = await workflowEngineService.getWorkflowDefinition(
  companyId,
  'PO_APPROVAL'
)

// Get workflow steps
const steps = await workflowEngineService.getWorkflowSteps(workflowId)
```

### Updating Workflows

```typescript
// Update workflow details
await workflowEngineService.updateWorkflowDefinition(workflowId, {
  workflow_name: 'Updated Name',
  description: 'Updated description',
  trigger_conditions: {
    threshold_amount: 75000
  }
})

// Activate workflow
await workflowEngineService.updateWorkflowDefinition(workflowId, {
  is_active: true
})

// Deactivate workflow
await workflowEngineService.deactivateWorkflowDefinition(workflowId)
```

## Configuration Options

### Workflow Types

| Type | Description | Use Case |
|------|-------------|----------|
| `approval` | Sequential approval workflow | Purchase orders, expense approvals |
| `sequential` | Steps execute one after another | Order processing, onboarding |
| `parallel` | Multiple steps execute simultaneously | Multi-department reviews |
| `conditional` | Steps based on conditions | Dynamic routing based on criteria |

### Trigger Types

| Type | Description | When to Use |
|------|-------------|-------------|
| `manual` | User-initiated | Ad-hoc processes |
| `automatic` | Triggered by conditions | Threshold-based approvals |
| `scheduled` | Time-based triggers | Periodic reviews |

### Step Types

| Type | Description | Purpose |
|------|-------------|---------|
| `approval` | Requires user approval | Decision points |
| `notification` | Sends notification | Information sharing |
| `action` | Executes an action | Automated tasks |
| `condition` | Evaluates condition | Branching logic |
| `wait` | Waits for duration | Time delays |

### Assignee Types

| Type | Description | Example |
|------|-------------|---------|
| `user` | Specific user | Assign to John Doe |
| `role` | Users with role | Assign to all Managers |
| `department` | Department members | Assign to Finance team |
| `dynamic` | From context data | Assign to order creator's manager |

## Workflow Configuration Examples

### Example 1: Purchase Order Approval

```typescript
{
  workflow_code: 'PO_APPROVAL',
  workflow_name: 'Purchase Order Approval',
  entity_type: 'purchase_order',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: { threshold_amount: 50000 },
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Approval',
      step_type: 'approval',
      assignee_type: 'role',
      timeout_hours: 24,
      escalation_config: {
        escalate_to: 'director-id',
        escalation_hours: 48
      }
    }
  ]
}
```

### Example 2: Leave Request

```typescript
{
  workflow_code: 'LEAVE_APPROVAL',
  workflow_name: 'Leave Request Approval',
  entity_type: 'leave_request',
  workflow_type: 'sequential',
  trigger_type: 'manual',
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Approval',
      step_type: 'approval',
      assignee_type: 'dynamic', // Reporting manager
      timeout_hours: 24
    },
    {
      step_number: 2,
      step_name: 'HR Notification',
      step_type: 'notification',
      assignee_type: 'department',
      is_required: false
    }
  ]
}
```

### Example 3: Multi-Stage Approval

```typescript
{
  workflow_code: 'EXPENSE_APPROVAL',
  workflow_name: 'Expense Approval',
  entity_type: 'expense',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: { threshold_amount: 10000 },
  steps: [
    {
      step_number: 1,
      step_name: 'Manager Review',
      step_type: 'approval',
      assignee_type: 'role',
      timeout_hours: 12,
      escalation_config: {
        escalate_to: 'senior-manager-id',
        escalation_hours: 24
      }
    },
    {
      step_number: 2,
      step_name: 'Finance Approval',
      step_type: 'approval',
      assignee_type: 'department',
      timeout_hours: 24,
      escalation_config: {
        escalate_to: 'cfo-id',
        escalation_hours: 48
      }
    },
    {
      step_number: 3,
      step_name: 'Final Approval',
      step_type: 'approval',
      assignee_type: 'user',
      assignee_ids: ['cfo-id'],
      timeout_hours: 48,
      is_required: true
    }
  ]
}
```

## Best Practices

### Workflow Design
1. **Start Simple**: Begin with basic sequential workflows
2. **Clear Naming**: Use descriptive names for workflows and steps
3. **Appropriate Timeouts**: Set realistic timeouts based on business needs
4. **Escalation Paths**: Always define escalation targets for critical approvals
5. **Test Thoroughly**: Test workflows before activating in production

### Threshold Configuration
1. **Business Alignment**: Set thresholds based on business policies
2. **Multiple Tiers**: Consider multiple approval tiers for different amounts
3. **Regular Review**: Review and adjust thresholds periodically
4. **Documentation**: Document the rationale for threshold values

### Routing Rules
1. **Clear Responsibility**: Ensure each step has clear assignees
2. **Avoid Bottlenecks**: Use parallel execution where appropriate
3. **Dynamic Assignment**: Use dynamic assignment for context-aware routing
4. **Fallback Options**: Always have fallback assignees

### Escalation Settings
1. **Reasonable Timeouts**: Set timeouts that allow adequate time for review
2. **Clear Escalation Path**: Define clear escalation hierarchy
3. **Notification Integration**: Ensure escalations trigger notifications
4. **Monitor Escalations**: Track escalation frequency to identify issues

## Troubleshooting

### Workflow Not Triggering
- Verify workflow is active (`is_active: true`)
- Check trigger conditions match transaction data
- Ensure entity type matches
- Verify threshold values are correct

### Steps Not Executing
- Verify assignee configuration is correct
- Check if assignees exist in the system
- Ensure step is marked as required if needed
- Review workflow history for errors

### Escalations Not Working
- Confirm escalation is enabled
- Verify escalation target user exists
- Check escalation timeout values
- Review notification settings

### Performance Issues
- Review workflow complexity
- Check for circular dependencies
- Monitor step execution times
- Optimize assignee queries

## Database Schema

### workflow_definitions
```sql
CREATE TABLE workflow_definitions (
  id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  workflow_code VARCHAR(100) NOT NULL,
  workflow_name VARCHAR(255) NOT NULL,
  description TEXT,
  entity_type VARCHAR(100) NOT NULL,
  workflow_type VARCHAR(50) NOT NULL,
  trigger_type VARCHAR(50) NOT NULL,
  trigger_conditions JSONB,
  is_active BOOLEAN DEFAULT true,
  version INTEGER DEFAULT 1,
  created_by UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(company_id, workflow_code)
);
```

### workflow_steps
```sql
CREATE TABLE workflow_steps (
  id UUID PRIMARY KEY,
  workflow_definition_id UUID NOT NULL,
  step_number INTEGER NOT NULL,
  step_name VARCHAR(255) NOT NULL,
  step_type VARCHAR(50) NOT NULL,
  step_config JSONB,
  assignee_type VARCHAR(50),
  assignee_ids TEXT[],
  timeout_hours INTEGER,
  escalation_config JSONB,
  is_required BOOLEAN DEFAULT true,
  parallel_execution BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  FOREIGN KEY (workflow_definition_id) REFERENCES workflow_definitions(id)
);
```

## API Reference

See [Workflow Engine Service](./workflow-engine.ts) for complete API documentation.

### Key Methods

- `createWorkflowDefinition(input)` - Create new workflow
- `getWorkflowDefinitions(companyId, entityType?)` - List workflows
- `getWorkflowDefinition(companyId, workflowCode)` - Get specific workflow
- `getWorkflowSteps(workflowDefinitionId)` - Get workflow steps
- `updateWorkflowDefinition(id, updates)` - Update workflow
- `deactivateWorkflowDefinition(id)` - Deactivate workflow
- `startWorkflow(input)` - Start workflow instance
- `completeStep(input)` - Complete workflow step

## Related Documentation

- [Workflow Engine Quick Start](../../WORKFLOW_ENGINE_QUICK_START.md)
- [Workflow Configuration Quick Start](../../WORKFLOW_CONFIGURATION_QUICK_START.md)
- [System Settings Quick Start](../../SYSTEM_SETTINGS_QUICK_START.md)
- [Notification System Quick Start](../../NOTIFICATION_SYSTEM_QUICK_START.md)

## Requirements

- **15.2**: Workflow Configuration - Allow configuration of approval rules and routing
- **15.5**: Automatic Routing - Automatically route documents when conditions are met

## Version History

- **v1.0** (2024) - Initial implementation
  - Workflow definition management
  - Approval rule builder
  - Threshold configuration
  - Routing rules
  - Escalation settings

---

**Status**: Production Ready  
**Last Updated**: 2024
