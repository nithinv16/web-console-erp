# AI Conversational Assistant

Intelligent conversational interface powered by Claude 4.1 from AWS Bedrock for comprehensive ERP assistance.

## Features

### Core Capabilities
- **Natural Language Understanding**: Understands business queries in plain language
- **Context-Aware Responses**: Maintains conversation context across multiple turns
- **Multi-Turn Dialogues**: Supports complex conversations with follow-up questions
- **Business-Specific Knowledge**: Trained on ERP operations and workflows
- **Action Suggestions**: Provides actionable recommendations with direct links
- **Smart Suggestions**: Offers relevant follow-up questions and topics

### Advanced Features
- **Streaming Responses**: Real-time response generation for better UX
- **Conversation History**: Persistent conversation storage and retrieval
- **Multi-Language Support**: Responds in user's preferred language
- **Role-Based Context**: Adapts responses based on user role and permissions
- **Module-Specific Help**: Contextual assistance based on current module
- **Cost Optimization**: Intelligent caching and token management

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Chat Interface (UI)                       │
│  - Message display                                           │
│  - Input handling                                            │
│  - Action buttons                                            │
│  - Suggestions chips                                         │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                  API Routes (/api/assistant)                 │
│  - /chat: Send messages                                      │
│  - /history: Get conversation history                        │
│  - /conversations: List conversations                        │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│            ConversationalAssistant Service                   │
│  - Context management                                        │
│  - Prompt engineering                                        │
│  - Response parsing                                          │
│  - Action extraction                                         │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                  Bedrock Client (Claude 4.1)                 │
│  - Model invocation                                          │
│  - Streaming support                                         │
│  - Token tracking                                            │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    AWS Bedrock Service                       │
│  - Claude 4.1 model                                          │
│  - High-quality responses                                    │
│  - Advanced reasoning                                        │
└─────────────────────────────────────────────────────────────┘
```

## Usage

### Basic Chat

```typescript
import { ConversationalAssistant } from '@/lib/services/aws/conversational-assistant';

const assistant = new ConversationalAssistant(
  bedrockClient,
  cache,
  costTracker
);

// Send a message
const response = await assistant.chat({
  message: 'Show me today\'s sales summary',
  userId: 'user-123',
  companyId: 'company-456',
  context: {
    currentModule: 'sales',
    userRole: 'sales_manager',
    language: 'English',
  },
});

console.log(response.message);
console.log(response.suggestions);
console.log(response.actions);
```

### Streaming Chat

```typescript
// Stream responses for real-time interaction
for await (const chunk of assistant.chatStream({
  message: 'Explain the inventory valuation methods',
  userId: 'user-123',
  companyId: 'company-456',
})) {
  process.stdout.write(chunk);
}
```

### Conversation Management

```typescript
// Get conversation history
const history = await assistant.getConversationHistory('conv_123');

// Clear conversation
await assistant.clearConversation('conv_123');
```

## API Endpoints

### POST /api/assistant/chat

Send a message to the AI assistant.

**Request:**
```json
{
  "message": "How do I create a sales order?",
  "conversationId": "conv_123",
  "context": {
    "currentModule": "sales",
    "language": "English"
  },
  "stream": false
}
```

**Response:**
```json
{
  "message": "To create a sales order, follow these steps:\n1. Navigate to Sales > Orders\n2. Click 'New Order'\n3. Select customer\n4. Add products\n5. Review and save",
  "conversationId": "conv_123",
  "suggestions": [
    "How do I add products to an order?",
    "Can I create orders from quotations?",
    "How do I track order status?"
  ],
  "actions": [
    {
      "type": "navigate",
      "label": "Go to Sales Orders",
      "data": { "path": "/sales/orders" }
    },
    {
      "type": "create",
      "label": "Create New Order",
      "data": { "type": "sales_order" }
    }
  ],
  "confidence": 0.9,
  "metadata": {
    "tokensUsed": 245,
    "model": "anthropic.claude-v4-1"
  }
}
```

### GET /api/assistant/history

Get conversation history.

**Query Parameters:**
- `conversationId`: Conversation ID (required)
- `limit`: Maximum messages to return (default: 50)

**Response:**
```json
{
  "messages": [
    {
      "message_type": "user",
      "content": "Show me sales report",
      "created_at": "2024-01-26T10:00:00Z"
    },
    {
      "message_type": "assistant",
      "content": "Here's your sales report...",
      "created_at": "2024-01-26T10:00:05Z",
      "metadata": {
        "suggestions": ["View detailed breakdown", "Export to Excel"]
      }
    }
  ]
}
```

### GET /api/assistant/conversations

List user's conversations.

**Query Parameters:**
- `limit`: Maximum conversations to return (default: 20)
- `offset`: Pagination offset (default: 0)

**Response:**
```json
{
  "conversations": [
    {
      "conversationId": "conv_123",
      "lastMessage": "Thank you for the help!",
      "lastMessageAt": "2024-01-26T10:30:00Z"
    }
  ]
}
```

## UI Components

### ChatInterface

Main chat interface component with message display, input, and actions.

```tsx
import ChatInterface from '@/components/assistant/ChatInterface';

