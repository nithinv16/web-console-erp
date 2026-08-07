# Quick Start: Fixing Mock Data and Integration Issues

## Summary

Your codebase has:
- ✅ **Good foundation**: Integration services exist, database tables exist
- ⚠️ **5 API files with mock data** that need real database queries
- ⚠️ **2 disabled APIs** that need decisions (implement or remove)
- ⚠️ **Several placeholder implementations** (OCR, GST reconciliation, ML training)

## Immediate Actions

### 1. Fix Asset API (Example Implementation)

**File:** `lib/api/asset-api.ts`

**Current:** Returns hardcoded mock data (lines 147-229)

**Fix:** Replace with real Supabase query using `assets` table

```typescript
// Replace the getAssets method:
static async getAssets(filters: AssetFilters = {}): Promise<{ data: Asset[], count: number }> {
  try {
    const supabase = createClient();
    
    let query = supabase
      .from('assets')
      .select('*', { count: 'exact' });
    
    // Apply filters
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.category) {
      query = query.eq('category', filters.category);
    }
    if (filters.location) {
      query = query.eq('location', filters.location);
    }
    
    // Apply pagination
    const limit = filters.limit || 10;
    const offset = filters.offset || 0;
    query = query.range(offset, offset + limit - 1);
    
    // Order by created_at descending
    query = query.order('created_at', { ascending: false });
    
    const { data, error, count } = await query;
    
    if (error) {
      console.error('Error fetching assets:', error);
      throw error;
    }
    
    // Map database schema to API interface
    const assets: Asset[] = (data || []).map(asset => ({
      id: asset.id,
      assetId: asset.asset_code,
      name: asset.name,
      description: asset.description || '',
      category: asset.category,
      type: asset.subcategory || asset.category,
      status: asset.status,
      condition: asset.condition,
      purchaseDate: asset.purchase_date,
      purchasePrice: Number(asset.purchase_cost),
      currentValue: Number(asset.current_value),
      depreciationRate: 0, // Calculate from depreciation method if needed
      location: asset.location,
      assignedTo: asset.assigned_to,
      serialNumber: asset.serial_number,
      manufacturer: asset.manufacturer,
      model: asset.model,
      warrantyExpiry: asset.warranty_expiry || undefined,
      lastMaintenanceDate: asset.last_maintenance_date || undefined,
      nextMaintenanceDate: asset.next_maintenance_date || undefined,
      createdAt: asset.created_at,
      updatedAt: asset.updated_at
    }));
    
    return {
      data: assets,
      count: count || 0
    };
  } catch (error) {
    console.error('Error in getAssets:', error);
    throw error;
  }
}
```

### 2. Similar Fixes Needed

Apply the same pattern to:
- `lib/api/document-api.ts` → Use `documents` table
- `lib/api/quality-api.ts` → Use `quality_checks` table  
- `lib/api/project-management-api.ts` → Use `projects` and `tasks` tables
- `lib/api/analytics-api.ts` → Build real analytics queries

### 3. Handle Disabled APIs

**Option A: Remove from UI**
```typescript
// In components that import these, check isEnabled:
if (!SupplyChainApi.isEnabled) {
  return <Alert>Supply Chain features coming soon</Alert>;
}
```

**Option B: Implement Database Tables**
- Check `sql/supply_chain_schema.sql` or `sql/manufacturing_schema.sql`
- Run migrations if tables don't exist
- Enable APIs once tables exist

### 4. Integration Service Audit

**Check these pages use integration services:**
- ✅ `app/inventory/page.tsx` - Already using
- ✅ `app/products/page.tsx` - Already using
- ✅ `app/orders/page.tsx` - Already using
- ❓ `app/erp/**/*.tsx` - Needs audit

**Pattern to follow:**
```typescript
// Good - Uses integration service
const { products } = await integrationService.products.getUnifiedProducts({
  companyId,
  sellerId: user.id
});

// Bad - Direct query bypasses integration
const { data } = await supabase.from('products').select('*');
```

## Testing Checklist

After fixes:
- [ ] Assets page loads real data
- [ ] Documents page loads real data
- [ ] Quality checks page loads real data
- [ ] Projects page loads real data
- [ ] No console errors
- [ ] Data pagination works
- [ ] Filters work correctly
- [ ] RLS policies allow access

## Next Steps

1. **Start with Asset API** - It's straightforward and will set the pattern
2. **Test thoroughly** - Make sure RLS policies work correctly
3. **Fix remaining APIs** - Use the same pattern
4. **Audit ERP pages** - Ensure they use integration services
5. **Handle disabled APIs** - Decide implement or remove

## Need Help?

See `CODEBASE_AUDIT_AND_REFACTORING_PLAN.md` for detailed analysis and full refactoring plan.

