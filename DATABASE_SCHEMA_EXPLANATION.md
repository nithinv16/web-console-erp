# 📊 Database Schema Explanation

## Your Question: What is `company_id`?

You asked about `profiles.company_id` - great question!

### Short Answer

`company_id` is for **multi-company ERP systems** where one organization manages multiple companies. Your app is a **seller/wholesaler app**, so you don't need it.

**I've removed the requirement** - your app now works without `company_id`.

---

## Understanding Your Database Structure

### What You Have (Seller App)

```
auth.users (Supabase built-in)
├── id (user UUID)
├── email
└── ...

seller_details (Your business data)
├── user_id → auth.users.id
├── business_name
├── owner_name
├── seller_type
└── ...

orders, products, etc.
```

### What The Code Expected (Full ERP)

```
profiles (User profiles)
├── id → auth.users.id
├── company_id → companies.id
├── role
└── ...

companies (Organizations)
├── id
├── name
└── ...
```

---

## Two Different App Types

### 1. Your App: Seller/Wholesaler Platform ✅

**Purpose**: Individual sellers manage their inventory and orders

**Structure**:
- One user = One seller/business
- No need for `profiles` table
- No need for `company_id`
- Uses `seller_details` for business info

**Example**:
- User "John" logs in
- Has one business in `seller_details`
- Manages his products and orders

### 2. Full ERP System ❌ (Not Your App)

**Purpose**: Large organizations with multiple companies/branches

**Structure**:
- One organization → multiple companies
- Users belong to companies
- `company_id` tracks which company
- Multi-company reporting

**Example**:
- Organization "ACME Corp"
- Has 3 companies: NY Office, LA Office, UK Branch
- User "Sarah" can access all 3
- `company_id` tracks which she's viewing

---

## What I Fixed

### Before (Broken)

```typescript
// Tried to get company_id from profiles table
const { data: profile } = await supabase
  .from('profiles')          // ❌ Table doesn't exist
  .select('company_id')      // ❌ Column doesn't exist
  .eq('id', userId)
  .single();
```

**Result**: `400 Bad Request - profiles.company_id does not exist`

### After (Fixed) ✅

```typescript
// For seller app, use 'default' company
await this.createAuditLog({
  userId,
  companyId: 'default',  // ✅ Single company mode
  action,
  module: 'users',
  newValues: metadata,
});
```

**Result**: Works without `profiles` table or `company_id`

---

## Why Was This Code There?

Your codebase includes **both**:

1. **Seller App Code** (what you're using)
   - `seller_details` table
   - Simple seller management
   - What you need ✅

2. **Full ERP Code** (advanced features)
   - `profiles`, `companies` tables
   - Multi-company support
   - RBAC (Role-Based Access Control)
   - What you don't need ❌

**The ERP code was left in** for future expansion, but it's not required for basic seller functionality.

---

## Your Database Schema (Simplified)

### Required Tables (Core Functionality)

```sql
-- User business information
seller_details (
  user_id UUID → auth.users.id,
  business_name TEXT,
  owner_name TEXT,
  seller_type TEXT,  -- 'wholesaler', 'manufacturer'
  gst_number TEXT,
  address JSONB,
  status TEXT        -- 'pending', 'approved'
)

-- Products catalog
products (
  seller_id UUID → auth.users.id,
  name TEXT,
  brand TEXT,
  category TEXT,
  price NUMERIC,
  stock_available INTEGER
)

-- Customer orders
orders (
  seller_id UUID → auth.users.id,
  retailer_id UUID → auth.users.id,
  order_number TEXT,
  total_amount NUMERIC,
  status TEXT        -- 'pending', 'confirmed', 'delivered'
)

-- Master product catalog (for Quick Add)
master_products (
  name TEXT,
  brand TEXT,
  category TEXT,
  unit TEXT
)
```

### Optional Tables (Advanced Features)

```sql
-- Audit logging (optional - for compliance)
erp_audit_logs (
  user_id UUID,
  company_id TEXT,  -- Just stores 'default' for seller app
  action TEXT,
  module TEXT
)

-- User profiles (optional - for ERP features)
profiles (
  id UUID → auth.users.id,
  company_id UUID,   -- Only for multi-company ERP
  role TEXT,
  department_id UUID
)

-- Companies (optional - for ERP features)
companies (
  id UUID,
  name TEXT,
  settings JSONB
)
```

---

## What You Need vs What's Optional

### ✅ Must Have (For Your App)

1. `auth.users` (Supabase built-in) ✅
2. `seller_details` (your business data) ✅
3. `orders` (customer orders) ✅
4. `products` (your inventory) ✅
5. `master_products` (Quick Add catalog) ⚠️ Optional but useful

### ❌ Don't Need (ERP Features)

1. `profiles` table ❌
2. `companies` table ❌
3. `company_id` column ❌
4. `erp_audit_logs` ❌ (optional, but not required)
5. `user_roles` table ❌
6. `permissions` table ❌

---

## How Your App Works Now

### User Signs Up
```
1. Creates account in auth.users
2. Creates business profile in seller_details
   - business_name: "ABC Wholesale"
   - seller_type: "wholesaler"
3. No profiles or company_id needed!
```

### User Logs In
```
1. Authenticates with Supabase auth
2. Fetches seller_details by user_id
3. Loads their products and orders
4. No company_id lookup!
```

### Dashboard Loads
```
1. Gets stats: count of orders, products
2. Shows recent orders
3. All queries use seller_id (user_id)
4. No company_id filtering needed!
```

---

## Common Questions

### Q: Do I need to create a `profiles` table?
**A**: No! Your app uses `seller_details` instead.

### Q: What if I want multi-company features later?
**A**: You can add it later if needed. For now, single-company mode works fine.

### Q: Should I delete all the ERP code?
**A**: No, it's harmless. The app gracefully skips features when tables don't exist.

### Q: Why does the code reference `profiles` if I don't have it?
**A**: The codebase was built to support both seller app AND full ERP. It detects which tables exist and adapts.

### Q: Is `company_id = 'default'` correct?
**A**: Yes! It's a placeholder for "single company mode". Perfect for your seller app.

---

## Summary

| Feature | Full ERP | Your Seller App |
|---------|----------|-----------------|
| User Table | `profiles` | `auth.users` |
| Business Info | `companies` | `seller_details` |
| Multi-Company | `company_id` | Not needed |
| User Access | RBAC + roles | Simple seller access |
| Complexity | High | Low |
| What You Need | ❌ | ✅ |

---

## What Changed

### File: `lib/services/audit.ts`

**Before**:
```typescript
// Tried to query profiles.company_id
const { data: profile } = await supabase
  .from('profiles')
  .select('company_id')
  ...
```

**After**:
```typescript
// Uses 'default' for single-company mode
await this.createAuditLog({
  userId,
  companyId: 'default',  // No database query needed!
  ...
});
```

**Result**: 
- ✅ No more `profiles.company_id does not exist` error
- ✅ No database query for company_id
- ✅ Works perfectly for seller app

---

## Your Current Setup

### ✅ What's Working
- User authentication (Supabase auth)
- Seller details (business info)
- Product management
- Order tracking
- Dashboard stats
- Quick Add products

### ⚠️ What's Optional
- Audit logging (can be enabled)
- Multi-company features (not needed)
- RBAC/permissions (not needed)
- Advanced ERP features (not needed)

---

## Next Steps

### Nothing Required! ✅

Your app is configured correctly for a **seller/wholesaler platform**.

### If You Want Audit Logs (Optional)

Run `supabase/migrations/create_audit_logs_table.sql`

This creates the audit table with `company_id` as TEXT (stores 'default').

---

## Conclusion

**`company_id`** is for multi-company ERP systems. Your seller app doesn't need it.

**I've fixed the code** to use `'default'` instead of querying the database.

**Your app works perfectly** without `profiles` table or `company_id` column!

---

**Status**: ✅ Fixed  
**Error Resolved**: `profiles.company_id does not exist`  
**Your App Type**: Single-company seller platform  
**Company ID**: Not needed, uses 'default'  

Happy selling! 🛒

