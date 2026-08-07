# Simplified Accounting - Quick Start Guide

## Overview

The Simplified Accounting system helps MSME owners manage their finances without accounting knowledge. Everything is explained in simple Hindi and English.

## Quick Start

### 1. Auto-Categorize Expenses

```typescript
import { simplifiedAccounting } from '@/lib/services/ai/simplified-accounting';

// Automatically categorize an expense
const category = await simplifiedAccounting.categorizeExpense('Paid electricity bill');
// Returns: 'bijli_pani'

const details = simplifiedAccounting.getCategoryDetails(category);
console.log(details.hi); // "बिजली-पानी"
console.log(details.en); // "Utilities"
```

### 2. Generate Simple Financial Summary

```typescript
// Generate monthly summary in Hindi
const summary = await simplifiedAccounting.generateSimpleSummary(
  'month',
  'hi',
  {
    revenue: 150000,
    expenses: 100000,
    profit: 50000,
    cashBalance: 75000,
    outstandingReceivables: 30000,
    outstandingPayables: 20000
  }
);

console.log(summary.summaryHindi);
// "इस महीने आपका मुनाफा ₹50,000 है। आपने ₹1,50,000 कमाए और ₹1,00,000 खर्च किए।"

console.log(summary.metrics);
// [
//   { label: 'Total Sales', labelHindi: 'कुल बिक्री', value: 150000, formatted: '₹1,50,000' },
//   { label: 'Total Expenses', labelHindi: 'कुल खर्च', value: 100000, formatted: '₹1,00,000' },
//   ...
// ]
```

### 3. Calculate Profit Margin with Explanation

```typescript
// Get profit margin with simple explanation
const margin = await simplifiedAccounting.calculateProfitMargin(
  100000, // revenue
  70000,  // cost
  'hi'    // language
);

console.log(margin.margin); // 30
console.log(margin.explanation);
// "हर ₹100 की बिक्री पर, सभी खर्च निकालने के बाद आपको ₹30.00 मुनाफा मिलता है।"
```

### 4. Explain Break-Even Point

```typescript
// Explain break-even in simple terms
const explanation = await simplifiedAccounting.explainBreakEven(
  50000,  // fixed costs
  30,     // variable cost per unit
  50,     // price per unit
  'hi'
);

console.log(explanation);
// "आपको अपने सभी खर्च निकालने के लिए 2,500 यूनिट (₹1,25,000 की बिक्री) बेचनी होगी।"
```

### 5. Generate Plain Language Reports

```typescript
import { plainLanguageReports } from '@/lib/services/ai/plain-language-reports';

// Profit & Loss Report
const plReport = await plainLanguageReports.generateProfitLossReport(
  {
    revenue: 200000,
    expenses: 140000,
    profit: 60000,
    revenueByCategory: [
      { category: 'Product A', amount: 120000 },
      { category: 'Product B', amount: 80000 }
    ],
    expensesByCategory: [
      { category: 'Purchases', amount: 100000 },
      { category: 'Rent', amount: 20000 },
      { category: 'Utilities', amount: 10000 },
      { category: 'Salaries', amount: 10000 }
    ]
  },
  'month',
  'hi'
);

console.log(plReport.summaryHindi);
// "अच्छी खबर! इस महीने आपको ₹60,000 का मुनाफा हुआ..."

console.log(plReport.insights);
// ["✓ बहुत बढ़िया! आपका मुनाफा बहुत अच्छा है।"]
```

### 6. Use Financial Glossary

```typescript
import { financialGlossary } from '@/lib/services/ai/financial-glossary';

// Get simple explanation of a term
const term = financialGlossary.getTermExplanation('profit', 'hi');

console.log(term.simpleExplanationHindi);
// "सभी खर्च निकालने के बाद जो पैसा बचता है"

console.log(term.exampleHindi);
// "आपने ₹10,000 का माल बेचा। आपका खर्च ₹7,000 था। आपका मुनाफा ₹3,000 है।"

// Get contextual example with user's data
const contextualExample = financialGlossary.generateContextualExample(
  'profit',
  { revenue: 150000, expenses: 100000 },
  'hi'
);
// "आपके व्यापार में: बिक्री ₹1,50,000, खर्च ₹1,00,000, इसलिए मुनाफा ₹50,000 है।"

// Search for terms
const results = financialGlossary.searchTerms('मुनाफा');
// Returns all terms related to profit

// Get all basic terms for beginners
const basicTerms = financialGlossary.getTermsByCategory('basic');
```

