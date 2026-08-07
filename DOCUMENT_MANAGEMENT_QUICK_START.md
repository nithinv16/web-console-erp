# Document Management Quick Start Guide

## Overview

The Document Management system allows you to attach, version, search, and manage documents throughout the ERP system.

## Setup

### 1. Run Database Migration

```bash
# Using Supabase CLI
supabase db push

# Or directly with psql
psql -h your-host -U your-user -d your-db -f sql/document_management_migration.sql
```

### 2. Configure Supabase Storage

1. Go to Supabase Dashboard → Storage
2. Create a new bucket named `documents`
3. Set bucket to **Private** (not public)
4. Configure RLS policies (already included in migration)

### 3. Import the Service

```typescript
import { createClient } from '@/lib/supabase';
import { DocumentService, DocumentCategoryService } from '@/lib/services/document';

const supabase = createClient();
const documentService = new DocumentService(supabase);
const categoryService = new DocumentCategoryService(supabase);
```

## Common Use Cases

### 1. Upload a Document

```typescript
const handleFileUpload = async (file: File) => {
  try {
    const document = await documentService.uploadDocument(
      companyId,
      userId,
      {
        file,
        title: 'Invoice #12345',
        description: 'Monthly service invoice',
        category: 'invoice',
        tags: ['monthly', 'services'],
        reference_type: 'invoice',
        reference_id: invoiceId,
      }
    );
    
    console.log('Document uploaded:', document.id);
  } catch (error) {
    console.error('Upload failed:', error);
  }
};
```

### 2. Display Documents for an Entity

