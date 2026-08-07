# Document Service Documentation

## Overview

The Document Service provides comprehensive document attachment functionality for the ERP system, including file upload, versioning, search, and access control.

## Features

- ✅ File upload to Supabase Storage
- ✅ Document metadata management
- ✅ Document versioning
- ✅ Full-text search
- ✅ Document preview (PDF, images)
- ✅ Access logging and audit trail
- ✅ Soft delete with recycle bin (30-day retention)
- ✅ Storage usage tracking
- ✅ Document categorization
- ✅ Reference linking (attach to orders, invoices, etc.)

## Requirements Fulfilled

- **12.1**: Allow attachment of multiple documents to transactions
- **12.2**: Store documents securely in Supabase Storage
- **12.3**: Support preview for common formats (PDF, images)
- **12.6**: Search documents by name, type, and associated transaction
- **12.6**: Log document access in audit trail
- **12.7**: Soft delete with 30-day recycle bin

## Usage

### Initialize the Service

```typescript
import { createClient } from '@/lib/supabase';
import { DocumentService } from '@/lib/services/document';

const supabase = createClient();
const documentService = new DocumentService(supabase);
```

### Upload a Document

```typescript
const file = // File object from input
const document = await documentService.uploadDocument(
  companyId,
  userId,
  {
    file,
    title: 'Purchase Order #12345',
    description: 'PO for office supplies',
    category: 'invoice',
    tags: ['purchase', 'office-supplies'],
    reference_type: 'purchase_order',
    reference_id: 'po-uuid-here',
  }
);
```

### Upload a New Version

```typescript
const newVersion = await documentService.uploadNewVersion(
  documentId,
  companyId,
  userId,
  newFile,
  'Updated with corrected pricing'
);
```

### Get Download URL

```typescript
const downloadUrl = await documentService.getDownloadUrl(
  documentId,
  userId,
  companyId,
  3600 // Expires in 1 hour
);

// Use the URL to download the file
window.open(downloadUrl, '_blank');
```

### Get Preview URL

```typescript
// Only works for PDF and image files
const previewUrl = await documentService.getPreviewUrl(
  documentId,
  userId,
  companyId
);

// Display in iframe or image tag
<iframe src={previewUrl} />
```

### Search Documents

```typescript
const documents = await documentService.searchDocuments(companyId, {
  search_term: 'invoice',
  category: 'invoice',
  reference_type: 'purchase_order',
  date_from: '2024-01-01',
  date_to: '2024-12-31',
  limit: 50,
  offset: 0,
});
```

### Get Documents by Reference

```typescript
// Get all documents attached to a purchase order
const documents = await documentService.getDocumentsByReference(
  companyId,
  'purchase_order',
  purchaseOrderId
);
```

### Get Document Versions

```typescript
const versions = await documentService.getDocumentVersions(documentId);

versions.forEach(version => {
  console.log(`Version ${version.version}: ${version.file_name}`);
  console.log(`Uploaded by: ${version.uploaded_by} at ${version.created_at}`);
  console.log(`Latest: ${version.is_latest}`);
});
```

### Soft Delete Document

```typescript
// Move to recycle bin (30-day retention)
await documentService.softDeleteDocument(documentId, userId, companyId);
```

### Restore Document

```typescript
const restored = await documentService.restoreDocument(documentId);
```

### Permanently Delete Document

```typescript
// Delete from storage and database
await documentService.permanentlyDeleteDocument(documentId);
```

### Get Deleted Documents

```typescript
const deletedDocs = await documentService.getDeletedDocuments(companyId);
```

### Get Storage Usage

```typescript
const usage = await documentService.getStorageUsage(companyId);

console.log(`Total documents: ${usage.total_documents}`);
console.log(`Total size: ${usage.total_size_gb} GB`);
console.log(`Active: ${usage.active_documents}`);
console.log(`Deleted: ${usage.deleted_documents}`);
```

### Get Access Logs

```typescript
const logs = await documentService.getAccessLogs(documentId, 50);

logs.forEach(log => {
  console.log(`${log.access_type} by ${log.user_id} at ${log.accessed_at}`);
});
```

### Update Document Metadata