### 7. Manage Deadlines and Reminders

```typescript
import { deadlineReminders } from '@/lib/services/ai/deadline-reminders';

// Create a deadline
const gstDeadline = {
  id: '1',
  type: 'gst_filing' as const,
  title: 'GST Return Filing',
  titleHindi: 'जीएसटी रिटर्न भरना',
  dueDate: new Date('2024-01-20'),
  description: 'File GSTR-3B for December',
  descriptionHindi: 'दिसंबर के लिए GSTR-3B भरें',
  priority: 'critical' as const,
  status: 'pending' as const
};

// Generate reminder with step-by-step guidance
const reminder = deadlineReminders.generateReminder(gstDeadline, 'hi');

console.log(reminder.messageHindi);
// "⚠️ जीएसटी रिटर्न भरना 5 दिन में होना है। दिसंबर के लिए GSTR-3B भरें"

console.log(reminder.actionStepsHindi);
// [
//   { step: 1, instruction: "रिपोर्ट → जीएसटी रिपोर्ट पर जाएं", completed: false },
//   { step: 2, instruction: "अपनी बिक्री और खरीद देखें", completed: false },
//   ...
// ]

// Get daily summary
const summary = deadlineReminders.generateDailySummary(allDeadlines, 'hi');
console.log(summary);
// "📅 आज की डेडलाइन सारांश\n\n⚠️ 2 काम समय से पहले होने थे:..."
```

## Common Use Cases

### Use Case 1: Monthly Financial Review

```typescript
// 1. Generate summary
const summary = await simplifiedAccounting.generateSimpleSummary(
  'month',
  'hi',
  monthlyData
);

// 2. Generate detailed reports
const plReport = await plainLanguageReports.generateProfitLossReport(
  plData,
  'month',
  'hi'
);

const bsReport = await plainLanguageReports.generateBalanceSheetReport(
  bsData,
  'hi'
);

// 3. Show to user with insights
displayReport(summary, plReport, bsReport);
```

### Use Case 2: Expense Tracking

```typescript
// Auto-categorize expenses as they're entered
const expenses = [
  'Electricity bill - ₹2,000',
  'Rent payment - ₹15,000',
  'Bought stock from supplier - ₹50,000',
  'Paid salaries - ₹30,000'
];

for (const expense of expenses) {
  const category = await simplifiedAccounting.categorizeExpense(expense);
  const details = simplifiedAccounting.getCategoryDetails(category);
  
  console.log(`${expense} → ${details.hi}`);
}

// Get expense breakdown
const breakdown = await simplifiedAccounting.getExpenseBreakdown(
  transactions,
  'hi'
);
```

### Use Case 3: Deadline Management

```typescript
// Get all critical deadlines
const critical = deadlineReminders.getCriticalDeadlines(allDeadlines);

// Send reminders for each
for (const deadline of critical) {
  const reminder = deadlineReminders.generateReminder(deadline, 'hi');
  
  // Send via notification system
  await sendNotification({
    title: reminder.deadline.titleHindi,
    message: reminder.messageHindi,
    actionSteps: reminder.actionStepsHindi
  });
}

// Generate and send daily summary
const dailySummary = deadlineReminders.generateDailySummary(allDeadlines, 'hi');
await sendMorningSummary(dailySummary);
```

### Use Case 4: Financial Education

