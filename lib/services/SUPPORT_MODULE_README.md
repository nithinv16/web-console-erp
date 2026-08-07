# Support Ticket System Module

## Overview

The Support Ticket System provides comprehensive customer support management with SLA tracking, automatic escalation, assignment routing, and performance analytics.

**Requirements:** 7.8, 20.5

## Architecture

### Service Layer
- `SupportService` - Main service class for ticket operations
- Handles CRUD operations for tickets, comments, and attachments
- Manages SLA configurations and escalation rules
- Provides statistics and reporting

### Database Schema

#### Core Tables
1. **support_tickets** - Main ticket records
2. **ticket_comments** - Comments and updates
3. **ticket_attachments** - File attachments
4. **ticket_history** - Audit trail
5. **sla_configurations** - SLA settings
6. **escalation_rules** - Escalation configuration

#### Key Features
- Row Level Security (RLS) for multi-tenancy
- Automatic SLA calculation triggers
- Change tracking triggers
- SLA breach detection
- Ticket number generation

## API Reference

### SupportService Methods

#### Ticket Management

```typescript
// Get all tickets with filters
async getTickets(
  companyId: string,
  filters?: TicketFilters,
  limit?: number
): Promise<SupportTicket[]>

// Get ticket by ID
async getTicketById(id: string): Promise<SupportTicket | null>

// Create new ticket
async createTicket(request: {
  customer_id: string;
  company_id: string;
  subject: string;
  description: string;
  category?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  source?: 'portal' | 'email' | 'phone' | 'chat' | 'web_form';
  created_by: string;
}): Promise<SupportTicket>

// Update ticket
async updateTicket(
  id: string,
  request: Partial<SupportTicket>
): Promise<SupportTicket>

// Assign ticket
async assignTicket(
  ticketId: string,
  assignedTo: string,
  assignedTeam?: string
): Promise<SupportTicket>

// Escalate ticket
async escalateTicket(
  ticketId: string,
  escalatedTo: string,
  escalationReason: string
): Promise<void>

// Resolve ticket
async resolveTicket(
  ticketId: string,
  resolutionNotes: string,
  resolvedBy: string
): Promise<SupportTicket>

// Close ticket
async closeTicket(ticketId: string): Promise<SupportTicket>
```

#### Comments

```typescript
// Get ticket comments
async getComments(ticketId: string): Promise<TicketComment[]>

// Add comment
async addComment(request: {
  ticket_id: string;
  comment: string;
  is_internal?: boolean;
  is_resolution?: boolean;
  created_by: string;
}): Promise<TicketComment>
```

#### History & Analytics

```typescript
// Get ticket history
async getHistory(ticketId: string): Promise<TicketHistory[]>

// Get ticket statistics
async getTicketStats(companyId: string): Promise<TicketStats>

// Get tickets for escalation
async getTicketsForEscalation(companyId: string): Promise<any[]>
```

#### SLA Management

```typescript
// Get SLA configurations
async getSLAConfigurations(companyId: string): Promise<SLAConfiguration[]>

// Create or update SLA configuration
async upsertSLAConfiguration(
  config: Omit<SLAConfiguration, 'id'>
): Promise<SLAConfiguration>
```

#### Escalation Rules

```typescript
// Get escalation rules
async getEscalationRules(companyId: string): Promise<EscalationRule[]>

// Create escalation rule
async createEscalationRule(
  rule: Omit<EscalationRule, 'id' | 'created_at' | 'updated_at'>
): Promise<EscalationRule>

// Update escalation rule
async updateEscalationRule(
  id: string,
  rule: Partial<EscalationRule>
): Promise<EscalationRule>

// Delete escalation rule
async deleteEscalationRule(id: string): Promise<void>
```

## Data Models

### SupportTicket

```typescript
interface SupportTicket {
  id: string;
  ticket_number: string;
  customer_id: string;
  company_id: string;
  subject: string;
  description: string;
  category?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved' | 'closed' | 'cancelled';
  assigned_to?: string;
  assigned_team?: string;
  sla_due_date?: string;
  sla_breached: boolean;
  first_response_at?: string;
  first_response_sla_minutes: number;
  resolution_sla_hours: number;
  escalation_level: number;
  escalated_at?: string;
  escalated_to?: string;
  escalation_reason?: string;
  resolved_at?: string;
  resolved_by?: string;
  resolution_notes?: string;
  customer_satisfaction_rating?: number;
  source: 'portal' | 'email' | 'phone' | 'chat' | 'web_form';
  created_by: string;
  created_at: string;
  updated_at?: string;
  closed_at?: string;
}
```

### TicketComment

