# Support Tickets Quick Start Guide

## Overview

The Support Tickets module provides comprehensive customer support management with ticket tracking, SLA monitoring, assignment, escalation, and resolution capabilities.

**Requirements Fulfilled:** 7.8, 20.5

## Features

### Core Functionality
- ✅ Ticket creation and management
- ✅ Customer portal for ticket submission
- ✅ Ticket assignment and routing
- ✅ Priority-based SLA tracking
- ✅ Automatic escalation rules
- ✅ Comment and attachment support
- ✅ Ticket history and audit trail
- ✅ Performance metrics and analytics

### SLA Management
- ✅ Configurable SLA by priority level
- ✅ First response time tracking
- ✅ Resolution time tracking
- ✅ SLA breach detection and alerts
- ✅ Automatic escalation on SLA breach

### Ticket Lifecycle
1. **Open** - New ticket created
2. **In Progress** - Assigned and being worked on
3. **Waiting Customer** - Awaiting customer response
4. **Resolved** - Issue resolved, awaiting closure
5. **Closed** - Ticket closed
6. **Cancelled** - Ticket cancelled

## Database Setup

### Run Migration

```bash
# Apply the support tickets migration
psql -h your-supabase-host -U postgres -d postgres -f sql/support_tickets_migration.sql
```

### Tables Created

1. **support_tickets** - Main tickets table
2. **ticket_comments** - Comments and updates
3. **ticket_attachments** - File attachments
4. **ticket_history** - Audit trail
5. **sla_configurations** - SLA settings by priority
6. **escalation_rules** - Escalation rules

### Configure SLA Settings

```sql
-- Example: Set up SLA configurations for your company
INSERT INTO sla_configurations (company_id, priority, first_response_minutes, resolution_hours, escalation_hours)
VALUES 
    ('your-company-id', 'urgent', 30, 4, 2),
    ('your-company-id', 'high', 60, 8, 4),
    ('your-company-id', 'medium', 240, 48, 24),
    ('your-company-id', 'low', 480, 120, 72);
```

### Configure Escalation Rules

```sql
-- Example: Set up escalation rules
INSERT INTO escalation_rules (
    company_id, 
    name, 
    priority, 
    hours_before_escalation, 
    escalate_to_user_id,
    is_active
)
VALUES 
    ('your-company-id', 'Urgent Escalation', 'urgent', 2, 'manager-user-id', true),
    ('your-company-id', 'High Priority Escalation', 'high', 4, 'manager-user-id', true);
```

## Usage

### Access Support Tickets

Navigate to: **CRM → Support**

### Create a Ticket

1. Click "Create Ticket" button
2. Select customer
3. Enter subject and description
4. Choose category (optional)
5. Set priority level
6. Select source (portal, email, phone, etc.)
7. Click "Create Ticket"

### Assign a Ticket

1. Open ticket from list
2. Click "Assign" button
3. Select user or team
4. Ticket status automatically changes to "In Progress"

### Add Comments

1. Open ticket details
2. Enter comment in text field
3. Choose if internal (not visible to customer)
4. Click "Add Comment"

### Resolve a Ticket

1. Open ticket
2. Click "Resolve" button
3. Enter resolution notes
4. Click "Confirm"
5. Ticket status changes to "Resolved"

### Escalate a Ticket

1. Open ticket
2. Click "Escalate" button
3. Select escalation target
4. Enter escalation reason
5. Click "Escalate"

## Service Usage

### TypeScript/JavaScript

```typescript
import { supportService } from '@/lib/services/support';

// Create a ticket
const ticket = await supportService.createTicket({
  customer_id: 'customer-uuid',
  company_id: 'company-uuid',
  subject: 'Cannot access account',
  description: 'Customer unable to log in after password reset',
  category: 'technical',
  priority: 'high',
  source: 'phone',
  created_by: 'user-uuid',
});

// Get all tickets with filters
const tickets = await supportService.getTickets('company-uuid', {
  status: 'open',
  priority: 'urgent',
  sla_breached: true,
});

// Assign ticket
await supportService.assignTicket(
  'ticket-uuid',
  'user-uuid',
  'support-team'
);

// Add comment
await supportService.addComment({
  ticket_id: 'ticket-uuid',
  comment: 'Investigating the issue',
  is_internal: false,
  created_by: 'user-uuid',
});

// Escalate ticket
await supportService.escalateTicket(
  'ticket-uuid',
  'manager-uuid',
  'SLA breach - requires immediate attention'
);

// Resolve ticket
await supportService.resolveTicket(
  'ticket-uuid',
  'Password reset link sent. Issue resolved.',
  'user-uuid'
);

// Get ticket statistics
const stats = await supportService.getTicketStats('company-uuid');
console.log(`Open tickets: ${stats.open_tickets}`);
console.log(`SLA breached: ${stats.sla_breached_tickets}`);
console.log(`Avg resolution time: ${stats.avg_resolution_time_hours}h`);

// Get tickets for escalation
const escalationTickets = await supportService.getTicketsForEscalation('company-uuid');
```

## Priority Levels

### Urgent
- **First Response:** 30 minutes
- **Resolution:** 4 hours
- **Escalation:** 2 hours
- **Use for:** System down, critical bugs, security issues

### High
- **First Response:** 1 hour
- **Resolution:** 8 hours
- **Escalation:** 4 hours
- **Use for:** Major functionality issues, important bugs

### Medium
- **First Response:** 4 hours
- **Resolution:** 48 hours
- **Escalation:** 24 hours
- **Use for:** Minor bugs, feature questions

### Low
- **First Response:** 8 hours
- **Resolution:** 120 hours (5 days)
- **Escalation:** 72 hours
- **Use for:** General inquiries, feature requests