```typescript
// Show glossary to help users learn
const basicTerms = financialGlossary.getTermsByCategory('basic');

// Display each term with explanation
for (const term of basicTerms) {
  displayTerm({
    term: term.termHindi,
    explanation: term.simpleExplanationHindi,
    example: term.exampleHindi
  });
}

// Provide contextual help
function showHelp(term: string, userData: any) {
  const explanation = financialGlossary.getTermExplanation(term, 'hi');
  const contextualExample = financialGlossary.generateContextualExample(
    term,
    userData,
    'hi'
  );
  
  return {
    explanation: explanation?.simpleExplanationHindi,
    example: contextualExample
  };
}
```

## Integration with UI

### Display Financial Summary

```tsx
import { simplifiedAccounting } from '@/lib/services/ai/simplified-accounting';

function FinancialSummary({ data, language }) {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    async function loadSummary() {
      const result = await simplifiedAccounting.generateSimpleSummary(
        'month',
        language,
        data
      );
      setSummary(result);
    }
    loadSummary();
  }, [data, language]);

  if (!summary) return <Loading />;

  return (
    <div>
      <h2>{language === 'hi' ? summary.titleHindi : summary.title}</h2>
      <p>{language === 'hi' ? summary.summaryHindi : summary.summary}</p>
      
      <div className="metrics">
        {summary.metrics.map(metric => (
          <MetricCard
            key={metric.label}
            label={language === 'hi' ? metric.labelHindi : metric.label}
            value={metric.formatted}
            trend={metric.trend}
          />
        ))}
      </div>
    </div>
  );
}
```

### Display Deadline Reminders

```tsx
import { deadlineReminders } from '@/lib/services/ai/deadline-reminders';

function DeadlineList({ deadlines, language }) {
  const upcoming = deadlineReminders.getUpcomingDeadlines(deadlines, 7);

  return (
    <div>
      <h3>{language === 'hi' ? 'आने वाली डेडलाइन' : 'Upcoming Deadlines'}</h3>
      {upcoming.map(deadline => {
        const reminder = deadlineReminders.generateReminder(deadline, language);
        
        return (
          <DeadlineCard
            key={deadline.id}
            title={language === 'hi' ? deadline.titleHindi : deadline.title}
            message={language === 'hi' ? reminder.messageHindi : reminder.message}
            urgency={reminder.urgency}
            steps={language === 'hi' ? reminder.actionStepsHindi : reminder.actionSteps}
          />
        );
      })}
    </div>
  );
}
```

### Financial Glossary Help

```tsx
import { financialGlossary } from '@/lib/services/ai/financial-glossary';

function FinancialTermHelp({ term, businessData, language }) {
  const termData = financialGlossary.getTermExplanation(term, language);
  const example = financialGlossary.generateContextualExample(
    term,
    businessData,
    language
  );

  if (!termData) return null;

  return (
    <div className="help-popup">
      <h4>{language === 'hi' ? termData.termHindi : termData.term}</h4>
      <p className="simple">
        {language === 'hi' 
          ? termData.simpleExplanationHindi 
          : termData.simpleExplanation}
      </p>
      <p className="detailed">
        {language === 'hi' 
          ? termData.detailedExplanationHindi 
          : termData.detailedExplanation}
      </p>
      <div className="example">
        <strong>{language === 'hi' ? 'उदाहरण:' : 'Example:'}</strong>
        <p>{example}</p>
      </div>
    </div>
  );
}
```

## Tips

1. **Always check user's language preference** before generating content
2. **Use contextual examples** with actual business data when available
3. **Show step-by-step guidance** for complex tasks
4. **Provide visual feedback** with charts and graphs
5. **Send timely reminders** for deadlines (7 days, 3 days, 1 day before)
6. **Keep explanations simple** - avoid technical jargon
7. **Use familiar terms** - "मुनाफा" instead of "लाभ", "बाकी" instead of "बकाया"

## Next Steps

1. Integrate with your financial data
2. Set up deadline tracking
3. Configure notification preferences
4. Customize categories for your business
5. Add business-specific terms to glossary

## Support

For more details, see:
- [Simplified Accounting README](./lib/services/ai/SIMPLIFIED_ACCOUNTING_README.md)
- [AI Services Documentation](./lib/services/ai/README.md)