```typescript
interface TicketComment {
  id: string;
  ticket_id: string;
  comment: string;
  is_internal: boolean;
  is_resolution: boolean;
  created_by: string;
  created_at: string;
  updated_at?: string;
}
```

### SLAConfiguration

```typescript
interface SLAConfiguration {
  id: string;
  company_id: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  first_response_minutes: number;
  resolution_hours: number;
  escalation_hours?: number;
  is_active: boolean;
}
```

### EscalationRule

```typescript
interface EscalationRule {
  id: string;
  company_id: string;
  name: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  hours_before_escalation: number;
  escalate_to_user_id?: string;
  escalate_to_team?: string;
  notification_template?: string;
  is_active: boolean;
}
```

### TicketStats

```typescript
interface TicketStats {
  total_tickets: number;
  open_tickets: number;
  in_progress_tickets: number;
  resolved_tickets: number;
  closed_tickets: number;
  sla_breached_tickets: number;
  avg_resolution_time_hours: number;
  avg_first_response_minutes: number;
}
```

## Usage Examples

### Basic Ticket Operations

```typescript
import { supportService } from '@/lib/services/support';

// Create a ticket
const ticket = await supportService.createTicket({
  customer_id: 'cust-123',
  company_id: 'comp-456',
  subject: 'Login Issue',
  description: 'Cannot access account',
  priority: 'high',
  source: 'portal',
  created_by: 'user-789',
});

// Assign to support agent
await supportService.assignTicket(
  ticket.id,
  'agent-user-id',
  'support-team'
);

// Add comment
await supportService.addComment({
  ticket_id: ticket.id,
  comment: 'Investigating the issue',
  is_internal: false,
  created_by: 'agent-user-id',
});

// Resolve ticket
await supportService.resolveTicket(
  ticket.id,
  'Password reset link sent successfully',
  'agent-user-id'
);
```

### Filtering and Search

```typescript
// Get urgent tickets with breached SLA
const urgentBreached = await supportService.getTickets('company-id', {
  priority: 'urgent',
  sla_breached: true,
  status: 'open',
});

// Search tickets
const searchResults = await supportService.getTickets('company-id', {
  search: 'login',
});

// Get tickets by customer
const customerTickets = await supportService.getTickets('company-id', {
  customer_id: 'customer-id',
});

// Get tickets assigned to user
const myTickets = await supportService.getTickets('company-id', {
  assigned_to: 'user-id',
  status: 'in_progress',
});
```

### SLA Management

```typescript
// Configure SLA for urgent tickets
await supportService.upsertSLAConfiguration({
  company_id: 'company-id',
  priority: 'urgent',
  first_response_minutes: 30,
  resolution_hours: 4,
  escalation_hours: 2,
  is_active: true,
});

// Get all SLA configurations
const slaConfigs = await supportService.getSLAConfigurations('company-id');

// Check SLA compliance
const stats = await supportService.getTicketStats('company-id');
const complianceRate = 
  ((stats.total_tickets - stats.sla_breached_tickets) / stats.total_tickets) * 100;
```

### Escalation Management

```typescript
// Create escalation rule
await supportService.createEscalationRule({
  company_id: 'company-id',
  name: 'Urgent Escalation',
  priority: 'urgent',
  hours_before_escalation: 2,
  escalate_to_user_id: 'manager-id',
  is_active: true,
});

// Get tickets that need escalation
const needsEscalation = await supportService.getTicketsForEscalation('company-id');

// Manually escalate a ticket
await supportService.escalateTicket(
  'ticket-id',
  'manager-id',
  'Customer VIP - requires immediate attention'
);
```

### Analytics and Reporting

```typescript
// Get comprehensive statistics
const stats = await supportService.getTicketStats('company-id');

console.log(`Total Tickets: ${stats.total_tickets}`);
console.log(`Open: ${stats.open_tickets}`);
console.log(`SLA Breached: ${stats.sla_breached_tickets}`);
console.log(`Avg Resolution: ${stats.avg_resolution_time_hours.toFixed(1)} hours`);
console.log(`Avg First Response: ${stats.avg_first_response_minutes.toFixed(0)} minutes`);

// Calculate metrics
const resolutionRate = (stats.resolved_tickets / stats.total_tickets) * 100;
const slaCompliance = ((stats.total_tickets - stats.sla_breached_tickets) / stats.total_tickets) * 100;
```

## Database Functions

### generate_ticket_number(company_id)

Generates unique ticket numbers in format: `TKT-YYYYMMDD-NNNN`

```sql
SELECT generate_ticket_number('company-uuid');
-- Returns: TKT-20241108-0001
```

### get_ticket_stats(company_id)

