# Workflow Configuration - Quick Start Guide

**Task:** 79 - Workflow Configuration  
**Requirements:** 15.2, 15.5  
**Status:** ✅ Complete

## Overview

The Workflow Configuration module provides a comprehensive interface for defining and managing automated business process workflows. It enables administrators to configure approval rules, set thresholds, define routing logic, and establish escalation settings for various business entities.

## Features Implemented

### 1. Workflow Definition Management
- ✅ Create and edit workflow definitions
- ✅ Support for multiple entity types (Purchase Orders, Sales Orders, Quotations, etc.)
- ✅ Multiple workflow types (Approval, Sequential, Parallel, Conditional)
- ✅ Trigger configuration (Manual, Automatic, Scheduled)
- ✅ Activate/deactivate workflows
- ✅ Version tracking

### 2. Approval Rule Builder
- ✅ Visual workflow step configuration
- ✅ Step types (Approval, Notification, Action, Condition, Wait)
- ✅ Assignee configuration (User, Role, Department, Dynamic)
- ✅ Required vs optional steps
- ✅ Parallel execution support
- ✅ Step ordering and sequencing

### 3. Threshold Configuration
- ✅ Amount-based thresholds
- ✅ Automatic workflow triggering based on conditions
- ✅ Configurable trigger conditions
- ✅ Field-based conditional logic

### 4. Routing Rules
- ✅ Sequential routing
- ✅ Parallel routing
- ✅ Conditional routing based on workflow type
- ✅ Dynamic assignee determination
- ✅ Step-to-step transitions

### 5. Escalation Settings
- ✅ Timeout configuration per step
- ✅ Escalation enable/disable toggle
- ✅ Escalation target user configuration
- ✅ Escalation time threshold
- ✅ Automatic escalation when timeouts exceeded

## File Structure

```
app/settings/workflows/
└── page.tsx                          # Main workflow configuration page

lib/services/
└── workflow-engine.ts                # Workflow engine service (existing)

sql/
└── workflow_engine_migration.sql     # Database schema (existing)
```

## Usage Guide

### Accessing Workflow Configuration

Navigate to: **Settings → Workflows**

### Creating a New Workflow

1. Click **"Create Workflow"** button
2. Fill in basic information:
   - **Workflow Code**: Unique identifier (e.g., `PO_APPROVAL`)
   - **Workflow Name**: Display name (e.g., `Purchase Order Approval`)
   - **Description**: Optional description
   - **Entity Type**: Select the business entity (Purchase Order, Sales Order, etc.)
   - **Workflow Type**: Choose workflow behavior
     - **Approval**: Sequential approval workflow
     - **Sequential**: Steps execute one after another
     - **Parallel**: Multiple steps execute simultaneously
     - **Conditional**: Steps based on conditions
   - **Trigger Type**: How the workflow starts
     - **Manual**: User-initiated
     - **Automatic**: Triggered by conditions
     - **Scheduled**: Time-based triggers

3. Configure trigger conditions (for automatic workflows):
   - **Threshold Amount**: Workflow triggers when amount exceeds this value

4. Define workflow steps:
   - Click **"Add Step"** to add more steps
   - For each step, configure:
     - **Step Name**: Descriptive name
     - **Step Type**: Approval, Notification, Action, Condition, or Wait
     - **Assignee Type**: Who handles this step
       - **Specific User**: Assign to a particular user
       - **Role**: Assign to users with a specific role
       - **Department**: Assign to department members
       - **Dynamic**: Determined from context data
     - **Timeout**: Time limit in hours
     - **Escalation Settings**:
       - Enable escalation toggle
       - Escalate to user ID
       - Escalation time in hours
     - **Required Step**: Toggle if step is mandatory
     - **Parallel Execution**: Toggle for concurrent execution

5. Click **"Create Workflow"** to save

### Editing an Existing Workflow