```typescript
const DocumentList = ({ entityType, entityId }) => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    loadDocuments();
  }, [entityType, entityId]);
  
  const loadDocuments = async () => {
    try {
      const docs = await documentService.getDocumentsByReference(
        companyId,
        entityType,
        entityId
      );
      setDocuments(docs);
    } catch (error) {
      console.error('Failed to load documents:', error);
    } finally {
      setLoading(false);
    }
  };
  
  const handleDownload = async (docId: string) => {
    const url = await documentService.getDownloadUrl(
      docId,
      userId,
      companyId
    );
    window.open(url, '_blank');
  };
  
  if (loading) return <CircularProgress />;
  
  return (
    <List>
      {documents.map(doc => (
        <ListItem key={doc.id}>
          <ListItemIcon>
            <Icon>{DocumentService.getFileIcon(doc.file_type)}</Icon>
          </ListItemIcon>
          <ListItemText
            primary={doc.title || doc.file_name}
            secondary={`${DocumentService.formatFileSize(doc.file_size)} • ${new Date(doc.created_at).toLocaleDateString()}`}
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

### 3. File Upload Component

```typescript
const FileUploadButton = ({ onUpload }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  
  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setUploading(true);
    try {
      const document = await documentService.uploadDocument(
        companyId,
        userId,
        { file }
      );
      onUpload(document);
      toast.success('File uploaded successfully');
    } catch (error) {
      toast.error('Failed to upload file');
    } finally {
      setUploading(false);
    }
  };
  
  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        hidden
        onChange={handleFileSelect}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
      />
      <Button
        variant="contained"
        startIcon={uploading ? <CircularProgress size={20} /> : <UploadIcon />}
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
      >
        {uploading ? 'Uploading...' : 'Upload Document'}
      </Button>
    </>
  );
};
```

### 4. Document Preview Dialog

```typescript
const DocumentPreviewDialog = ({ documentId, open, onClose }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [document, setDocument] = useState<DocumentAttachment | null>(null);
  
  useEffect(() => {
    if (open && documentId) {
      loadPreview();
    }
  }, [open, documentId]);
  
  const loadPreview = async () => {
    try {
      const doc = await documentService.getById(documentId);
      setDocument(doc);
      
      // Check if preview is supported
      const previewableTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif'];
      if (doc && previewableTypes.includes(doc.file_type)) {
        const url = await documentService.getPreviewUrl(
          documentId,
          userId,
          companyId
        );
        setPreviewUrl(url);
      }
    } catch (error) {
      console.error('Failed to load preview:', error);
    }
  };
  
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        {document?.title || document?.file_name}
      </DialogTitle>
      <DialogContent>
        {previewUrl ? (
          document?.file_type === 'application/pdf' ? (
            <iframe
              src={previewUrl}
              style={{ width: '100%', height: '600px', border: 'none' }}
            />
          ) : (
            <img
              src={previewUrl}
              alt={document?.file_name}
              style={{ maxWidth: '100%', height: 'auto' }}
            />
          )
        ) : (
          <Typography>Preview not available for this file type</Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="contained"
          onClick={async () => {
            const url = await documentService.getDownloadUrl(
              documentId,
              userId,
              companyId
            );
            window.open(url, '_blank');
          }}
        >
          Download
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

### 5. Search Documents

```typescript
const DocumentSearch = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('');
  const [results, setResults] = useState([]);
  
  const handleSearch = async () => {
    try {
      const docs = await documentService.searchDocuments(companyId, {
        search_term: searchTerm,
        category: category || undefined,
        limit: 50,
      });
      setResults(docs);
    } catch (error) {
      console.error('Search failed:', error);
    }
  };
  
  return (
    <Box>
      <TextField
        label="Search documents"
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
        fullWidth
      />
      <FormControl fullWidth sx={{ mt: 2 }}>
        <InputLabel>Category</InputLabel>
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <MenuItem value="">All Categories</MenuItem>
          <MenuItem value="invoice">Invoices</MenuItem>
          <MenuItem value="contract">Contracts</MenuItem>
          <MenuItem value="receipt">Receipts</MenuItem>
        </Select>
      </FormControl>
      <Button
        variant="contained"
        onClick={handleSearch}
        sx={{ mt: 2 }}
      >
        Search
      </Button>
      
      <List sx={{ mt: 2 }}>
        {results.map(doc => (
          <ListItem key={doc.id}>
            <ListItemText
              primary={doc.title || doc.file_name}
              secondary={doc.description}
            />
          </ListItem>
        ))}
      </List>
    </Box>
  );
};
```

### 6. Document Versioning

```typescript
const DocumentVersions = ({ documentId }) => {
  const [versions, setVersions] = useState([]);
  
  useEffect(() => {
    loadVersions();
  }, [documentId]);
  
  const loadVersions = async () => {
    const vers = await documentService.getDocumentVersions(documentId);
    setVersions(vers);
  };
  
  const handleUploadNewVersion = async (file: File) => {
    try {
      await documentService.uploadNewVersion(
        documentId,
        companyId,
        userId,
        file,
        'Updated version'
      );
      loadVersions();
      toast.success('New version uploaded');
    } catch (error) {
      toast.error('Failed to upload new version');
    }
  };
  
  return (
    <Box>
      <Typography variant="h6">Document Versions</Typography>
      <List>
        {versions.map(version => (
          <ListItem key={version.id}>
            <ListItemText
              primary={`Version ${version.version} - ${version.file_name}`}
              secondary={`Uploaded ${new Date(version.created_at).toLocaleString()}`}
            />
            {version.is_latest && (
              <Chip label="Latest" color="primary" size="small" />
            )}
          </ListItem>
        ))}
      </List>
      <FileUploadButton onUpload={handleUploadNewVersion} />
    </Box>
  );
};
```

### 7. Storage Usage Monitor

```typescript
const StorageUsageWidget = () => {
  const [usage, setUsage] = useState<DocumentStorageUsage | null>(null);
  
  useEffect(() => {
    loadUsage();
  }, []);
  
  const loadUsage = async () => {
    const data = await documentService.getStorageUsage(companyId);
    setUsage(data);
  };
  
  if (!usage) return <CircularProgress />;
  
  const usagePercent = (usage.total_size_gb / 10) * 100; // Assuming 10GB limit
  
  return (
    <Card>
      <CardContent>
        <Typography variant="h6">Storage Usage</Typography>
        <Box sx={{ mt: 2 }}>
          <LinearProgress
            variant="determinate"
            value={usagePercent}
            color={usagePercent > 80 ? 'error' : 'primary'}
          />
          <Typography variant="body2" sx={{ mt: 1 }}>
            {usage.total_size_gb.toFixed(2)} GB / 10 GB
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {usage.total_documents} documents ({usage.active_documents} active, {usage.deleted_documents} deleted)
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};
```

### 8. Recycle Bin

```typescript
const RecycleBin = () => {
  const [deletedDocs, setDeletedDocs] = useState([]);
  
  useEffect(() => {
    loadDeletedDocuments();
  }, []);
  
  const loadDeletedDocuments = async () => {
    const docs = await documentService.getDeletedDocuments(companyId);
    setDeletedDocs(docs);
  };
  
  const handleRestore = async (docId: string) => {
    try {
      await documentService.restoreDocument(docId);
      loadDeletedDocuments();
      toast.success('Document restored');
    } catch (error) {
      toast.error('Failed to restore document');
    }
  };
  
  const handlePermanentDelete = async (docId: string) => {
    if (!confirm('Permanently delete this document? This cannot be undone.')) {
      return;
    }
    
    try {
      await documentService.permanentlyDeleteDocument(docId);
      loadDeletedDocuments();
      toast.success('Document permanently deleted');
    } catch (error) {
      toast.error('Failed to delete document');
    }
  };
  
  return (
    <Box>
      <Typography variant="h6">Recycle Bin</Typography>
      <Typography variant="body2" color="text.secondary">
        Documents will be permanently deleted 30 days after deletion
      </Typography>
      <List>
        {deletedDocs.map(doc => (
          <ListItem key={doc.id}>
            <ListItemText
              primary={doc.title || doc.file_name}
              secondary={`Deleted ${new Date(doc.deleted_at!).toLocaleDateString()}`}
            />
            <IconButton onClick={() => handleRestore(doc.id)}>
              <RestoreIcon />
            </IconButton>
            <IconButton onClick={() => handlePermanentDelete(doc.id)}>
              <DeleteForeverIcon />
            </IconButton>
          </ListItem>
        ))}
      </List>
    </Box>
  );
};
```

## Integration Points

### Purchase Orders

```typescript
// In purchase order form/view
<DocumentList
  entityType="purchase_order"
  entityId={purchaseOrder.id}
/>
```

### Sales Orders

```typescript
<DocumentList
  entityType="sales_order"
  entityId={salesOrder.id}
/>
```

### Invoices

```typescript
<DocumentList
  entityType="invoice"
  entityId={invoice.id}
/>
```

### Customers

```typescript
<DocumentList
  entityType="customer"
  entityId={customer.id}
/>
```

### Suppliers

```typescript
<DocumentList
  entityType="supplier"
  entityId={supplier.id}
/>
```

## File Type Icons

The service provides a helper to get appropriate Material-UI icons:

```typescript
import { DocumentService } from '@/lib/services/document';

const icon = DocumentService.getFileIcon(document.file_type);
// Returns: 'PictureAsPdf', 'Image', 'Description', 'TableChart', etc.

<Icon>{icon}</Icon>
```

## File Size Formatting

```typescript
const formatted = DocumentService.formatFileSize(document.file_size);
// Returns: "5.2 MB", "1.5 GB", etc.
```

## Best Practices

1. **Always link documents to entities**: Use `reference_type` and `reference_id`
2. **Use meaningful titles**: Don't rely on file names alone
3. **Add descriptions**: Help users understand document content
4. **Categorize documents**: Use categories for organization
5. **Tag appropriately**: Tags enable flexible searching
6. **Version instead of replace**: Use versioning for document updates
7. **Monitor storage**: Keep an eye on storage usage
8. **Clean up regularly**: Permanently delete old documents from recycle bin

## Troubleshooting

### Upload Fails

- Check file size (max 50MB)
- Verify file type is allowed
- Ensure Supabase Storage bucket exists
- Check RLS policies

### Preview Not Working

- Only PDF and images support preview
- Check if signed URL is valid
- Verify file exists in storage

### Search Returns No Results

- Check if documents have `status = 'active'`
- Verify full-text search is working
- Try simpler search terms

## Next Steps

1. Create UI components for document management
2. Add document management to all relevant pages
3. Implement scheduled cleanup job for deleted documents
4. Set up storage quota alerts
5. Add document approval workflows (if needed)

## Support

- Full documentation: `lib/services/DOCUMENT_SERVICE_README.md`
- Requirements: Section 12 in `requirements.md`
- Database schema: `sql/document_management_migration.sql`