```typescript
const updated = await documentService.updateMetadata(documentId, {
  title: 'Updated Title',
  description: 'Updated description',
  category: 'contract',
  tags: ['legal', 'important'],
});
```

## Document Categories

### Initialize Category Service

```typescript
import { DocumentCategoryService } from '@/lib/services/document';

const categoryService = new DocumentCategoryService(supabase);
```

### Get Categories

```typescript
const categories = await categoryService.getCategoriesByCompany(companyId);
```

### Create Default Categories

```typescript
// Automatically creates standard categories for a new company
const categories = await categoryService.createDefaultCategories(companyId);
```

### Create Custom Category

```typescript
const category = await categoryService.create({
  company_id: companyId,
  code: 'custom-category',
  name: 'Custom Category',
  description: 'My custom document category',
  icon: 'Folder',
  color: '#00BCD4',
  is_system_category: false,
});
```

## Utility Functions

### Format File Size

```typescript
import { DocumentService } from '@/lib/services/document';

const formatted = DocumentService.formatFileSize(1024 * 1024 * 5); // "5 MB"
```

### Get File Icon

```typescript
const icon = DocumentService.getFileIcon('application/pdf'); // "PictureAsPdf"
const icon = DocumentService.getFileIcon('image/jpeg'); // "Image"
```

## File Type Support

### Allowed File Types

- **Documents**: PDF, Word (.doc, .docx), Excel (.xls, .xlsx), PowerPoint (.ppt, .pptx), Text, CSV
- **Images**: JPEG, PNG, GIF, WebP, SVG
- **Archives**: ZIP, RAR

### Maximum File Size

- 50 MB per file

### Preview Support

- PDF files
- Image files (JPEG, PNG, GIF, WebP)

## Access Control

### Access Levels

- **company**: All users in the company can access
- **department**: Only users in specific department can access
- **user**: Only specific users can access

### Example with Access Control

```typescript
const document = await documentService.uploadDocument(
  companyId,
  userId,
  {
    file,
    title: 'Confidential Report',
    access_level: 'user',
    allowed_user_ids: ['user-1-id', 'user-2-id'],
    is_public: false,
  }
);
```

## Database Schema

### document_attachments Table

```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key)
- file_name: VARCHAR(255)
- file_size: BIGINT (bytes)
- file_type: VARCHAR(100) (MIME type)
- file_extension: VARCHAR(10)
- storage_path: TEXT
- storage_bucket: VARCHAR(100)
- title: VARCHAR(255)
- description: TEXT
- category: VARCHAR(100)
- tags: TEXT[]
- reference_type: VARCHAR(100)
- reference_id: UUID
- version: INTEGER
- parent_document_id: UUID
- is_latest_version: BOOLEAN
- status: VARCHAR(50) ('active', 'archived', 'deleted')
- deleted_at: TIMESTAMP
- permanent_delete_at: TIMESTAMP
- is_public: BOOLEAN
- access_level: VARCHAR(50)
- allowed_user_ids: UUID[]
- uploaded_by: UUID
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

### document_access_logs Table

```sql
- id: UUID (Primary Key)
- document_id: UUID (Foreign Key)
- user_id: UUID (Foreign Key)
- company_id: UUID (Foreign Key)
- access_type: VARCHAR(50) ('view', 'download', 'preview', 'delete', 'update')
- ip_address: INET
- user_agent: TEXT
- accessed_at: TIMESTAMP
```

### document_categories Table

```sql
- id: UUID (Primary Key)
- company_id: UUID (Foreign Key)
- code: VARCHAR(50)
- name: VARCHAR(100)
- description: TEXT
- icon: VARCHAR(50)
- color: VARCHAR(20)
- is_system_category: BOOLEAN
- is_active: BOOLEAN
- created_at: TIMESTAMP
- updated_at: TIMESTAMP
```

## Storage Structure

Documents are stored in Supabase Storage with the following path structure:

```
documents/
  └── {company_id}/
      └── {timestamp}-{random}.{extension}
