# Customer Interactions Module

## Overview

The Customer Interactions module provides comprehensive tracking and management of all customer communications including calls, emails, meetings, and notes. This module fulfills Requirements 7.2 and 7.6 by enabling sales teams to log activities, maintain customer timelines, and manage follow-ups effectively.

## Features

### 1. Interaction Types

- **Calls**: Log inbound/outbound calls with duration, status, and outcome
- **Emails**: Track email communications with from/to/cc fields
- **Meetings**: Schedule and record meetings with location, link, and attendees
- **Notes**: Add general notes and observations about customers

### 2. Timeline View

- Chronological display of all customer interactions
- Visual indicators for interaction types
- Quick access to interaction details
- Filter by type, date range, and search

### 3. Follow-up Management

- Mark interactions requiring follow-up
- Set follow-up dates
- Track upcoming and overdue follow-ups
- Automated alerts for pending follow-ups

### 4. Email Integration

- Log email communications
- Track recipients and CC'd parties
- Link emails to customer records
- Search email content

### 5. Call Logging

- Record call direction (inbound/outbound)
- Track call status (completed/missed/voicemail)
- Log call duration and outcome
- Quick call logging interface

### 6. Meeting Scheduler

- Schedule customer meetings
- Add meeting location or virtual link
- Track attendees
- Set meeting duration
- Automatic calendar integration ready

## Database Schema

### customer_interactions Table

```sql
CREATE TABLE customer_interactions (
    id UUID PRIMARY KEY,
    customer_id UUID REFERENCES customers(id),
    interaction_type VARCHAR(20), -- call, email, meeting, note
    subject VARCHAR(255),
    description TEXT,
    interaction_date TIMESTAMP,
    
    -- Call fields
    duration_minutes INTEGER,
    call_direction VARCHAR(10), -- inbound, outbound
    call_status VARCHAR(20), -- completed, missed, voicemail
    
    -- Email fields
    email_from VARCHAR(255),
    email_to TEXT[],
    email_cc TEXT[],
    
    -- Meeting fields
    meeting_location VARCHAR(255),
    meeting_link VARCHAR(500),
    attendees TEXT[],
    
    -- Follow-up
    outcome TEXT,
    follow_up_required BOOLEAN,
    follow_up_date DATE,
    
    created_by UUID,
    created_at TIMESTAMP,
    updated_at TIMESTAMP
);
```

## API Reference

### InteractionService

#### Methods

##### getInteractions(companyId, filters?, limit?)
Get all interactions with optional filtering.

```typescript
const interactions = await interactionService.getInteractions(
  companyId,
  {
    customer_id: 'uuid',
    interaction_type: 'call',
    date_from: '2024-01-01',
    date_to: '2024-12-31',
    search: 'product demo'
  },
  100
);
```

##### getCustomerTimeline(customerId, limit?)
Get interaction timeline for a specific customer.

```typescript
const timeline = await interactionService.getCustomerTimeline(customerId, 50);
```

##### logCall(request)
Log a phone call interaction.

```typescript
await interactionService.logCall({
  customer_id: 'uuid',
  subject: 'Product Inquiry',
  description: 'Customer asked about pricing',
  interaction_date: new Date().toISOString(),
  duration_minutes: 15,
  call_direction: 'inbound',
  call_status: 'completed',
  outcome: 'Sent pricing information',
  follow_up_required: true,
  follow_up_date: '2024-12-20',
  created_by: userId
});
```

##### logEmail(request)
Log an email interaction.

```typescript
await interactionService.logEmail({
  customer_id: 'uuid',
  subject: 'Product Catalog',
  description: 'Sent updated product catalog',
  interaction_date: new Date().toISOString(),
  email_from: 'sales@company.com',
  email_to: ['customer@example.com'],
  email_cc: ['manager@company.com'],
  created_by: userId
});
```

##### scheduleMeeting(request)
Schedule a customer meeting.

```typescript
await interactionService.scheduleMeeting({
  customer_id: 'uuid',
  subject: 'Product Demo',
  description: 'Demonstrate new features',
  interaction_date: '2024-12-15T14:00:00',
  duration_minutes: 60,
  meeting_location: 'Conference Room A',
  meeting_link: 'https://zoom.us/j/123456789',
  attendees: ['John Doe', 'Jane Smith'],
  created_by: userId
});
```

##### addNote(request)
Add a general note about a customer.

```typescript
await interactionService.addNote({
  customer_id: 'uuid',
  subject: 'Customer Feedback',
  description: 'Customer expressed interest in bulk pricing',
  interaction_date: new Date().toISOString(),
  created_by: userId
});
```

##### getInteractionStats(customerId)
Get interaction statistics for a customer.

```typescript
const stats = await interactionService.getInteractionStats(customerId);
// Returns: { total_interactions, calls, emails, meetings, notes, last_interaction_date, next_follow_up_date }
```

##### getUpcomingFollowUps(companyId, daysAhead?)
Get upcoming follow-ups within specified days.

```typescript
const upcoming = await interactionService.getUpcomingFollowUps(companyId, 7);
```

##### getOverdueFollowUps(companyId)
Get overdue follow-ups.

```typescript
const overdue = await interactionService.getOverdueFollowUps(companyId);
```

## Components

### InteractionLog

Timeline component for displaying customer interactions.

```tsx
import InteractionLog from '@/components/crm/InteractionLog';

<InteractionLog
  customerId={customerId}
  customerName={customerName}
  onInteractionAdded={() => console.log('Interaction added')}
/>
```

**Features:**
- Display interaction timeline
- Add new interactions (call, email, meeting, note)
- Edit and delete interactions
- Visual indicators for interaction types
- Follow-up badges
- Call status indicators

## Usage Examples

### 1. Display Customer Timeline

