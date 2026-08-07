# Report Favorites - Quick Start Guide

## Overview

The Report Favorites feature allows users to save frequently-used reports with their configurations for quick access. Users can also share their favorite reports with team members.

**Requirements:** 16.10

## Features

### Core Functionality
- ✅ Save report configurations as favorites
- ✅ Quick access to favorite reports
- ✅ Share favorites with team members
- ✅ Reorder favorites by drag-and-drop
- ✅ View shared favorites from other users
- ✅ Run reports directly from favorites

### User Benefits
- **Time Savings**: No need to reconfigure filters and parameters repeatedly
- **Consistency**: Ensure reports are run with the same settings every time
- **Collaboration**: Share useful report configurations with team members
- **Organization**: Keep frequently-used reports easily accessible

## Database Schema

### Tables Created

1. **user_favorite_reports**
   - Stores user favorite report configurations
   - Fields: id, user_id, report_id, report_name, saved_configuration, display_order, is_shared, shared_with_team_ids

2. **shared_report_favorites**
   - Manages sharing of favorites between users and teams
   - Fields: id, favorite_id, shared_by_user_id, shared_with_user_id, shared_with_team_id, access_level

### Migration

Run the migration to create the necessary tables:

```bash
# Apply the migration
psql -h your-db-host -U your-user -d your-database -f sql/report_favorites_migration.sql
```

Or use Supabase migration:

```bash
supabase db push
```

## API Endpoints

### Get All Favorites
```http
GET /api/reports/favorites
```

Returns all favorites for the current user (including shared favorites).

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "user_id": "uuid",
      "report_id": "sales-summary",
      "report_name": "Monthly Sales Summary",
      "saved_configuration": {
        "startDate": "2024-01-01",
        "endDate": "2024-01-31",
        "filters": {...}
      },
      "display_order": 0,
      "is_shared": false,
      "is_owner": true,
      "access_level": "owner",
      "created_at": "2024-01-15T10:00:00Z",
      "updated_at": "2024-01-15T10:00:00Z"
    }
  ]
}
```

### Add to Favorites
```http
POST /api/reports/favorites
Content-Type: application/json

{
  "reportId": "sales-summary",
  "reportName": "Monthly Sales Summary",
  "savedConfiguration": {
    "startDate": "2024-01-01",
    "endDate": "2024-01-31"
  },
  "displayOrder": 0
}
```

### Update Favorite
```http
PATCH /api/reports/favorites/{id}
Content-Type: application/json

{
  "reportName": "Updated Name",
  "savedConfiguration": {...},
  "displayOrder": 1
}
```

### Delete Favorite
```http
DELETE /api/reports/favorites/{id}
```

### Share Favorite
```http
POST /api/reports/favorites/{id}/share
Content-Type: application/json

{
  "sharedWithUserIds": ["user-uuid-1", "user-uuid-2"],
  "sharedWithTeamIds": ["team-uuid-1"],
  "accessLevel": "view"
}
```

### Unshare Favorite
```http
DELETE /api/reports/favorites/{id}/share
```

## React Components

### ReportFavorites Component

Display and manage favorites:

```tsx
import ReportFavorites from '@/components/reports/ReportFavorites'

function MyPage() {
  const handleRunReport = (reportId: string, configuration: any) => {
    // Navigate to report execution
    console.log('Running report:', reportId, configuration)
  }

  return (
    <ReportFavorites 
      onRunReport={handleRunReport}
      compact={false}
    />
  )
}
```

### FavoriteButton Component

Add/remove favorite button:

```tsx
import FavoriteButton from '@/components/reports/FavoriteButton'

function ReportCard({ report }) {
  return (
    <Card>
      <CardHeader
        title={report.name}
        action={
          <FavoriteButton
            reportId={report.id}
            reportName={report.name}
            savedConfiguration={currentFilters}
            size="medium"
          />
        }
      />
    </Card>
  )
}
```

### useReportFavorites Hook

Programmatic access to favorites:

```tsx
import { useReportFavorites } from '@/hooks/useReportFavorites'

function MyComponent() {
  const {
    favorites,
    loading,
    error,
    isFavorite,
    addFavorite,
    removeFavorite,
    updateFavorite,
    shareFavorite,
    unshareFavorite,
    refreshFavorites,
  } = useReportFavorites()

  const handleAddFavorite = async () => {
    try {
      await addFavorite('sales-summary', 'Monthly Sales', {
        startDate: '2024-01-01',
        endDate: '2024-01-31',
      })
      console.log('Added to favorites!')
    } catch (error) {
      console.error('Failed to add favorite:', error)
    }
  }

  return (
    <div>
      {favorites.map(fav => (
        <div key={fav.id}>{fav.report_name}</div>
      ))}
    </div>
  )
}
```

## Usage Examples

### Example 1: Add Report to Favorites

```tsx
// In a report page
import FavoriteButton from '@/components/reports/FavoriteButton'

