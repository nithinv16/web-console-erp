# Customer Interactions - Quick Start Guide

## Overview

The Customer Interactions module enables tracking of all customer communications including calls, emails, meetings, and notes. This guide will help you get started quickly.

## Prerequisites

- Customer Management module set up
- Database migration completed
- User authentication configured

## Installation

### 1. Run Database Migration

```bash
# Apply the customer interactions migration
psql -h your-supabase-host -U postgres -d postgres -f sql/customer_interactions_migration.sql
```

Or use the Supabase SQL Editor to run the contents of `sql/customer_interactions_migration.sql`.

### 2. Verify Tables

Check that the following table was created:
- `customer_interactions`

### 3. Test RLS Policies

Ensure Row Level Security policies are working:

```sql
-- Should return interactions for your company's customers only
SELECT * FROM customer_interactions LIMIT 10;
```

## Quick Usage

### 1. Log a Phone Call

```typescript
import { interactionService } from '@/lib/services/interaction';

await interactionService.logCall({
  customer_id: 'customer-uuid',
  subject: 'Product Inquiry',
  description: 'Customer asked about bulk pricing',
  interaction_date: new Date().toISOString(),
  duration_minutes: 15,
  call_direction: 'inbound',
  call_status: 'completed',
  outcome: 'Sent pricing sheet',
  follow_up_required: true,
  follow_up_date: '2024-12-20',
  created_by: 'user-uuid'
});
```

### 2. Log an Email

```typescript
await interactionService.logEmail({
  customer_id: 'customer-uuid',
  subject: 'Product Catalog',
  description: 'Sent updated 2024 catalog',
  interaction_date: new Date().toISOString(),
  email_from: 'sales@company.com',
  email_to: ['customer@example.com'],
  email_cc: ['manager@company.com'],
  created_by: 'user-uuid'
});
```

### 3. Schedule a Meeting

```typescript
await interactionService.scheduleMeeting({
  customer_id: 'customer-uuid',
  subject: 'Product Demo',
  description: 'Demonstrate new inventory features',
  interaction_date: '2024-12-15T14:00:00',
  duration_minutes: 60,
  meeting_location: 'Conference Room A',
  meeting_link: 'https://zoom.us/j/123456789',
  attendees: ['John Doe', 'Jane Smith'],
  created_by: 'user-uuid'
});
```

### 4. Add a Note

```typescript
await interactionService.addNote({
  customer_id: 'customer-uuid',
  subject: 'Customer Feedback',
  description: 'Customer mentioned interest in new product line',
  interaction_date: new Date().toISOString(),
  created_by: 'user-uuid'
});
```

### 5. View Customer Timeline

```tsx
import InteractionLog from '@/components/crm/InteractionLog';

<InteractionLog
  customerId={customerId}
  customerName="ABC Corporation"
  onInteractionAdded={() => console.log('New interaction added')}
/>
```

### 6. Check Follow-ups

```typescript
// Get upcoming follow-ups (next 7 days)
const upcoming = await interactionService.getUpcomingFollowUps(companyId, 7);

// Get overdue follow-ups
const overdue = await interactionService.getOverdueFollowUps(companyId);

console.log(`Upcoming: ${upcoming.length}, Overdue: ${overdue.length}`);
```

### 7. Get Interaction Statistics

```typescript
const stats = await interactionService.getInteractionStats(customerId);

console.log(`Total interactions: ${stats.total_interactions}`);
console.log(`Calls: ${stats.calls}, Emails: ${stats.emails}`);
console.log(`Last contact: ${stats.last_interaction_date}`);
console.log(`Next follow-up: ${stats.next_follow_up_date}`);
```

## UI Components

### Interactions Page

Access the main interactions page:
```
/crm/interactions
```

Features:
- View all interactions across customers
- Filter by type, date range, search
- See interaction statistics
- Monitor upcoming and overdue follow-ups

### Customer Timeline Component

Add to customer detail pages:

```tsx
import InteractionLog from '@/components/crm/InteractionLog';

export default function CustomerDetailPage({ params }) {
  return (
    <div>
      <h1>Customer Details</h1>
      
      {/* Other customer info */}
      
      <h2>Interaction Timeline</h2>
      <InteractionLog
        customerId={params.id}
        customerName={customer.name}
      />
    </div>
  );
}
```

## Common Workflows

### Workflow 1: Sales Call Follow-up

1. Log the initial call
2. Set follow_up_required = true
3. Set follow_up_date
4. System shows in upcoming follow-ups
5. Complete follow-up and log outcome

### Workflow 2: Email Campaign Tracking

1. Send email to customer
2. Log email interaction
3. Track customer response
4. Log response as new interaction
5. Schedule meeting if interested

### Workflow 3: Meeting Management