Returns comprehensive ticket statistics

```sql
SELECT * FROM get_ticket_stats('company-uuid');
```

### get_tickets_for_escalation(company_id)

Returns tickets that meet escalation criteria

```sql
SELECT * FROM get_tickets_for_escalation('company-uuid');
```

### escalate_ticket(ticket_id, escalated_to, reason)

Escalates a ticket and logs the action

```sql
SELECT escalate_ticket(
  'ticket-uuid',
  'manager-uuid',
  'SLA breach - requires immediate attention'
);
```

## Triggers

### calculate_sla_due_date

Automatically calculates SLA due date on ticket creation based on priority and SLA configuration.

### track_ticket_changes

Logs all changes to ticket status, priority, assignment, and escalation in ticket_history table.

### check_sla_breach

Automatically flags tickets as SLA breached when due date passes.

### update_support_tickets_updated_at

Updates the updated_at timestamp on any ticket modification.

## Security

### Row Level Security (RLS)

All tables have RLS enabled with policies that:
- Allow users to view tickets in their company
- Allow users to create tickets for their company
- Allow users to update tickets in their company
- Allow users to delete tickets in their company (admin only)

### Audit Trail

All ticket changes are automatically logged in the `ticket_history` table including:
- Status changes
- Priority changes
- Assignment changes
- Escalation events

## Performance Considerations

### Indexes

Optimized indexes for:
- Ticket number lookups
- Customer ticket queries
- Status and priority filtering
- SLA due date queries
- Assignment queries
- Date range queries

### Query Optimization

- Use filters to limit result sets
- Leverage composite indexes for common query patterns
- Use pagination for large result sets
- Cache SLA configurations

## Error Handling

All service methods throw `ApiError` with appropriate error codes:

```typescript
try {
  await supportService.createTicket(data);
} catch (error) {
  if (error instanceof ApiError) {
    console.error(`Error ${error.code}: ${error.message}`);
  }
}
```

## Testing

```typescript
// Example test
describe('SupportService', () => {
  it('should create ticket with correct SLA', async () => {
    const ticket = await supportService.createTicket({
      customer_id: 'test-customer',
      company_id: 'test-company',
      subject: 'Test Ticket',
      description: 'Test Description',
      priority: 'urgent',
      source: 'portal',
      created_by: 'test-user',
    });
    
    expect(ticket.ticket_number).toMatch(/^TKT-\d{8}-\d{4}$/);
    expect(ticket.sla_due_date).toBeDefined();
    expect(ticket.status).toBe('open');
  });
});
```

## Migration Guide

### From Manual Support Tracking

1. Export existing support data
2. Run the migration SQL script
3. Configure SLA settings
4. Set up escalation rules
5. Import historical tickets
6. Train team on new system

### Integration with Existing Systems

```typescript
// Example: Sync with external ticketing system
async function syncExternalTicket(externalTicket: any) {
  const ticket = await supportService.createTicket({
    customer_id: await mapCustomerId(externalTicket.customerId),
    company_id: 'company-id',
    subject: externalTicket.subject,
    description: externalTicket.description,
    priority: mapPriority(externalTicket.priority),
    source: 'email',
    created_by: 'system-user',
  });
  
  // Store mapping for future sync
  await storeExternalMapping(externalTicket.id, ticket.id);
}
```

## Best Practices

1. **Set Realistic SLAs** - Based on team capacity
2. **Use Categories** - For better routing and reporting
3. **Internal Notes** - For team communication
4. **Regular Updates** - Keep customers informed
5. **Monitor Metrics** - Track SLA compliance
6. **Review Escalations** - Identify systemic issues
7. **Customer Feedback** - Collect satisfaction ratings

## Troubleshooting

### Common Issues

**Tickets not appearing:**
- Check RLS policies
- Verify company_id matches
- Check user permissions

**SLA not calculating:**
- Verify SLA configuration exists
- Check trigger is enabled
- Review migration logs

**Escalation not working:**
- Check escalation rules are active
- Verify escalate_to_user_id is valid
- Check hours_before_escalation threshold

## Future Enhancements

- [ ] Email integration for automatic ticket creation
- [ ] SMS notifications for urgent tickets
- [ ] Customer satisfaction surveys
- [ ] AI-powered ticket routing
- [ ] Knowledge base integration
- [ ] Multi-channel support (chat, social media)
- [ ] Advanced analytics and forecasting

## Related Documentation

- [Support Tickets Quick Start Guide](../../SUPPORT_TICKETS_QUICK_START.md)
- [Customer Management](./customer.ts)
- [Customer Interactions](./interaction.ts)
- [Notification System](./notification.ts)

