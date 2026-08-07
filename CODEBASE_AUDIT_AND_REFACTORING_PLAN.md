# Codebase Audit & Refactoring Plan

## Executive Summary

This document identifies integration issues, mock/demo implementations, and areas requiring refactoring in the codebase. Many features exist but are not properly integrated, use mock data, or are incomplete.

## Critical Issues Identified

### 1. Mock Data in API Layer

**Files with Mock Data:**
- `lib/api/asset-api.ts` - Lines 147-229: Returns hardcoded mock assets
- `lib/api/document-api.ts` - Lines 136-186: Returns hardcoded mock documents  
- `lib/api/analytics-api.ts` - Lines 108-147: Returns hardcoded mock reports
- `lib/api/project-management-api.ts` - Lines 140-208: Uses mock projects and tasks
- `lib/api/quality-api.ts` - Lines 116-147: Returns hardcoded mock quality checks

**Impact:** These APIs appear functional but return fake data, breaking integration with real features.

**Priority:** HIGH - These need immediate replacement with real database queries.

### 2. Disabled/Incomplete APIs

**Files:**
- `lib/api/supply-chain-api.ts` - Entire API is disabled (isEnabled = false)
- `lib/api/manufacturing-api.ts` - Entire API is disabled (isEnabled = false)

**Impact:** Features that depend on these APIs will fail silently or show errors.

**Priority:** MEDIUM - Need to either implement database tables or remove from UI.

### 3. Placeholder Implementations

**Files:**
- `lib/services/migration/invoice-ocr-service.ts` - Lines 447-469: Tesseract OCR returns placeholder text
- `lib/services/reconciliation/gst-reconciliation.ts` - Lines 270-276: GST portal API integration pending
- `python-ml-service/app/api/training.py` - Lines 73-98: ML training is simulated, not real
- `lib/services/pricing/competitor-price-monitor.ts` - May have placeholder data fetching

**Impact:** Features appear to work but don't perform actual operations.

**Priority:** MEDIUM - Users may not realize these features aren't functional.

### 4. Integration Service Usage Inconsistency

**Status:**
- ✅ `app/inventory/page.tsx` - Uses integrationService correctly
- ✅ `app/products/page.tsx` - Uses integrationService correctly  
- ✅ `app/orders/page.tsx` - Uses integrationService correctly
- ❓ Other ERP pages may not be using integration services consistently

**Priority:** MEDIUM - Need to audit all ERP pages to ensure unified data access.

### 5. Documentation Overload

**Issue:** 200+ markdown documentation files, many may be outdated or duplicated.

**Impact:** Developers don't know which docs are current, leading to confusion.

**Priority:** LOW - Should be cleaned up but not critical for functionality.

## Detailed Findings

### Mock Data Analysis

#### Asset API (`lib/api/asset-api.ts`)
```typescript
// Line 147: "Mock data for now - replace with actual Supabase queries"
// Returns 3 hardcoded assets with fake data
// Should query: erp_assets, assets, or companies.assets table
```

#### Document API (`lib/api/document-api.ts`)  
```typescript
// Line 136: "Mock data for now - replace with actual Supabase queries"
// Returns 3 hardcoded documents
// Should query: documents, erp_documents, or company_documents table
```

#### Analytics API (`lib/api/analytics-api.ts`)
```typescript
// Line 108: "Mock data for now - replace with actual Supabase queries"
// Returns 3 hardcoded reports
// Should query actual analytics data from database
```

#### Project Management API (`lib/api/project-management-api.ts`)
```typescript
// Lines 140-208: Complete mock implementation
// mockProjects and mockTasks arrays
// Should query: projects, tasks tables
```

#### Quality API (`lib/api/quality-api.ts`)
```typescript
// Line 116: "Mock data for now - replace with actual Supabase queries"
// Returns 2 hardcoded quality checks
// Should query: quality_checks, inspections tables
```

### Disabled APIs Analysis

#### Supply Chain API
```typescript
static isEnabled = false;
private static throwDisabledError() {
  throw new Error('Supply Chain API is disabled. Supply chain tables need to be created in the database first.');
}
```
**Action Required:** Either create database tables or remove from UI/imports.

#### Manufacturing API
```typescript
static isEnabled = false;
// Same pattern as Supply Chain API
```
**Action Required:** Same as above.

### Integration Inconsistencies

**What's Working:**
- Integration services exist (`lib/services/integration/`)
- Some pages use them correctly
- Unified data access patterns are defined

**What's Not:**
- Not all pages use integration services
- Direct database queries bypass integration layer
- Some ERP features may show duplicate or inconsistent data

## Refactoring Plan

### Phase 1: Critical Fixes (Week 1)