1. Schedule meeting with customer
2. Add meeting link and attendees
3. Meeting appears in timeline
4. After meeting, update with outcome
5. Set follow-up actions if needed

### Workflow 4: Customer Engagement Monitoring

1. View customer timeline
2. Check interaction statistics
3. Identify inactive customers
4. Plan re-engagement activities
5. Track engagement improvements

## Database Functions

### Get Customer Stats

```sql
SELECT * FROM get_customer_interaction_stats('customer-uuid');
```

Returns:
- total_interactions
- calls, emails, meetings, notes counts
- last_interaction_date
- next_follow_up_date

### Get Upcoming Follow-ups

```sql
SELECT * FROM get_upcoming_follow_ups('company-uuid', 7);
```

Returns interactions requiring follow-up in next 7 days.

### Get Overdue Follow-ups

```sql
SELECT * FROM get_overdue_follow_ups('company-uuid');
```

Returns interactions with past-due follow-up dates.

## API Endpoints

If you've set up REST API endpoints:

```bash
# Get interactions
GET /api/v1/interactions?customer_id=uuid&type=call

# Create interaction
POST /api/v1/interactions
{
  "customer_id": "uuid",
  "interaction_type": "call",
  "subject": "Product Inquiry",
  ...
}

# Update interaction
PUT /api/v1/interactions/:id
{
  "outcome": "Customer agreed to demo",
  "follow_up_required": true
}

# Delete interaction
DELETE /api/v1/interactions/:id
```

## Best Practices

### 1. Timely Logging
- Log interactions immediately after they occur
- Don't wait until end of day
- Capture details while fresh

### 2. Meaningful Subjects
- Use clear, descriptive subjects
- Include key topics discussed
- Make it searchable

### 3. Detailed Descriptions
- Record important points
- Note customer concerns
- Document commitments made

### 4. Follow-up Discipline
- Always set follow-up dates
- Review follow-ups daily
- Complete follow-ups on time
- Update outcomes

### 5. Consistent Categorization
- Use correct interaction types
- Fill in type-specific fields
- Tag appropriately

## Troubleshooting

### Issue: Can't see interactions

**Solution:**
- Verify you have access to the customer's company
- Check RLS policies are enabled
- Ensure customer_id is correct

### Issue: Follow-ups not appearing

**Solution:**
- Verify follow_up_required = true
- Check follow_up_date is set correctly
- Ensure date format is correct (YYYY-MM-DD)

### Issue: Can't create interaction

**Solution:**
- Check all required fields are provided
- Verify customer exists
- Ensure you're authenticated
- Check created_by matches your user ID

### Issue: Email addresses not saving

**Solution:**
- Use array format: ['email1@example.com', 'email2@example.com']
- Validate email format
- Check for special characters

## Performance Tips

1. **Pagination**: Load interactions in batches (50-100 at a time)
2. **Indexing**: Database indexes are already optimized
3. **Caching**: Cache recent interactions for quick access
4. **Filtering**: Use filters to reduce data load

## Security Notes

- All interactions are protected by RLS
- Users can only see interactions for their company's customers
- Users can only edit/delete their own interactions
- Audit trail maintained automatically

## Integration Examples

### With Customer Detail Page

```tsx
// app/sales/customers/[id]/page.tsx
import InteractionLog from '@/components/crm/InteractionLog';

export default function CustomerPage({ params }) {
  return (
    <Container>
      <CustomerInfo customerId={params.id} />
      <InteractionLog customerId={params.id} />
    </Container>
  );
}
```

### With Dashboard

```tsx
// Show recent interactions on dashboard
const recentInteractions = await interactionService.getInteractions(
  companyId,
  { date_from: sevenDaysAgo },
  10
);
```

### With Notifications

```tsx
// Check for overdue follow-ups
const overdue = await interactionService.getOverdueFollowUps(companyId);
if (overdue.length > 0) {
  showNotification(`You have ${overdue.length} overdue follow-ups`);
}
```

## Next Steps

1. ✅ Set up database tables
2. ✅ Test interaction logging
3. ✅ Add InteractionLog to customer pages
4. ✅ Configure follow-up alerts
5. ⬜ Integrate with email client
6. ⬜ Set up calendar sync
7. ⬜ Configure phone system integration
8. ⬜ Train team on usage

## Support

For issues or questions:
1. Check the detailed README: `lib/services/CUSTOMER_INTERACTIONS_README.md`
2. Review the migration file: `sql/customer_interactions_migration.sql`
3. Examine the service code: `lib/services/interaction.ts`
4. Test with the component: `components/crm/InteractionLog.tsx`

## Requirements Fulfilled

✅ **Requirement 7.2**: Log sales activities in customer timeline  
✅ **Requirement 7.6**: Log emails, calls, and meetings in customer history

---

**Module Status**: ✅ Complete and Ready for Use

**Last Updated**: December 2024
