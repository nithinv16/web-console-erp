# AI Conversational Assistant - Quick Start Guide

Get started with the AI Conversational Assistant powered by Claude 4.1 in minutes.

## Overview

The AI Conversational Assistant provides intelligent, context-aware help for all ERP operations using natural language conversations.

## Quick Setup

### 1. Database Migration

Run the conversation storage migration:

```bash
psql -U postgres -d your_database -f sql/ai_conversations_migration.sql
```

### 2. Environment Variables

Ensure AWS credentials are configured in `.env.local`:

```env
# AWS Configuration (already set)
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-south-1

# DynamoDB Tables
DYNAMODB_CACHE_TABLE=erp-ai-cache
DYNAMODB_COST_TABLE=erp-ai-costs

# Bedrock Configuration
AWS_BEDROCK_MODEL_ID=anthropic.claude-v4-1
```

### 3. Access the Assistant

Navigate to `/assistant` in your application to start chatting!

## Basic Usage

### Starting a Conversation

1. Go to **AI Assistant** page
2. Type your question in the input field
3. Press Enter or click Send
4. View the response with suggestions and actions

### Example Queries

**Inventory Management:**
```
"Show me products with low stock"
"How do I create a stock adjustment?"
"What's the current inventory value?"
```

**Sales Operations:**
```
"Create a new sales order for customer ABC"
"Show me today's sales summary"
"How do I convert a quotation to an order?"
```

**Financial Reports:**
```
"Generate profit and loss statement for last month"
"Show me outstanding invoices"
"How do I reconcile bank statements?"
```

**GST Compliance:**
```
"Help me file GSTR-1 return"
"Show GST liability for this quarter"
"How do I generate e-invoice?"
```

## Features

### 1. Context-Aware Responses

The assistant understands your role and current module:

```
User: "Show me the dashboard"
Assistant: "Based on your role as Sales Manager, here's your Sales Dashboard..."
[ACTION: navigate|View Sales Dashboard|{"path": "/dashboard/sales"}]
```

### 2. Action Buttons

Click suggested actions to navigate or perform operations:

- **Navigate**: Go to specific pages
- **Create**: Open creation forms
- **Query**: Execute data queries
- **Report**: Generate reports

### 3. Smart Suggestions

Get relevant follow-up questions:

```
After asking about sales orders:
- "How do I track order status?"
- "Can I create orders from quotations?"
- "How do I add products to an order?"
```

### 4. Multi-Turn Conversations

Have natural back-and-forth conversations:

```
User: "Show me inventory report"
Assistant: "I can show you various inventory reports. Which one would you like?"
User: "Stock valuation"
Assistant: "Here's your stock valuation report..."
```

### 5. Conversation History

- View past conversations in the sidebar
- Resume previous conversations
- Delete old conversations
- Search conversation history

## Advanced Features

### Streaming Responses

Enable streaming for real-time responses:

```typescript
const response = await fetch('/api/assistant/chat', {
  method: 'POST',
  body: JSON.stringify({
    message: 'Explain inventory valuation methods',
    stream: true,
  }),
});
```

### Context Customization

Provide additional context for better responses:

```typescript
{
  message: 'Show me the report',
  context: {
    currentModule: 'inventory',
    userRole: 'warehouse_manager',
    language: 'Hindi',
  }
}
```

### Programmatic Usage

Use the assistant in your code:

```typescript
import { ConversationalAssistant } from '@/lib/services/aws/conversational-assistant';

const response = await assistant.chat({
  message: 'Get top 10 selling products',
  userId: user.id,
  companyId: company.id,
});

console.log(response.message);
response.actions?.forEach(action => {
  // Handle actions programmatically
});
```

## UI Components

### ChatInterface Component

```tsx
import ChatInterface from '@/components/assistant/ChatInterface';

<ChatInterface
  conversationId={conversationId}
  onConversationChange={(id) => setConversationId(id)}
  context={{
    currentModule: 'sales',
    language: 'English',
  }}
/>
```

### Embedding in Other Pages

Add assistant to any page:

```tsx
import { useState } from 'react';
import { Fab, Dialog } from '@mui/material';
import { SmartToy } from '@mui/icons-material';
import ChatInterface from '@/components/assistant/ChatInterface';

function MyPage() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Fab
        color="primary"
        onClick={() => setOpen(true)}
        sx={{ position: 'fixed', bottom: 16, right: 16 }}
      >
        <SmartToy />
      </Fab>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="md" fullWidth>
        <ChatInterface context={{ currentModule: 'inventory' }} />
      </Dialog>
    </>
  );
}
```

## Tips for Best Results

### 1. Be Specific

❌ "Show me data"
✅ "Show me sales data for last month"

### 2. Provide Context

❌ "Create an order"
✅ "Create a sales order for customer ABC Corp with 100 units of Product XYZ"

### 3. Use Follow-Up Questions

```
User: "Show me inventory report"
Assistant: "Which type of inventory report?"
User: "Stock aging"
Assistant: "Here's your stock aging report..."
```

### 4. Try Suggested Actions

Click action buttons for quick navigation and operations.

### 5. Use Natural Language

You don't need to use technical terms:
- "Show me money we owe" → Accounts Payable
- "Products running low" → Low Stock Report
- "Today's sales" → Daily Sales Summary

## Common Use Cases

### 1. Quick Data Lookup

```
"Show me customer ABC's order history"
"What's the stock level for Product XYZ?"
"List all pending invoices"
```

### 2. Step-by-Step Guidance

```
"How do I create a purchase order?"
"Walk me through GST filing process"
"How do I set up a new warehouse?"
```

### 3. Report Generation

```
"Generate sales report for last quarter"
"Show me profit and loss statement"
"Create inventory valuation report"
```

### 4. Troubleshooting

```
"Why is my invoice not generating?"
"How do I fix GST calculation errors?"
"What's wrong with my stock adjustment?"
```

### 5. Learning & Training

```
"Explain FIFO inventory method"
"What is e-way bill?"
"How does GST input tax credit work?"
```

## Performance & Costs

### Response Times
- Typical response: 1-2 seconds
- Streaming first token: <500ms
- Cached responses: <100ms

### Cost Optimization
- Common queries are cached
- Efficient token usage
- Smart context management
- Target: <$2 per user per month

### Usage Limits
- No hard limits on queries
- Automatic throttling at budget thresholds
- Fair usage policy applies

## Troubleshooting

### Slow Responses

**Issue**: Assistant takes too long to respond

**Solutions:**
1. Check internet connection
2. Try refreshing the page
3. Clear conversation and start new
4. Check AWS service status

### Incorrect Responses

**Issue**: Assistant provides wrong information

**Solutions:**
1. Rephrase your question
2. Provide more context
3. Use specific terms
4. Try breaking down complex queries

### Actions Not Working

**Issue**: Action buttons don't work

**Solutions:**
1. Check your permissions
2. Verify you're logged in
3. Refresh the page
4. Report the issue

## Keyboard Shortcuts

- **Enter**: Send message
- **Shift + Enter**: New line in message
- **Ctrl/Cmd + K**: Focus input
- **Esc**: Close assistant dialog

## Privacy & Security

### Data Protection
- All conversations are encrypted
- Only you can see your conversations
- Conversations auto-delete after 90 days
- No data shared with third parties

### What's Stored
- Your messages and responses
- Conversation metadata
- Usage statistics
- Performance metrics

### What's NOT Stored
- Sensitive financial data
- Customer personal information
- Payment details
- Passwords or credentials

## Getting Help

### In-App Help
- Type "help" to get assistance
- Ask "what can you do?" for capabilities
- Use "examples" to see sample queries

### Support
- Check the README for detailed documentation
- Review CloudWatch logs for errors
- Contact support for persistent issues

## Next Steps

1. **Explore Features**: Try different types of queries
2. **Learn Shortcuts**: Use action buttons and suggestions
3. **Customize Context**: Set your preferred language and module
4. **Provide Feedback**: Help us improve the assistant
5. **Share Tips**: Help colleagues get started

## Feedback

We're constantly improving the assistant. Share your feedback:
- Rate responses (coming soon)
- Report incorrect information
- Suggest new features
- Share success stories

---

**Ready to get started?** Go to `/assistant` and ask your first question!
