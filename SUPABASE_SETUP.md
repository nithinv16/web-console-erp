# Supabase Setup Guide

## Current Issue

You're seeing these errors because Supabase is not configured:

```
Error fetching recent orders: {}
Error in getRecentOrders: {}
Dashboard error in essential_data: {}
```

The empty error objects `{}` indicate the app is using a **mock/placeholder Supabase client** because environment variables aren't set.

## Quick Fix Options

### Option 1: Set Up Real Supabase (Recommended)

1. **Create a Supabase Project** (if you haven't already):
   - Go to https://supabase.com
   - Sign up/log in
   - Click "New Project"
   - Fill in project details and wait for setup (2-3 minutes)

2. **Get Your Credentials**:
   - Go to Project Settings → API
   - Copy your **Project URL**
   - Copy your **anon/public key**

3. **Configure Environment Variables**:

   Create/edit `.env.local` file in project root:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
   ```

4. **Restart Development Server**:
   ```bash
   npm run dev
   ```

### Option 2: Disable Dashboard Data Loading (Quick Workaround)

If you want to work on the UI without setting up Supabase yet:

**Edit**: `hooks/useDashboardData.ts`

Add early return after auth check:

```typescript
useEffect(() => {
  if (!user) return;
  
  // Add this line to skip data loading
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    console.log('Supabase not configured - skipping data load');
    setLoading(false);
    return;
  }
  
  fetchData();
}, [user, fetchData]);
```

## Better Error Messages

Let me improve the error handling to show clearer messages when Supabase isn't configured.

## Expected Behavior After Setup

### With Supabase Configured:
✅ Dashboard loads with real data
✅ Orders display correctly
✅ User authentication works
✅ All CRUD operations work

### Without Supabase (Current State):
⚠️ Mock client is used
⚠️ All queries return empty/undefined
⚠️ Console shows empty error objects
⚠️ App runs but shows no data

## Database Schema

Once Supabase is configured, you'll need these tables:
- `profiles` - User profiles
- `sellers` - Seller/business information
- `orders` - Order data
- `products` - Product catalog
- `customers` - Customer information

## Environment Variables Template

Create `.env.local` with:

```bash
# ==================================
# Supabase Configuration
# ==================================
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# ==================================
# Optional: Other Services
# ==================================
# Add other API keys as needed
```

## Verification

After setting up, check if it works:

1. **Check Console** - Should see:
   ```
   ✓ Supabase client initialized
   ✓ Successfully connected to Supabase
   ```

2. **Test Connection**:
   Open browser console and run:
   ```javascript
   fetch('/api/test-supabase')
   ```

## Need Help?

If you're not ready to set up Supabase yet, you can:
1. Continue with UI development
2. Use mock data for testing
3. Set up Supabase later when you're ready

The app is designed to work without Supabase - it just won't load real data.

---

**Next Steps:**
1. Create `.env.local` with your Supabase credentials
2. Restart dev server (`npm run dev`)
3. Refresh browser

Or skip for now and work on UI with mock data!