#### 1.1 Replace Mock Data in APIs
- [ ] Replace `asset-api.ts` mock data with Supabase queries
- [ ] Replace `document-api.ts` mock data with Supabase queries
- [ ] Replace `analytics-api.ts` mock data with real analytics queries
- [ ] Replace `project-management-api.ts` mock data with database queries
- [ ] Replace `quality-api.ts` mock data with database queries

**Database Tables Needed:**
- Check if `erp_assets`, `documents`, `projects`, `tasks`, `quality_checks` tables exist
- Create missing tables if needed
- Add RLS policies

#### 1.2 Handle Disabled APIs
- [ ] Decision: Implement or remove Supply Chain API
- [ ] Decision: Implement or remove Manufacturing API
- [ ] Remove disabled APIs from UI if not implementing
- [ ] Add feature flags if partial implementation is desired

### Phase 2: Integration Standardization (Week 2)

#### 2.1 Audit All Pages
- [ ] Audit all ERP pages (`app/erp/**`)
- [ ] Identify pages not using integration services
- [ ] Create checklist of pages to refactor

#### 2.2 Refactor Pages
- [ ] Update pages to use integration services
- [ ] Remove direct database queries where integration service should be used
- [ ] Ensure consistent data access patterns

#### 2.3 Test Integration
- [ ] Test unified product queries across all pages
- [ ] Test unified order queries across all pages
- [ ] Test unified customer queries across all pages
- [ ] Verify no data duplication or inconsistencies

### Phase 3: Complete Placeholder Implementations (Week 3)

#### 3.1 OCR Service
- [ ] Implement real Tesseract OCR or AWS Textract
- [ ] Remove placeholder text generation
- [ ] Add proper error handling

#### 3.2 GST Reconciliation
- [ ] Implement GSP API integration for GSTR-2A/2B
- [ ] Remove mock/cached data fallbacks (or properly label them)
- [ ] Add proper error handling and retries

#### 3.3 ML Training Service
- [ ] Implement real model training logic
- [ ] Remove simulation code
- [ ] Add proper training metrics and logging

### Phase 4: Documentation Cleanup (Week 4)

#### 4.1 Audit Documentation
- [ ] Identify outdated documentation
- [ ] Remove duplicate docs
- [ ] Consolidate related docs

#### 4.2 Create Living Documentation
- [ ] Create single source of truth for each feature
- [ ] Link to code examples
- [ ] Add "last updated" dates

## Implementation Guidelines

### Replacing Mock Data

**Template:**
```typescript
// Before:
static async getAssets(filters: AssetFilters = {}): Promise<{ data: Asset[], count: number }> {
  const mockAssets: Asset[] = [/* hardcoded data */];
  return { data: mockAssets, count: mockAssets.length };
}

// After:
static async getAssets(filters: AssetFilters = {}): Promise<{ data: Asset[], count: number }> {
  const supabase = createClient();
  
  let query = supabase
    .from('erp_assets')
    .select('*', { count: 'exact' });
  
  // Apply filters
  if (filters.category) {
    query = query.eq('category', filters.category);
  }
  
  const { data, error, count } = await query;
  
  if (error) throw error;
  
  return {
    data: data || [],
    count: count || 0
  };
}
```

### Using Integration Services

**Template:**
```typescript
// Before:
const { data } = await supabase
  .from('products')
  .select('*')
  .eq('seller_id', user.id);

// After:
const { products } = await integrationService.products.getUnifiedProducts({
  sellerId: user.id,
  companyId: companyId // if available
});
```

## Testing Strategy

### Unit Tests
- [ ] Test all API methods after refactoring
- [ ] Test integration services
- [ ] Mock Supabase client for tests

### Integration Tests
- [ ] Test full data flow from API → Integration Service → UI
- [ ] Test unified queries return correct data
- [ ] Test error handling

### Manual Testing
- [ ] Verify all pages load correctly
- [ ] Verify data displays correctly
- [ ] Verify no duplicate data
- [ ] Verify error messages are helpful

## Success Criteria

1. ✅ No mock data in production code
2. ✅ All APIs either fully implemented or removed from UI
3. ✅ All pages use integration services for unified data
4. ✅ All placeholder implementations completed or removed
5. ✅ Documentation is accurate and up-to-date
6. ✅ All tests pass
7. ✅ No console errors or warnings in browser

## Risk Assessment

**High Risk:**
- Replacing mock data may reveal missing database tables
- Integration changes may break existing functionality
- Some features may depend on mock data behavior

**Mitigation:**
- Test thoroughly before deploying
- Create database tables first if missing
- Use feature flags for gradual rollout
- Keep backups of working code

## Next Steps

1. Review this audit with team
2. Prioritize fixes based on business needs
3. Assign tasks to developers
4. Create GitHub issues for tracking
5. Start with Phase 1 critical fixes

---

**Generated:** 2025-01-XX
**Status:** Draft - Awaiting Review