1. Find the workflow in the list
2. Click **"Edit"** button
3. Modify workflow details and steps
4. Click **"Update Workflow"** to save changes

**Note**: Workflow code, entity type, and workflow type cannot be changed after creation.

### Activating/Deactivating Workflows

- Click **"Activate"** to enable a workflow
- Click **"Deactivate"** to disable a workflow
- Only active workflows will be triggered for new transactions

### Workflow Configuration Examples

#### Example 1: Purchase Order Approval Workflow

```
Workflow Code: PO_APPROVAL
Workflow Name: Purchase Order Approval
Entity Type: Purchase Order
Workflow Type: Approval
Trigger Type: Automatic
Threshold Amount: 50000

Steps:
1. Manager Approval
   - Type: Approval
   - Assignee: Role (Manager)
   - Timeout: 24 hours
   - Escalation: Enabled → Department Head after 48 hours

2. Finance Review
   - Type: Approval
   - Assignee: Department (Finance)
   - Timeout: 24 hours
   - Escalation: Enabled → CFO after 48 hours

3. Final Approval
   - Type: Approval
   - Assignee: Role (Director)
   - Timeout: 48 hours
   - Required: Yes
```

#### Example 2: Leave Request Workflow

```
Workflow Code: LEAVE_APPROVAL
Workflow Name: Leave Request Approval
Entity Type: Leave Request
Workflow Type: Sequential
Trigger Type: Manual

Steps:
1. Manager Approval
   - Type: Approval
   - Assignee: Dynamic (Reporting Manager)
   - Timeout: 24 hours
   - Escalation: Enabled → HR Manager after 48 hours

2. HR Notification
   - Type: Notification
   - Assignee: Department (HR)
   - Required: No
```

#### Example 3: Sales Order Processing

```
Workflow Code: SO_PROCESSING
Workflow Name: Sales Order Processing
Entity Type: Sales Order
Workflow Type: Sequential
Trigger Type: Automatic
Threshold Amount: 100000

Steps:
1. Credit Check
   - Type: Action
   - Assignee: Role (Finance)
   - Timeout: 12 hours
   - Required: Yes

2. Inventory Verification
   - Type: Action
   - Assignee: Role (Warehouse Manager)
   - Timeout: 12 hours
   - Parallel: Yes

3. Pricing Approval
   - Type: Approval
   - Assignee: Role (Sales Manager)
   - Timeout: 24 hours
   - Escalation: Enabled → Sales Director after 48 hours
```

## Key Features

### Approval Rule Builder
- **Visual Configuration**: Intuitive interface for defining approval steps
- **Flexible Assignees**: Support for users, roles, departments, and dynamic assignment
- **Step Types**: Multiple step types for different workflow actions
- **Validation**: Ensures workflow integrity and completeness

### Threshold Configuration
- **Amount-Based Triggers**: Automatically trigger workflows based on transaction amounts
- **Conditional Logic**: Define when workflows should activate
- **Flexible Thresholds**: Configure different thresholds for different entity types

### Routing Rules
- **Sequential Routing**: Steps execute in order
- **Parallel Routing**: Multiple steps execute simultaneously
- **Conditional Routing**: Route based on workflow type and conditions
- **Dynamic Assignment**: Determine assignees from transaction context

### Escalation Settings
- **Timeout Management**: Set time limits for each step
- **Automatic Escalation**: Escalate to higher authority when timeouts exceeded
- **Configurable Targets**: Define who receives escalations
- **Escalation Timing**: Control when escalations occur

## Integration with Workflow Engine

The Workflow Configuration page integrates with the existing Workflow Engine Service:

### Creating Workflows
```typescript
await workflowEngineService.createWorkflowDefinition({
  company_id: user.company_id,
  workflow_code: 'PO_APPROVAL',
  workflow_name: 'Purchase Order Approval',
  entity_type: 'purchase_order',
  workflow_type: 'approval',
  trigger_type: 'automatic',
  trigger_conditions: { threshold_amount: 50000 },
  steps: [/* step definitions */]
})
```

