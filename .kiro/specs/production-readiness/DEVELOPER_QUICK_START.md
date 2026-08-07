# Developer Quick Start - Production Readiness

## 🚀 Quick Setup (5 minutes)

### 1. Run Database Migration

```bash
# Backup first!
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d).sql

# Run migration
psql $DATABASE_URL -f sql/production_readiness_migration.sql

# Verify
psql $DATABASE_URL -c "\dt" | grep -E "(price_lists|schemes|einvoice|ca_partners|ai_)"
```

### 2. Update Environment Variables

Add to `.env.local`:

```bash
# E-Invoice/E-Waybill
GSP_API_URL=https://gsp.adaequare.com
GSP_USERNAME=your_username
GSP_PASSWORD=your_password

# AI OCR (choose one)
OCR_PROVIDER=gcp
GCP_PROJECT_ID=your_project
GCP_CREDENTIALS=./credentials.json

# Feature Flags
ENABLE_AI_OCR=true
ENABLE_EINVOICE=true
ENABLE_CA_PORTAL=true
```

### 3. Install Dependencies

```bash
npm install
# All dependencies already in package.json
```

### 4. Generate Types

```bash
# Update database types
npx supabase gen types typescript --project-id your-project > types/database.ts
```

## 📁 File Structure

```
lib/services/
├── pricing-engine.ts          # NEW: Customer pricing & schemes
├── tax-engine.ts              # ENHANCED: State-wise tax rules
├── einvoice-service.ts        # NEW: E-invoice generation
├── payment-reconciliation.ts  # ENHANCED: Auto-reconciliation
└── ai/
    ├── ocr-service.ts         # NEW: Document OCR
    ├── bank-reconciliation-ai.ts  # NEW: Bank matching
    ├── demand-forecasting.ts  # NEW: Inventory forecasting
    └── anomaly-detection.ts   # NEW: Fraud detection

app/api/
├── pricing/
│   ├── customer-price/route.ts
│   └── schemes/route.ts
├── einvoice/
│   ├── generate/route.ts
│   └── cancel/route.ts
└── ai/
    ├── ocr/process/route.ts
    └── reconciliation/bank/route.ts

components/
├── pricing/
│   ├── PriceListManager.tsx
│   └── SchemeBuilder.tsx
├── ca/
│   └── FilingTaskList.tsx
└── ai/
    ├── OCRDocumentUpload.tsx
    └── BankReconciliationDashboard.tsx
```

## 🔧 Common Tasks

### Create a Price List

```typescript
import { supabase } from '@/lib/supabase';

const { data, error } = await supabase
  .from('price_lists')
  .insert({
    company_id: companyId,
    name: 'Wholesale Price List',
    effective_from: new Date(),
    is_default: false
  })
  .select()
  .single();
```

### Get Customer-Specific Price

```typescript
import { PricingEngine } from '@/lib/services/pricing-engine';

const pricing = new PricingEngine();
const price = await pricing.getCustomerPrice(
  customerId,
  productId,
  quantity
);
```

### Generate E-Invoice

```typescript
import { EInvoiceService } from '@/lib/services/einvoice-service';

const einvoice = new EInvoiceService();
const result = await einvoice.generateEInvoice(invoice);
```

### Process Invoice via OCR

```typescript
import { OCRService } from '@/lib/services/ai/ocr-service';

const ocr = new OCRService();
const extracted = await ocr.processInvoiceImage(
  file,
  companyId,
  userId
);
```

### Auto-Match Bank Transactions

```typescript
import { BankReconciliationAI } from '@/lib/services/ai/bank-reconciliation-ai';

const reconciliation = new BankReconciliationAI();
await reconciliation.importBankStatement(file, companyId);
await reconciliation.autoMatchTransactions(companyId);
```

## 🧪 Testing

### Run Tests

```bash
# Unit tests
npm test

# Integration tests
npm run test:integration

# E2E tests
npm run test:e2e

# Specific test
npm test -- pricing-engine.test.ts
```

### Test Data Setup

```sql
-- Create test company
INSERT INTO companies (name) VALUES ('Test Company') RETURNING id;

-- Create test price list
INSERT INTO price_lists (company_id, name, is_default) 
VALUES ('company-id', 'Test Prices', true);

-- Create test customer
INSERT INTO customers (company_id, name, customer_type) 
VALUES ('company-id', 'Test Customer', 'B2B');
```

## 🐛 Debugging

### Check RLS Policies

```sql
-- Verify user can see price lists
SELECT * FROM price_lists WHERE company_id = 'your-company-id';

-- Check user roles
SELECT * FROM user_roles WHERE user_id = auth.uid();
```

### View Logs

```typescript
// Enable debug logging
localStorage.setItem('debug', 'app:*');

// Check console for:
// - API calls
// - Database queries
// - Error messages
```

### Common Issues

**Issue:** Price not found
```typescript
// Check: Does customer have price_list_id?
// Check: Does product have price in that list?
// Check: Is quantity within min/max range?
```

**Issue:** E-invoice generation fails
```typescript
// Check: Is customer B2B?
// Check: Is amount above threshold?
// Check: Are GSP credentials correct?
// Check: Is GSTIN valid?
```

**Issue:** OCR low confidence
```typescript
// Check: Is image quality good?
// Check: Is document format supported?
// Check: Are OCR credentials configured?
```

## 📊 Monitoring

### Check System Health

```bash
# Database connections
psql $DATABASE_URL -c "SELECT count(*) FROM pg_stat_activity;"

# Recent errors
psql $DATABASE_URL -c "SELECT * FROM audit_logs WHERE action = 'error' ORDER BY created_at DESC LIMIT 10;"

# OCR processing stats
psql $DATABASE_URL -c "SELECT processing_status, COUNT(*) FROM ai_documents GROUP BY processing_status;"
```

### Performance Metrics

```sql
-- Slow queries
SELECT query, mean_exec_time, calls 
FROM pg_stat_statements 
ORDER BY mean_exec_time DESC 
LIMIT 10;

-- Table sizes
SELECT schemaname, tablename, pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

## 🔐 Security Checklist

- [ ] RLS policies enabled on all new tables
- [ ] API routes check authentication
- [ ] Sensitive data encrypted
- [ ] Input validation on all forms
- [ ] SQL injection prevention
- [ ] XSS protection
- [ ] CSRF tokens on mutations
- [ ] Rate limiting on APIs

## 📚 Resources

- [Integration Guide](.kiro/specs/production-readiness/INTEGRATION_GUIDE.md)
- [Database Schema](sql/production_readiness_migration.sql)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Supabase Docs](https://supabase.com/docs)

## 🆘 Getting Help

1. Check logs: `tail -f logs/app.log`
2. Check database: `psql $DATABASE_URL`
3. Check Supabase dashboard
4. Review error messages
5. Ask team on Slack

## ✅ Pre-Deployment Checklist

- [ ] All tests passing
- [ ] Database migration tested on staging
- [ ] Environment variables configured
- [ ] RLS policies verified
- [ ] Performance benchmarks met
- [ ] Security audit completed
- [ ] Documentation updated
- [ ] Rollback plan ready

---

**Ready to code!** 🎉

