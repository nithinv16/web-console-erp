# Document Categories & Tags - Quick Start Guide

## Overview

The Document Categories & Tags module provides comprehensive document organization and expiry tracking capabilities for the ERP system. This module allows users to categorize documents, apply tags for better organization, use templates for quick document creation, and track document expiry dates.

**Task:** 62 - Document Categories & Tags  
**Requirements:** 12.4

## Features Implemented

### 1. Document Categorization
- Predefined and custom document categories
- Visual category identification with icons and colors
- System and user-defined categories
- Category-based document filtering

### 2. Document Tagging System
- Reusable tags for flexible document organization
- Tag usage tracking
- Popular tags identification
- Color-coded tags for visual identification
- Tag-based search and filtering

### 3. Document Templates
- Template creation and management
- Quick document creation from templates
- Template field configuration
- Category-based template organization
- Template activation/deactivation

### 4. Document Expiry Tracking
- Expiry date assignment to documents
- Automatic expiry alerts (7, 30 days)
- Expired documents tracking
- Expiry reminder system
- Expiry date extension
- Expiry statistics and reporting

## Database Schema

### New Tables

#### document_tags
```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key to companies)
- name: VARCHAR(100) - Tag name
- color: VARCHAR(20) - Hex color code
- description: TEXT
- usage_count: INTEGER - Number of documents using this tag
- created_at, updated_at: TIMESTAMP
```

#### document_templates
```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key to companies)
- name: VARCHAR(255) - Template name
- description: TEXT
- category: VARCHAR(100)
- file_name, file_size, file_type: File information
- storage_path, storage_bucket: Storage location
- template_fields: JSONB - Template configuration
- is_active: BOOLEAN
- created_by: UUID (Foreign Key to profiles)
- created_at, updated_at: TIMESTAMP
```

### Enhanced Tables

#### document_attachments (Added columns)
```sql
- expiry_date: DATE - Document expiry date
- expiry_reminder_sent: BOOLEAN - Reminder flag
```

## Services

### DocumentTagService
Location: `lib/services/document-tags.ts`

**Key Methods:**
- `getTagsByCompany(companyId)` - Get all tags for a company
- `getPopularTags(companyId, limit)` - Get most used tags
- `createTag(companyId, name, color, description)` - Create new tag
- `updateTag(tagId, updates)` - Update tag details
- `deleteTag(tagId)` - Delete a tag
- `searchTags(companyId, searchTerm)` - Search tags by name
- `createDefaultTags(companyId)` - Create default tags for new company
- `getTagStatistics(companyId)` - Get tag usage statistics

### DocumentTemplateService
Location: `lib/services/document-templates.ts`

**Key Methods:**
- `getTemplatesByCompany(companyId)` - Get all templates
- `getTemplatesByCategory(companyId, category)` - Get templates by category
- `uploadTemplate(companyId, userId, file, name, ...)` - Upload new template
- `updateTemplate(templateId, updates)` - Update template metadata
- `deleteTemplate(templateId)` - Delete template
- `getTemplateUrl(templateId)` - Get template download URL
- `createDocumentFromTemplate(templateId, userId, title, ...)` - Create document from template
- `deactivateTemplate(templateId)` - Deactivate template
- `activateTemplate(templateId)` - Activate template
- `searchTemplates(companyId, searchTerm)` - Search templates

### DocumentExpiryService
Location: `lib/services/document-expiry.ts`

**Key Methods:**
- `setExpiryDate(documentId, expiryDate)` - Set expiry date
- `removeExpiryDate(documentId)` - Remove expiry date
- `getExpiringDocuments(companyId, daysAhead)` - Get expiring documents
- `getExpiredDocuments(companyId)` - Get expired documents
- `getDocumentsExpiringSoon(companyId)` - Get documents expiring in 7 days
- `getDocumentsExpiringThisMonth(companyId)` - Get documents expiring in 30 days
- `markReminderSent(documentId)` - Mark reminder as sent
- `getDocumentsNeedingReminders(companyId)` - Get documents needing reminders
- `getExpiryStatistics(companyId)` - Get expiry statistics
- `extendExpiryDate(documentId, daysToExtend)` - Extend expiry date
- `getDocumentsGroupedByExpiryStatus(companyId)` - Group documents by expiry status