function SalesReportPage() {
  const [filters, setFilters] = useState({
    startDate: '2024-01-01',
    endDate: '2024-01-31',
  })

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
        <Typography variant="h4">Sales Report</Typography>
        <FavoriteButton
          reportId="sales-summary"
          reportName="Sales Summary Report"
          savedConfiguration={filters}
        />
      </Box>
      {/* Report content */}
    </Box>
  )
}
```

### Example 2: Display Favorites Sidebar

```tsx
// In a dashboard or reports page
import ReportFavorites from '@/components/reports/ReportFavorites'
import { useRouter } from 'next/navigation'

function ReportsDashboard() {
  const router = useRouter()

  const handleRunReport = (reportId: string, config: any) => {
    const params = new URLSearchParams({
      config: JSON.stringify(config),
    })
    router.push(`/reports/run/${reportId}?${params.toString()}`)
  }

  return (
    <Grid container spacing={3}>
      <Grid item xs={12} md={4}>
        <ReportFavorites onRunReport={handleRunReport} />
      </Grid>
      <Grid item xs={12} md={8}>
        {/* Main content */}
      </Grid>
    </Grid>
  )
}
```

### Example 3: Share Favorite with Team

```tsx
import { useReportFavorites } from '@/hooks/useReportFavorites'

function ShareFavoriteDialog({ favoriteId }) {
  const { shareFavorite } = useReportFavorites()
  const [selectedUsers, setSelectedUsers] = useState<string[]>([])

  const handleShare = async () => {
    try {
      await shareFavorite(favoriteId, selectedUsers)
      alert('Favorite shared successfully!')
    } catch (error) {
      alert('Failed to share favorite')
    }
  }

  return (
    <Dialog open>
      {/* User selection UI */}
      <Button onClick={handleShare}>Share</Button>
    </Dialog>
  )
}
```

## Security

### Row Level Security (RLS)

The implementation includes comprehensive RLS policies:

1. **Own Favorites**: Users can view, create, update, and delete their own favorites
2. **Shared Favorites**: Users can view favorites that have been shared with them
3. **Sharing Control**: Only the owner can share or unshare their favorites
4. **Team Sharing**: Favorites can be shared with entire teams

### Access Levels

- **owner**: Full control (view, edit, delete, share)
- **edit**: Can modify configuration but not delete
- **view**: Read-only access

## Best Practices

### 1. Save Meaningful Configurations

```tsx
// Good: Save specific, useful configurations
await addFavorite('sales-summary', 'Q1 2024 Sales by Region', {
  startDate: '2024-01-01',
  endDate: '2024-03-31',
  groupBy: 'region',
  includeReturns: false,
})

// Avoid: Generic configurations without context
await addFavorite('sales-summary', 'Sales Report', {})
```

### 2. Use Descriptive Names

```tsx
// Good: Clear, descriptive names
"Monthly Sales - North Region"
"Inventory Valuation - Warehouse A"
"Customer Aging - 90+ Days"

// Avoid: Vague names
"Report 1"
"My Report"
"Test"
```

### 3. Organize with Display Order

```tsx
// Set display order for logical grouping
await updateFavorite(favoriteId, {
  displayOrder: 1, // Higher priority reports first
})
```

### 4. Share Strategically

```tsx
// Share with specific users who need it
await shareFavorite(favoriteId, [
  'sales-manager-uuid',
  'finance-director-uuid',
])

// Or share with entire team
await shareFavorite(favoriteId, [], ['sales-team-uuid'])
```

## Troubleshooting

### Favorite Not Appearing

1. Check if RLS policies are enabled
2. Verify user is authenticated
3. Check browser console for errors
4. Refresh the favorites list

### Cannot Share Favorite

1. Verify you are the owner of the favorite
2. Check that target users exist
3. Ensure sharing permissions are set correctly

### Duplicate Favorite Error

The system prevents duplicate favorites for the same report. To update an existing favorite:

```tsx
// Instead of adding again, update the existing one
const existing = favorites.find(f => f.report_id === reportId)
if (existing) {
  await updateFavorite(existing.id, {
    savedConfiguration: newConfig,
  })
} else {
  await addFavorite(reportId, reportName, newConfig)
}
```

## Performance Considerations

1. **Caching**: Favorites are cached in React state after initial fetch
2. **Lazy Loading**: Only load favorites when needed
3. **Optimistic Updates**: UI updates immediately, syncs with server in background
4. **Pagination**: For users with many favorites, consider pagination

## Future Enhancements

Potential improvements for future versions:

- [ ] Drag-and-drop reordering in UI
- [ ] Favorite folders/categories
- [ ] Export/import favorites
- [ ] Favorite templates for common use cases
- [ ] Analytics on favorite usage
- [ ] Scheduled execution of favorites
- [ ] Email delivery of favorite reports

## Support

For issues or questions:
- Check the API error messages
- Review browser console logs
- Verify database migrations are applied
- Contact support team

## Related Documentation

- [Report Library](./REPORT_LIBRARY_QUICK_START.md)
- [Report Filtering](./lib/services/reports/REPORT_FILTERING_README.md)
- [Custom Report Builder](./CUSTOM_REPORT_BUILDER_QUICK_START.md)
- [Scheduled Reports](./SCHEDULED_REPORTS_QUICK_START.md)