<ChatInterface
  conversationId="conv_123"
  onConversationChange={(id) => console.log('New conversation:', id)}
  context={{
    currentModule: 'inventory',
    language: 'English',
  }}
/>
```

**Features:**
- Message bubbles with avatars
- Typing indicators
- Action buttons
- Suggestion chips
- Copy message functionality
- Auto-scroll to latest message
- Keyboard shortcuts (Enter to send)

## System Prompts

The assistant uses context-aware system prompts that include:

1. **Role Definition**: ERP assistant capabilities
2. **Business Context**: Current module, user role
3. **Language Preference**: User's preferred language
4. **Guidelines**: Response format, action syntax
5. **Best Practices**: Proactive suggestions, step-by-step guidance

## Action Format

Actions are embedded in responses using special syntax:

```
[ACTION: type|label|data]
```

**Example:**
```
[ACTION: navigate|View Sales Dashboard|{"path": "/dashboard/sales"}]
[ACTION: create|Create New Invoice|{"type": "invoice"}]
[ACTION: query|Show Top Products|{"query": "top_products", "limit": 10}]
```

## Conversation Context

The assistant maintains context including:

- **Message History**: Last 10 messages for context
- **User Information**: Role, permissions, preferences
- **Business Context**: Current module, company settings
- **Metadata**: Language, timezone, custom fields

## Cost Optimization

### Caching Strategy
- System prompts cached for 24 hours
- Common queries cached for 1 hour
- User-specific responses not cached
- Cache hit rate target: >70%

### Token Management
- Maximum 2000 tokens per response
- Context trimmed to last 10 messages
- Efficient prompt engineering
- Cost tracking per conversation

### Budget Controls
- Daily cost limits per user
- Monthly budget alerts
- Automatic throttling at thresholds
- Cost attribution by department

## Performance Metrics

### Target Metrics
- Response time: <2 seconds (95th percentile)
- Streaming latency: <500ms first token
- Cache hit rate: >70%
- Error rate: <1%
- User satisfaction: >4.5/5

### Monitoring
- CloudWatch metrics integration
- Real-time performance dashboards
- Alert system for degraded performance
- Cost tracking and reporting

## Security & Privacy

### Data Protection
- All conversations encrypted at rest
- TLS encryption in transit
- PII detection and redaction
- Audit logging for compliance

### Access Control
- User authentication required
- Company-level data isolation
- Role-based response filtering
- Conversation ownership validation

## Best Practices

### For Users
1. Be specific in your questions
2. Provide context when needed
3. Use follow-up questions for clarification
4. Try suggested actions for quick navigation
5. Clear old conversations periodically

### For Developers
1. Implement proper error handling
2. Monitor token usage and costs
3. Cache common queries aggressively
4. Test with various user roles
5. Validate action data before execution

## Troubleshooting

### Common Issues

**Slow Responses**
- Check AWS Bedrock service status
- Verify network connectivity
- Review CloudWatch metrics
- Check cache hit rate

**Incorrect Responses**
- Review system prompt configuration
- Check conversation context
- Verify user role and permissions
- Test with different phrasings

**High Costs**
- Review caching effectiveness
- Check for repeated queries
- Optimize prompt length
- Implement rate limiting

## Future Enhancements

- [ ] Voice input/output integration
- [ ] Multi-modal support (images, documents)
- [ ] Proactive notifications and suggestions
- [ ] Integration with workflow automation
- [ ] Custom training on company data
- [ ] Advanced analytics and insights
- [ ] Mobile app support
- [ ] Offline mode with sync

## Support

For issues or questions:
- Check CloudWatch logs
- Review conversation history
- Contact AWS support for Bedrock issues
- Submit feedback through the UI

## License

Proprietary - Internal use only