## User Interface

### Document Settings Page
Location: `app/settings/documents/page.tsx`

**Features:**
- Three tabs: Categories, Tags, Templates
- Category management with visual customization
- Tag creation and editing with color selection
- Template upload and management
- System vs. custom category distinction
- Tag usage statistics display

**Access:** Settings → Documents

### Expiring Documents Page
Location: `app/documents/expiring/page.tsx`

**Features:**
- Three tabs: Expired, Expiring Soon (7 days), This Month (30 days)
- Summary cards showing counts
- Color-coded expiry status chips
- Quick actions: View, Edit expiry date
- Expiry date extension
- Reference tracking

**Access:** Documents → Expiring Documents

## Usage Examples

### 1. Create a New Tag

```typescript
import { DocumentTagService } from '@/lib/services/document-tags';

const tagService = new DocumentTagService(supabase);

// Create a new tag
const tag = await tagService.createTag(
  companyId,
  'Confidential',
  '#9C27B0',
  'Sensitive documents requiring special handling'
);
```

### 2. Upload a Document Template

```typescript
import { DocumentTemplateService } from '@/lib/services/document-templates';

const templateService = new DocumentTemplateService(supabase);

// Upload a template
const template = await templateService.uploadTemplate(
  companyId,
  userId,
  file,
  'Invoice Template',
  'Standard invoice format',
  'invoice',
  {
    fields: ['customer_name', 'invoice_number', 'date', 'amount']
  }
);
```

### 3. Set Document Expiry Date

```typescript
import { DocumentExpiryService } from '@/lib/services/document-expiry';

const expiryService = new DocumentExpiryService(supabase);

// Set expiry date
await expiryService.setExpiryDate(
  documentId,
  '2024-12-31'
);

// Get expiring documents
const expiring = await expiryService.getDocumentsExpiringSoon(companyId);
```

### 4. Create Document from Template

```typescript
import { DocumentTemplateService } from '@/lib/services/document-templates';

const templateService = new DocumentTemplateService(supabase);

// Create document from template
const documentId = await templateService.createDocumentFromTemplate(
  templateId,
  userId,
  'Customer Invoice #12345',
  'invoice',
  invoiceId
);
```

### 5. Get Popular Tags

```typescript
import { DocumentTagService } from '@/lib/services/document-tags';

const tagService = new DocumentTagService(supabase);

// Get top 10 most used tags
const popularTags = await tagService.getPopularTags(companyId, 10);

// Get tag statistics
const stats = await tagService.getTagStatistics(companyId);
console.log(`Total tags: ${stats.total_tags}`);
console.log(`Most used: ${stats.most_used_tag?.name} (${stats.most_used_tag?.usage_count} times)`);
```

## Database Functions

### get_expiring_documents
Returns documents expiring within specified days.

```sql
SELECT * FROM get_expiring_documents(
  'company-uuid',
  30  -- days ahead
);
```

### get_expired_documents
Returns all expired documents for a company.

```sql
SELECT * FROM get_expired_documents('company-uuid');
```

### get_popular_tags
Returns most used tags for a company.

```sql
SELECT * FROM get_popular_tags(
  'company-uuid',
  20  -- limit
);
```

### create_document_from_template
Creates a new document based on a template.

```sql
SELECT create_document_from_template(
  'template-uuid',
  'user-uuid',
  'Document Title',
  'reference_type',
  'reference-uuid'
);
```

## Default Data

### Default Categories
When a company is created, the following categories are automatically created:
- Invoices (Green)
- Contracts (Blue)
- Receipts (Orange)
- Reports (Purple)
- Certificates (Red)
- Other (Gray)

### Default Tags
When a company is created, the following tags are automatically created:
- Important (Red)
- Urgent (Orange)
- Confidential (Purple)
- Legal (Blue)
- Financial (Green)
- HR (Cyan)

## Automated Processes

### Tag Usage Tracking
- Automatically updates tag usage count when documents are created/updated/deleted
- Triggered by database trigger on document_attachments table

### Expiry Reminders
Documents needing reminders can be retrieved using:
```typescript
const needingReminders = await expiryService.getDocumentsNeedingReminders(companyId);
```