```tsx
'use client';

import { useState, useEffect } from 'react';
import InteractionLog from '@/components/crm/InteractionLog';
import { interactionService } from '@/lib/services/interaction';

export default function CustomerDetailPage({ customerId }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    loadStats();
  }, [customerId]);

  const loadStats = async () => {
    const data = await interactionService.getInteractionStats(customerId);
    setStats(data);
  };

  return (
    <div>
      <h1>Customer Interactions</h1>
      {stats && (
        <div>
          <p>Total: {stats.total_interactions}</p>
          <p>Last Contact: {stats.last_interaction_date}</p>
        </div>
      )}
      <InteractionLog customerId={customerId} />
    </div>
  );
}
```

### 2. Log Call from CRM

```typescript
import { interactionService } from '@/lib/services/interaction';

async function handleCallCompleted(customerId: string, callData: any) {
  await interactionService.logCall({
    customer_id: customerId,
    subject: callData.subject,
    description: callData.notes,
    interaction_date: new Date().toISOString(),
    duration_minutes: callData.duration,
    call_direction: 'outbound',
    call_status: 'completed',
    outcome: callData.outcome,
    follow_up_required: callData.needsFollowUp,
    follow_up_date: callData.followUpDate,
    created_by: currentUserId
  });
}
```

### 3. Track Email Communications

```typescript
import { interactionService } from '@/lib/services/interaction';

async function logEmailSent(customerId: string, emailData: any) {
  await interactionService.logEmail({
    customer_id: customerId,
    subject: emailData.subject,
    description: emailData.body,
    interaction_date: new Date().toISOString(),
    email_from: emailData.from,
    email_to: emailData.to,
    email_cc: emailData.cc,
    created_by: currentUserId
  });
}
```

### 4. Schedule Meeting

```typescript
import { interactionService } from '@/lib/services/interaction';

async function scheduleMeeting(customerId: string, meetingData: any) {
  await interactionService.scheduleMeeting({
    customer_id: customerId,
    subject: meetingData.title,
    description: meetingData.agenda,
    interaction_date: meetingData.startTime,
    duration_minutes: meetingData.duration,
    meeting_location: meetingData.location,
    meeting_link: meetingData.virtualLink,
    attendees: meetingData.attendees,
    created_by: currentUserId
  });
}
```

### 5. Monitor Follow-ups

```typescript
import { interactionService } from '@/lib/services/interaction';

async function checkFollowUps(companyId: string) {
  // Get upcoming follow-ups
  const upcoming = await interactionService.getUpcomingFollowUps(companyId, 7);
  console.log(`${upcoming.length} follow-ups in next 7 days`);

  // Get overdue follow-ups
  const overdue = await interactionService.getOverdueFollowUps(companyId);
  if (overdue.length > 0) {
    console.warn(`${overdue.length} overdue follow-ups!`);
  }
}
```

## Best Practices

### 1. Consistent Logging
- Log all customer communications promptly
- Include relevant details in descriptions
- Set follow-up dates when needed
- Use consistent subject lines

### 2. Follow-up Management
- Review upcoming follow-ups daily
- Address overdue follow-ups immediately
- Update interaction outcomes after follow-ups
- Close follow-up loops

### 3. Email Integration
- Log important email communications
- Include key decision points
- Track email threads
- Link related emails

### 4. Call Logging
- Log calls immediately after completion
- Record key discussion points
- Note customer concerns or requests
- Set follow-up actions

### 5. Meeting Documentation
- Add meeting agendas in description
- List all attendees
- Record meeting outcomes
- Schedule follow-up meetings

## Integration Points

### 1. CRM Integration
- Link interactions to opportunities
- Track sales pipeline activities
- Monitor customer engagement
- Generate activity reports

### 2. Calendar Integration
- Sync meetings with calendar
- Send meeting invitations
- Set reminders for follow-ups
- Block time for scheduled calls

### 3. Email Client Integration
- Auto-log sent emails
- Track email opens/clicks
- Import email threads
- Link email attachments

### 4. Phone System Integration
- Auto-log incoming calls
- Track call duration automatically
- Record call audio (with consent)
- Pop customer info on incoming calls

## Performance Considerations

### 1. Indexing
- Indexes on customer_id and interaction_date
- Composite index for timeline queries
- Index on follow_up_date for alerts

### 2. Pagination
- Limit timeline results (default 50)
- Load more on scroll
- Cache recent interactions

### 3. Real-time Updates
- Use Supabase real-time for live updates
- Refresh timeline after new interactions
- Update stats automatically

## Security

### 1. Row Level Security
- Users can only view interactions for their company's customers
- Users can only edit/delete their own interactions
- Audit trail for all changes

### 2. Data Privacy
- Sensitive information in interactions
- Comply with data retention policies
- Secure email content storage

## Troubleshooting

### Common Issues

1. **Interactions not appearing**
   - Check RLS policies
   - Verify customer_id is correct
   - Ensure user has access to customer's company

2. **Follow-ups not showing**
   - Verify follow_up_required is true
   - Check follow_up_date is set
   - Ensure date is in future for upcoming

3. **Email logging fails**
   - Validate email addresses
   - Check email_to array format
   - Verify field lengths

## Migration

To set up the customer interactions module:

```bash
# Run the migration
psql -h your-db-host -U your-user -d your-db -f sql/customer_interactions_migration.sql
```

## Requirements Fulfilled

- **Requirement 7.2**: Log sales activities in customer timeline ✅
- **Requirement 7.6**: Log emails, calls, and meetings in customer history ✅

## Future Enhancements

1. Email template integration
2. SMS logging support
3. Social media interaction tracking
4. Voice recording storage
5. AI-powered interaction summaries
6. Sentiment analysis
7. Automated follow-up suggestions
8. Integration with marketing automation