```

Example: `documents/abc-123/1699564800000-x7k2p9.pdf`

## Versioning

When a new version is uploaded:

1. The new document is created with `parent_document_id` pointing to the original
2. All previous versions have `is_latest_version` set to `false`
3. The new version has `is_latest_version` set to `true`
4. Version number is automatically incremented

## Soft Delete & Recycle Bin

When a document is deleted:

1. Status is changed to 'deleted'
2. `deleted_at` is set to current timestamp
3. `permanent_delete_at` is set to 30 days from now
4. Document remains in database and storage for 30 days
5. After 30 days, a cleanup job can permanently delete it

## Error Handling

All methods throw `ApiError` with appropriate error codes:

- `VALIDATION_ERROR`: Invalid file type, size, or parameters
- `NOT_FOUND`: Document not found
- `DATABASE_ERROR`: Database operation failed
- `EXTERNAL_SERVICE_ERROR`: Storage operation failed
- `INTERNAL_ERROR`: Unexpected error

Example error handling:

```typescript
try {
  const document = await documentService.uploadDocument(...);
} catch (error) {
  if (error instanceof ApiError) {
    console.error(`Error ${error.code}: ${error.message}`);
  }
}
```

## Best Practices

1. **Always log access**: The service automatically logs access, but ensure you pass correct user and company IDs
2. **Use categories**: Organize documents with categories for better searchability
3. **Add tags**: Use tags for flexible categorization
4. **Link to references**: Always link documents to their related entities (orders, invoices, etc.)
5. **Use versioning**: Instead of replacing documents, create new versions
6. **Clean up deleted documents**: Implement a scheduled job to permanently delete old documents
7. **Monitor storage usage**: Regularly check storage usage and alert when approaching limits
8. **Validate before upload**: The service validates files, but you can add additional validation in your UI

## Integration Examples

### Attach Document to Purchase Order

```typescript
// In purchase order form
const handleFileUpload = async (file: File) => {
  const document = await documentService.uploadDocument(
    companyId,
    userId,
    {
      file,
      title: `PO ${poNumber} - ${file.name}`,
      category: 'invoice',
      reference_type: 'purchase_order',
      reference_id: purchaseOrderId,
    }
  );
  
  // Refresh document list
  loadDocuments();
};
```

### Display Documents in a Component

```typescript
const DocumentList = ({ referenceType, referenceId }) => {
  const [documents, setDocuments] = useState([]);
  
  useEffect(() => {
    const loadDocs = async () => {
      const docs = await documentService.getDocumentsByReference(
        companyId,
        referenceType,
        referenceId
      );
      setDocuments(docs);
    };
    loadDocs();
  }, [referenceType, referenceId]);
  
  return (
    <List>
      {documents.map(doc => (
        <ListItem key={doc.id}>
          <ListItemIcon>
            <Icon>{DocumentService.getFileIcon(doc.file_type)}</Icon>
          </ListItemIcon>
          <ListItemText
            primary={doc.title || doc.file_name}
            secondary={DocumentService.formatFileSize(doc.file_size)}
          />
          <IconButton onClick={() => handleDownload(doc.id)}>
            <DownloadIcon />
          </IconButton>
        </ListItem>
      ))}
    </List>
  );
};
```

## Migration

Run the migration script to create the necessary tables:

```bash
# Apply the migration
psql -h your-db-host -U your-user -d your-db -f sql/document_management_migration.sql
```

Or use Supabase CLI:

```bash
supabase db push
```

## Testing

```typescript
import { DocumentService } from '@/lib/services/document';

describe('DocumentService', () => {
  it('should upload a document', async () => {
    const file = new File(['content'], 'test.pdf', { type: 'application/pdf' });
    const document = await documentService.uploadDocument(
      companyId,
      userId,
      { file, title: 'Test Document' }
    );
    
    expect(document.file_name).toBe('test.pdf');
    expect(document.status).toBe('active');
  });
  
  it('should create a new version', async () => {
    const newFile = new File(['new content'], 'test-v2.pdf', { type: 'application/pdf' });
    const newVersion = await documentService.uploadNewVersion(
      documentId,
      companyId,
      userId,
      newFile
    );
    
    expect(newVersion.version).toBe(2);
    expect(newVersion.parent_document_id).toBe(documentId);
  });
});
```

## Support

For issues or questions, refer to:
- Requirements: Section 12 in requirements.md
- Design: Document Management section in design.md
- Tasks: Task 61 in tasks.md