These can be processed by a scheduled job to send notifications.

## Best Practices

### Categories
1. Use system categories for standard document types
2. Create custom categories for industry-specific needs
3. Use consistent color schemes for related categories
4. Keep category names short and descriptive

### Tags
1. Use tags for cross-cutting concerns (Important, Urgent, etc.)
2. Limit the number of tags per document (3-5 recommended)
3. Regularly review and consolidate similar tags
4. Use descriptive tag names

### Templates
1. Create templates for frequently used document formats
2. Define template fields for variable content
3. Keep templates up-to-date with current requirements
4. Organize templates by category

### Expiry Tracking
1. Set expiry dates for time-sensitive documents (licenses, certificates, contracts)
2. Review expiring documents regularly
3. Set up automated reminders for critical documents
4. Extend expiry dates when documents are renewed

## Integration Points

### With Document Management
- Categories and tags are used in document search and filtering
- Templates provide quick document creation
- Expiry tracking enhances document lifecycle management

### With Notifications
- Expiry reminders can trigger email/SMS notifications
- Tag-based notifications for important documents
- Category-based notification routing

### With Reporting
- Document statistics by category
- Tag usage analytics
- Expiry compliance reports
- Template usage tracking

## Security

### Row Level Security (RLS)
- All tables have RLS enabled
- Users can only access data from their company
- Template management requires 'documents.manage' permission
- Tag and category management available to all company users

### Access Control
- Document categories: Company-level access
- Document tags: Company-level access
- Document templates: View (all users), Manage (admins only)
- Expiry tracking: Company-level access

## Performance Considerations

### Indexes
- Indexed on company_id for all tables
- Tag name indexed for quick search
- Expiry date indexed for efficient queries
- Usage count indexed for popular tags

### Caching
- Cache popular tags for quick access
- Cache category list per company
- Cache template list per company

## Troubleshooting

### Tags not updating usage count
- Check if trigger `trigger_update_tag_usage` is enabled
- Verify document_attachments table has proper tags array

### Templates not appearing
- Check if template is marked as active
- Verify user has access to company
- Check storage bucket permissions

### Expiry dates not showing
- Verify expiry_date column exists in document_attachments
- Check date format (YYYY-MM-DD)
- Ensure document status is 'active'

## Migration

To apply the database migration:

```bash
# Using Supabase CLI
supabase db push

# Or apply the SQL file directly
psql -h your-host -U your-user -d your-db -f sql/document_categories_tags_migration.sql
```

## Testing

### Test Tag Creation
```typescript
const tag = await tagService.createTag(companyId, 'Test Tag', '#FF0000');
expect(tag.name).toBe('Test Tag');
expect(tag.usage_count).toBe(0);
```

### Test Expiry Tracking
```typescript
await expiryService.setExpiryDate(documentId, '2024-12-31');
const expiring = await expiryService.getExpiringDocuments(companyId, 365);
expect(expiring.length).toBeGreaterThan(0);
```

### Test Template Creation
```typescript
const template = await templateService.uploadTemplate(
  companyId, userId, file, 'Test Template'
);
expect(template.is_active).toBe(true);
```

## Future Enhancements

1. **AI-powered Tag Suggestions**: Automatically suggest tags based on document content
2. **Template Variables**: Advanced template field replacement
3. **Bulk Expiry Updates**: Update expiry dates for multiple documents
4. **Category Hierarchies**: Support for nested categories
5. **Tag Synonyms**: Link related tags together
6. **Template Versioning**: Track template changes over time
7. **Expiry Workflows**: Automated actions when documents expire

## Support

For issues or questions:
1. Check the troubleshooting section
2. Review the database migration logs
3. Verify RLS policies are correctly applied
4. Check service method implementations

## Completion Summary

✅ Document categorization implemented  
✅ Tagging system with usage tracking  
✅ Document templates with creation workflow  
✅ Document expiry tracking and alerts  
✅ UI for managing categories, tags, and templates  
✅ UI for viewing expiring/expired documents  
✅ Database migration with all tables and functions  
✅ Comprehensive service layer  
✅ Default data creation  
✅ RLS policies for security  

**Status:** Task 62 Complete