## SLA Tracking

### SLA Calculation

- **First Response SLA:** Time from ticket creation to first non-internal comment
- **Resolution SLA:** Time from ticket creation to resolution
- **SLA Breach:** Automatically flagged when due date passes

### SLA Monitoring

```typescript
// Get tickets with breached SLA
const breachedTickets = await supportService.getTickets('company-uuid', {
  sla_breached: true,
  status: 'open',
});

// Check specific ticket SLA
const ticket = await supportService.getTicketById('ticket-uuid');
if (ticket.sla_breached) {
  console.log('SLA breached!');
  console.log(`Due date was: ${ticket.sla_due_date}`);
}
```

## Escalation

### Automatic Escalation

Tickets are automatically escalated based on:
- Priority level
- Time open without resolution
- SLA breach
- Escalation rules configuration

### Manual Escalation

```typescript
await supportService.escalateTicket(
  ticketId,
  escalatedToUserId,
  'Customer VIP - requires immediate attention'
);
```

### Escalation Levels

- **Level 0:** Initial assignment
- **Level 1:** First escalation (team lead)
- **Level 2:** Second escalation (manager)
- **Level 3+:** Executive escalation

## Reporting

### Available Metrics

- Total tickets
- Open tickets
- In progress tickets
- Resolved tickets
- Closed tickets
- SLA breached tickets
- Average resolution time
- Average first response time

### Generate Reports

```typescript
const stats = await supportService.getTicketStats('company-uuid');

// Calculate SLA compliance rate
const complianceRate = ((stats.total_tickets - stats.sla_breached_tickets) / stats.total_tickets) * 100;
console.log(`SLA Compliance: ${complianceRate.toFixed(1)}%`);
```

## Customer Portal Integration

### Allow Customers to Submit Tickets

```typescript
// In customer portal
const ticket = await supportService.createTicket({
  customer_id: currentCustomer.id,
  company_id: currentCustomer.company_id,
  subject: formData.subject,
  description: formData.description,
  priority: 'medium',
  source: 'portal',
  created_by: currentCustomer.id,
});
```

### Customer View of Tickets

```typescript
// Get tickets for specific customer
const customerTickets = await supportService.getTickets('company-uuid', {
  customer_id: 'customer-uuid',
});
```

## Best Practices

### Ticket Management

1. **Respond Quickly:** Aim to respond within SLA timeframes
2. **Keep Customers Informed:** Add regular updates
3. **Use Internal Notes:** For team communication
4. **Categorize Properly:** Helps with reporting and routing
5. **Set Correct Priority:** Ensures proper SLA application

### SLA Management

1. **Review SLA Settings:** Adjust based on team capacity
2. **Monitor Breach Rates:** Identify bottlenecks
3. **Set Realistic Targets:** Balance customer expectations with capacity
4. **Track Response Times:** Identify improvement areas

### Escalation

1. **Define Clear Rules:** When and to whom to escalate
2. **Document Reasons:** Why escalation was needed
3. **Follow Up:** Ensure escalated tickets are addressed
4. **Review Patterns:** Identify systemic issues

## Troubleshooting

### Tickets Not Appearing

```sql
-- Check RLS policies
SELECT * FROM support_tickets WHERE company_id = 'your-company-id';

-- Verify user has access
SELECT company_id FROM profiles WHERE id = auth.uid();
```

### SLA Not Calculating

```sql
-- Check SLA configuration exists
SELECT * FROM sla_configurations 
WHERE company_id = 'your-company-id' 
AND is_active = true;

-- Verify trigger is working
SELECT sla_due_date FROM support_tickets WHERE id = 'ticket-id';
```

### Escalation Not Working

```sql
-- Check escalation rules
SELECT * FROM escalation_rules 
WHERE company_id = 'your-company-id' 
AND is_active = true;

-- Check tickets eligible for escalation
SELECT * FROM get_tickets_for_escalation('your-company-id');
```

## Integration Examples

### Email Integration

```typescript
// When email received, create ticket
async function handleIncomingEmail(email: any) {
  const ticket = await supportService.createTicket({
    customer_id: await findCustomerByEmail(email.from),
    company_id: 'company-uuid',
    subject: email.subject,
    description: email.body,
    priority: 'medium',
    source: 'email',
    created_by: 'system-user-id',
  });
  
  // Add email as comment
  await supportService.addComment({
    ticket_id: ticket.id,
    comment: email.body,
    is_internal: false,
    created_by: 'system-user-id',
  });
}
```

### Notification Integration

```typescript
// Send notification on ticket creation
async function notifyOnNewTicket(ticket: SupportTicket) {
  // Email notification
  await sendEmail({
    to: ticket.assigned_to_email,
    subject: `New Ticket: ${ticket.ticket_number}`,
    body: `A new ${ticket.priority} priority ticket has been assigned to you.`,
  });
  
  // In-app notification
  await createNotification({
    user_id: ticket.assigned_to,
    type: 'ticket_assigned',
    message: `New ticket assigned: ${ticket.ticket_number}`,
    link: `/crm/support/${ticket.id}`,
  });
}
```

## Next Steps

1. Configure SLA settings for your company
2. Set up escalation rules
3. Train support team on ticket management
4. Integrate with email system
5. Set up automated notifications
6. Create customer portal access
7. Monitor SLA compliance metrics

## Related Modules

- **Customer Management** - Customer information
- **Customer Interactions** - Related interactions
- **Notifications** - Alert system
- **Document Management** - Ticket attachments

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review the database migration logs
3. Verify RLS policies are correctly applied
4. Check service logs for errors

