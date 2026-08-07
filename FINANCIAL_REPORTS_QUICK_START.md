# Financial Reports - Quick Start Guide

## 🚀 Getting Started in 5 Minutes

### Step 1: Run Database Migration

```bash
# Connect to your Supabase database and run:
psql -h your-db-host -U postgres -d your-database -f sql/financial_reports_migration.sql
```

Or use Supabase Dashboard:
1. Go to SQL Editor
2. Copy contents of `sql/financial_reports_migration.sql`
3. Click "Run"

### Step 2: Verify Tables Created

```sql
-- Check if tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('report_schedules', 'report_history');
```

### Step 3: Access Financial Reports

Navigate to these URLs in your application:

- **Profit & Loss**: `/finance/reports/profit-loss`
- **Balance Sheet**: `/finance/reports/balance-sheet`
- **Cash Flow**: `/finance/reports/cash-flow`

### Step 4: Generate Your First Report

1. **Select Period**: Choose "This Month" or set custom dates
2. **Click "Generate Report"**: Wait for calculation
3. **Review Results**: See your financial data
4. **Export** (optional): Click PDF, Excel, or CSV button

---

## 📊 Sample Usage

### Generate Profit & Loss in Code

```typescript
import { financialReportsService } from '@/lib/services/financial-reports';

// Generate P&L for current month
const today = new Date();
const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

const report = await financialReportsService.generateProfitLoss(
  companyId,
  firstDay.toISOString().split('T')[0],
  lastDay.toISOString().split('T')[0]
);

console.log('Net Income:', report.net_income);
```

### Schedule Monthly Reports

```typescript
// Schedule P&L to run on 1st of each month at 9 AM
await financialReportsService.scheduleReport({
  company_id: companyId,
  report_type: 'profit_loss',
  schedule_name: 'Monthly P&L Report',
  frequency: 'monthly',
  day_of_month: 1,
  time: '09:00',
  recipients: ['finance@company.com'],
  format: 'pdf',
  is_active: true,
  created_by: userId
});
```

---

## ✅ Verification Checklist

- [ ] Database migration completed successfully
- [ ] Tables `report_schedules` and `report_history` exist
- [ ] Can access `/finance/reports/profit-loss` page
- [ ] Can access `/finance/reports/balance-sheet` page
- [ ] Can access `/finance/reports/cash-flow` page
- [ ] Can generate a report with sample data
- [ ] Export buttons appear on generated reports
- [ ] No console errors when generating reports

---

## 🔧 Troubleshooting

### "No data found" or Zero Balances

**Cause**: No posted journal entries in the selected period

**Solution**:
1. Ensure you have posted journal entries (not draft)
2. Check that entry dates fall within your selected period
3. Verify accounts are properly categorized by type

### Balance Sheet Doesn't Balance

**Cause**: Journal entries not balanced or incorrect account types

**Solution**:
1. Run this query to check for unbalanced entries:
```sql
SELECT id, journal_number, total_debit, total_credit
FROM journal_entries
WHERE ABS(total_debit - total_credit) > 0.01
AND status = 'posted';
```
2. Review and correct any unbalanced entries
3. Verify account types are correct in chart_of_accounts

### Cash Flow Shows No Activities

**Cause**: No cash accounts found or incorrect naming

**Solution**:
1. Ensure you have accounts with "cash" in the name
2. Check account type is set to 'asset'
3. Verify transactions have proper reference_type values

### Export Not Working

**Cause**: Export functions are placeholders

**Solution**:
- Current implementation returns JSON blobs
- For production, implement proper PDF/Excel generation
- See README for recommended libraries (jsPDF, xlsx)

---

## 📚 Additional Resources

- **Full Documentation**: `lib/services/FINANCIAL_REPORTS_README.md`
- **Completion Summary**: `TASK_34_COMPLETION_SUMMARY.md`
- **Database Schema**: `sql/financial_reports_migration.sql`
- **Service Code**: `lib/services/financial-reports.ts`

---

## 🎯 Next Steps

1. **Test with Real Data**: Generate reports with your actual financial data
2. **Customize**: Adjust account subtypes for your business needs
3. **Schedule Reports**: Set up automated monthly/quarterly reports
4. **Enhance Exports**: Implement full PDF/Excel generation
5. **Add Comparisons**: Use comparative reports for trend analysis

---

## 💡 Pro Tips

1. **Account Organization**: Use consistent account subtypes (cogs, operating, other) for accurate categorization
2. **Period Closing**: Generate reports after month-end closing for accuracy
3. **Comparative Analysis**: Compare same periods year-over-year for meaningful insights
4. **Regular Schedules**: Set up monthly reports to track performance trends
5. **Export for Analysis**: Use Excel export for detailed financial analysis

---

## 🆘 Need Help?

- Check the troubleshooting section above
- Review the full README documentation
- Examine the service implementation for calculation logic
- Contact the development team for assistance

---

**You're all set!** Start generating financial reports and gain insights into your business performance. 📈