### Loading Workflows
```typescript
const workflows = await workflowEngineService.getWorkflowDefinitions(companyId)
```

### Activating/Deactivating
```typescript
await workflowEngineService.deactivateWorkflowDefinition(workflowId)
await workflowEngineService.updateWorkflowDefinition(workflowId, { is_active: true })
```

## Requirements Fulfilled

### Requirement 15.2: Workflow Configuration
✅ **WHEN defining workflows THEN the system SHALL allow configuration of approval rules and routing**
- Comprehensive workflow definition interface
- Approval rule builder with step configuration
- Routing rules through workflow types and step sequencing
- Threshold-based triggering

✅ **WHEN configuring workflows THEN the system SHALL support timeout and escalation settings**
- Timeout configuration per step
- Escalation enable/disable toggle
- Escalation target and timing configuration
- Automatic escalation when timeouts exceeded

### Requirement 15.5: Automatic Routing
✅ **IF workflow conditions are met THEN the system SHALL automatically route documents to appropriate approvers**
- Automatic workflow triggering based on conditions
- Threshold-based activation
- Dynamic assignee determination
- Integration with workflow engine for execution

## Database Schema

The workflow configuration uses the existing workflow engine tables:

```sql
-- Workflow Definitions
workflow_definitions
  - id, company_id, workflow_code, workflow_name
  - entity_type, workflow_type, trigger_type
  - trigger_conditions, is_active, version

-- Workflow Steps
workflow_steps
  - id, workflow_definition_id, step_number
  - step_name, step_type, step_config
  - assignee_type, assignee_ids
  - timeout_hours, escalation_config
  - is_required, parallel_execution

-- Workflow Transitions
workflow_transitions
  - id, workflow_definition_id
  - from_step_id, to_step_id
  - condition_type, condition_expression
```

## Best Practices

### Workflow Design
1. **Keep It Simple**: Start with simple sequential workflows
2. **Clear Naming**: Use descriptive names for workflows and steps
3. **Appropriate Timeouts**: Set realistic timeouts based on business needs
4. **Escalation Paths**: Always define escalation targets for critical approvals
5. **Test Thoroughly**: Test workflows with sample data before activation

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
- Check if workflow is active
- Verify trigger conditions match transaction data
- Ensure entity type matches
- Check threshold values

### Steps Not Executing
- Verify assignee configuration
- Check if assignees exist in the system
- Ensure step is marked as required if needed
- Review workflow history for errors

### Escalations Not Working
- Confirm escalation is enabled
- Verify escalation target user exists
- Check escalation timeout values
- Review notification settings

## Future Enhancements

Potential improvements for future versions:

1. **Visual Workflow Designer**: Drag-and-drop workflow builder
2. **Workflow Templates**: Pre-built templates for common scenarios
3. **Advanced Conditions**: Complex conditional logic with multiple criteria
4. **Workflow Analytics**: Metrics on workflow performance and bottlenecks
5. **Workflow Testing**: Test mode to simulate workflow execution
6. **Approval Delegation**: Allow users to delegate approvals
7. **Bulk Workflow Operations**: Apply workflows to multiple entities
8. **Workflow Versioning**: Maintain multiple versions with rollback capability

## Related Documentation

- [Workflow Engine Quick Start](./WORKFLOW_ENGINE_QUICK_START.md)
- [System Settings Quick Start](./SYSTEM_SETTINGS_QUICK_START.md)
- [Notification System Quick Start](./NOTIFICATION_SYSTEM_QUICK_START.md)
- [RBAC Quick Start](./RBAC_QUICK_START.md)

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review workflow history for error details
3. Verify database schema is up to date
4. Check application logs for errors
5. Contact system administrator

---

**Implementation Date**: 2024  
**Version**: 1.0  
**Status**: Production Ready
