# CA Partner Portal

The CA Partner Portal provides Chartered Accountants with a dedicated interface to manage their clients' compliance requirements, review GST returns, and track filing deadlines.

## Features

### Dashboard
- **Summary Cards**: Quick overview of total clients, pending tasks, upcoming deadlines, unread messages, and pending fees
- **Alerts & Notifications**: Real-time alerts for urgent deadlines, correction requests, and new messages
- **Pending Tasks**: List of tasks awaiting CA review
- **Upcoming Deadlines**: Tasks due within the next 7 days

### Client Management
- **Client List**: View all assigned clients with their details
- **Search & Filter**: Find clients by name, email, company, or GSTIN
- **Service Types**: Track which services each client is subscribed to
- **Pending Tasks**: See how many tasks are pending for each client
- **Last Filing Date**: Track when the last return was filed for each client

### Task Management
- **Task List**: View all filing tasks across all clients
- **Tabs**: Quick filters for All, Pending Review, Approved, Filed, and Urgent tasks
- **Search & Filter**: Find tasks by client, return type, period, or status
- **Urgency Indicators**: Visual indicators for overdue and urgent tasks
- **Status Tracking**: Track tasks through their lifecycle (draft → under review → approved → filed)

## Pages

### `/ca-portal/dashboard`
Main dashboard with summary metrics and quick access to important information.

### `/ca-portal/clients`
List of all assigned clients with their details and pending tasks.

### `/ca-portal/tasks`
Comprehensive task management interface with filtering and search capabilities.

## API Endpoints

### `GET /api/ca-portal/dashboard/summary`
Returns dashboard summary metrics:
- Total clients
- Pending tasks
- Upcoming deadlines
- Unread messages
- Pending fees

### `GET /api/ca-portal/clients`
Returns list of all assigned clients with:
- Client details (name, email, phone, company, GSTIN)
- Service types
- Pending tasks count
- Last filing date

### `GET /api/ca-portal/tasks`
Returns list of filing tasks with optional filters:
- `status`: Filter by task status (pending, draft, under_review, approved, filed)
- `return_type`: Filter by return type (GSTR1, GSTR3B, etc.)
- `upcoming`: Show tasks due within N days
- `limit`: Limit number of results

### `GET /api/ca-portal/alerts`
Returns list of alerts and notifications:
- Upcoming deadlines
- Correction requests
- Unread messages
- `limit`: Limit number of results

## Database Schema

The CA portal uses the following tables:

### `ca_partners`
Stores CA partner information including:
- Basic details (name, email, phone)
- Professional details (PAN, membership number, firm name)
- Verification status
- Digital signature certificate details
- Bank details for commission payments

### `client_ca_assignments`
Maps clients to their assigned CA partners:
- Client and CA relationship
- Service types (GST filing, TDS filing, audit, etc.)
- Fee structure
- Assignment status and dates

### `filing_tasks`
Tracks GST returns and compliance tasks:
- Task details (return type, period, financial year)
- Status workflow (draft → under review → approved → filed)
- Dates (due date, submission date, review date, filing date)
- CA comments and correction requests
- Filing details (acknowledgement number, ARN)

### `ca_communications`
Stores messages between clients and CAs:
- Message details (subject, message, attachments)
- Sender information
- Read status
- Priority level

### `ca_performance_metrics`
Tracks CA performance metrics:
- Client counts
- Returns filed (on time, late)
- Average filing time
- Client satisfaction scores
- Revenue metrics

### `ca_fee_invoices`
Tracks invoices for CA services:
- Invoice details (number, date, due date)
- Amounts (subtotal, GST, total)
- Line items
- Payment status

### `ca_document_sharing`
Tracks documents shared between clients and CAs:
- Document details (name, type, URL)
- Sharing details (who shared, when)
- Access control (confidential, expiry)
- View status

## Security

### Row Level Security (RLS)
All tables have RLS policies that ensure:
- CAs can only view their own data and their assigned clients' data
- Clients can only view their own data and their assigned CA's data
- Admins have full access

### Authentication
All API endpoints require authentication and verify:
1. User is logged in
2. User has an active CA partner record
3. User has permission to access the requested data

## Usage

### For CAs

1. **Login**: Use your CA credentials to access the portal
2. **Dashboard**: View your summary metrics and alerts
3. **Review Tasks**: Navigate to Tasks to see pending returns
4. **Review Returns**: Click on a task to review the return details
5. **Add Comments**: Provide feedback or request corrections
6. **Approve**: Approve returns that are ready for filing
7. **File**: File approved returns on the GST portal

### For Clients

Clients can:
- Assign a CA partner from the verified CA directory
- Submit returns for CA review
- View CA comments and correction requests
- Communicate with their CA through the messaging system
- Track filing status and deadlines

## Future Enhancements

- **Digital Signature Integration**: DSC integration for electronic signing
- **Video Call Scheduling**: Schedule video calls with clients
- **Performance Reports**: Detailed performance analytics
- **Mobile App**: Mobile interface for on-the-go access
- **Automated Reminders**: Email/SMS reminders for deadlines
- **Bulk Operations**: Approve or file multiple returns at once

## Requirements

This implementation satisfies:
- **Requirement 6.1**: CA partner database schema
- **Requirement 6.2**: CA partner portal UI
- **Requirement 6.3**: Dashboard with assigned clients, pending returns, and alerts

## Related Files

- Database Schema: `sql/ca_partner_migration.sql`
- Dashboard Page: `app/ca-portal/dashboard/page.tsx`
- Clients Page: `app/ca-portal/clients/page.tsx`
- Tasks Page: `app/ca-portal/tasks/page.tsx`
- API Routes: `app/api/ca-portal/*`
