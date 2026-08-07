# Design Document: Indian Retail/Distributor Pricing & Scheme Management

## Overview

This document provides a comprehensive technical design for a production-ready pricing and scheme management system tailored for Indian retailers, distributors, and small manufacturers. The system implements a rule-driven pricing engine with transparent audit trails, complex scheme management, B2B/B2C workflows, GST compliance, and real-time integrations with Indian payment gateways and WhatsApp Business API.

**Key Design Principles:**
- Zero mock implementations - all features fully functional
- Real-time integrations with external APIs (GST portal, payment gateways, WhatsApp)
- Deterministic rule evaluation with complete audit trails
- Offline-first architecture for POS and mobile apps
- Performance optimized for 1M+ transactions
- Production-grade error handling and monitoring

## Architecture

### System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Client Layer                              │
├─────────────────────────────────────────────────────────────────┤
│  Web App (Next.js)  │  Mobile App (PWA)  │  POS Terminal       │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                     API Gateway Layer                            │
├─────────────────────────────────────────────────────────────────┤
│  Authentication  │  Rate Limiting  │  Request Validation        │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                    Application Layer                             │
├─────────────────────────────────────────────────────────────────┤
│  Pricing Engine  │  Scheme Manager  │  Invoice Generator        │
│  Credit Control  │  Tax Calculator  │  Audit Logger             │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                    Integration Layer                             │
├─────────────────────────────────────────────────────────────────┤
│  GST Portal API  │  Payment Gateways  │  WhatsApp Business API │
│  E-Invoice GSP   │  E-Waybill API     │  SMS Gateway           │
└─────────────────────────────────────────────────────────────────┘
                              │
┌─────────────────────────────────────────────────────────────────┐
│                      Data Layer                                  │
├─────────────────────────────────────────────────────────────────┤
│  PostgreSQL (Supabase)  │  Redis Cache  │  IndexedDB (Offline) │
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

**Frontend:**
- Next.js 14+ with App Router
- React 18+ with TypeScript
- Material-UI (MUI) for components
- PWA with service workers for offline support
- IndexedDB for local storage

**Backend:**
- Next.js API Routes
- Supabase (PostgreSQL) for database
- Redis for caching and session management
- Real-time subscriptions via Supabase

**External Integrations:**
- GST Portal via GSP (GST Suvidha Provider) API
- Razorpay, Paytm, PhonePe, UPI payment SDKs
- WhatsApp Business API (official)
- SMS gateway (Twilio/MSG91)

**Infrastructure:**
- Vercel for hosting (or self-hosted)
- CDN for static assets
- Background job processing (Vercel Cron or BullMQ)

## Components and Interfaces

### 1. Pricing Engine

**Purpose:** Core component that evaluates pricing rules in real-time with complete audit trails.

**Key Classes:**

```typescript
interface PricingEngine {
  evaluatePrice(context: PricingContext): PricingResult;
  getPriceTrace(transactionId: string): PriceTrace[];
  validateRules(rules: PricingRule[]): ValidationResult;
}

interface PricingContext {
  productId: string;
  customerId: string;
  quantity: number;
  uom: string;
  transactionDate: Date;
  warehouseId?: string;
}

interface PricingResult {
  finalPrice: number;
  basePrice: number;
  appliedRules: AppliedRule[];
  discounts: Discount[];
  margin: number;
  marginPercentage: number;
  requiresApproval: boolean;
  trace: PriceTrace[];
}
```

**Implementation Details:**
- Rule evaluation order: Customer-specific > Group > Region > Global
- Priority-based rule application with conflict resolution
- Negative margin detection with configurable thresholds
- Real-time rule validation before activation
- Complete audit trail for every pricing decision



### 2. Scheme Management System

**Purpose:** Declarative scheme definition and runtime evaluation with budget tracking.

**Key Classes:**

```typescript
interface SchemeManager {
  createScheme(scheme: SchemeDefinition): Promise<Scheme>;
  evaluateSchemes(context: SchemeContext): SchemeResult[];
  checkBudget(schemeId: string): BudgetStatus;
  previewScheme(scheme: SchemeDefinition, testData: TestData): PreviewResult;
}

interface SchemeDefinition {
  id: string;
  name: string;
  type: SchemeType; // VOLUME_DISCOUNT | BUY_X_GET_Y | PERCENTAGE_OFF | etc.
  conditions: SchemeCondition[];
  actions: SchemeAction[];
  stackingRules: StackingRule;
  budget?: BudgetConfig;
  validity: DateRange;
  customerCaps?: CustomerCapConfig;
}

interface SchemeCondition {
  type: 'PRODUCT' | 'CUSTOMER_GROUP' | 'QUANTITY' | 'VALUE' | 'DATE';
  operator: 'EQUALS' | 'IN' | 'GREATER_THAN' | 'BETWEEN';
  value: any;
}

interface SchemeAction {
  type: 'DISCOUNT_PERCENTAGE' | 'DISCOUNT_FIXED' | 'FREE_QUANTITY' | 'FREE_PRODUCT';
  value: number;
  targetProduct?: string;
}
```

**Implementation Details:**
- Template-based scheme creation from 20 pre-built templates
- Real-time budget tracking with alerts at 80%, 90%, 100%
- Per-customer cap enforcement
- Stacking rule engine (exclusive, combinable, priority-based)
- Dry-run mode for testing schemes before activation

### 3. Invoice Generation System

**Purpose:** Multi-format invoice generation with B2B/B2C workflows and e-invoice integration.

**Key Classes:**

```typescript
interface InvoiceGenerator {
  createInvoice(data: InvoiceData): Promise<Invoice>;
  generateEInvoice(invoiceId: string): Promise<EInvoiceResult>;
  generateEWaybill(invoiceId: string, transport: TransportDetails): Promise<EWaybillResult>;
  getInvoicePDF(invoiceId: string, template: InvoiceTemplate): Promise<Buffer>;
}

interface InvoiceData {
  customerId: string;
  type: 'B2B' | 'B2C';
  items: InvoiceItem[];
  paymentTerms?: PaymentTerms;
  transportDetails?: TransportDetails;
}

interface EInvoiceResult {
  irn: string;
  ackNo: string;
  ackDate: Date;
  signedInvoice: string;
  signedQRCode: string;
  status: 'SUCCESS' | 'FAILED';
  errors?: string[];
}
```

**Implementation Details:**
- Automatic template selection based on transaction type
- Real-time GSTIN validation via GST portal API
- E-invoice generation via GSP API (NIC integration)
- E-waybill generation with Part-A and Part-B workflows
- PDF generation with QR codes and digital signatures
- Automatic GSTR-1 classification



### 4. Credit Control System

**Purpose:** Real-time credit limit enforcement with aging analysis and automated reminders.

**Key Classes:**

```typescript
interface CreditController {
  checkCreditLimit(customerId: string, amount: number): CreditCheckResult;
  getAgingAnalysis(customerId: string): AgingBuckets;
  sendPaymentReminder(customerId: string, type: ReminderType): Promise<void>;
  calculateInterest(customerId: string): InterestCalculation;
}

interface CreditCheckResult {
  allowed: boolean;
  currentOutstanding: number;
  creditLimit: number;
  availableCredit: number;
  overdueAmount: number;
  requiresApproval: boolean;
  reason?: string;
}

interface AgingBuckets {
  current: number;      // 0-30 days
  bucket30: number;     // 31-60 days
  bucket60: number;     // 61-90 days
  bucket90Plus: number; // 90+ days
  total: number;
}
```

**Implementation Details:**
- Real-time credit limit checks before order confirmation
- Automatic aging calculation with daily updates
- Multi-channel reminders (WhatsApp, SMS, Email)
- Interest calculation on overdue amounts
- Manager override workflow with approval tracking
- Integration with payment gateway for automatic reconciliation

### 5. Tax Calculation Engine

**Purpose:** State-wise GST calculation with automatic intrastate/interstate detection.

**Key Classes:**

```typescript
interface TaxCalculator {
  calculateTax(context: TaxContext): TaxResult;
  getApplicableRates(hsnCode: string, state: string): TaxRates;
  validateGSTIN(gstin: string): Promise<GSTINValidation>;
  determineSupplyType(seller: Location, buyer: Location): SupplyType;
}

interface TaxContext {
  sellerState: string;
  buyerState: string;
  hsnCode: string;
  amount: number;
  transactionType: 'B2B' | 'B2C';
  isReverseCharge: boolean;
  isSEZ: boolean;
}

interface TaxResult {
  supplyType: 'INTRASTATE' | 'INTERSTATE';
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
  taxBreakup: TaxBreakup[];
}
```

**Implementation Details:**
- Master table of 36 Indian states/UTs with tax rules
- Automatic CGST+SGST vs IGST determination
- HSN-based rate lookup with state-specific variations
- Special handling for SEZ, reverse charge, composition scheme
- Real-time GSTIN validation via GST portal API
- PIN code validation against state boundaries



### 6. Payment Gateway Integration

**Purpose:** Real integration with major Indian payment gateways for seamless payment collection.

**Key Classes:**

```typescript
interface PaymentGatewayManager {
  createPaymentLink(invoice: Invoice): Promise<PaymentLink>;
  processPayment(paymentData: PaymentData): Promise<PaymentResult>;
  verifyPayment(paymentId: string): Promise<PaymentVerification>;
  initiateRefund(paymentId: string, amount: number): Promise<RefundResult>;
  reconcileSettlements(date: Date): Promise<SettlementReport>;
}

interface PaymentLink {
  url: string;
  qrCode: string;
  upiId?: string;
  expiryTime: Date;
  paymentId: string;
}

interface PaymentResult {
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  paymentId: string;
  gatewayTransactionId: string;
  amount: number;
  fees: number;
  netAmount: number;
  paymentMethod: string;
  timestamp: Date;
}
```

**Implementation Details:**
- **Razorpay Integration:** Full SDK integration with webhook handling
- **Paytm Integration:** Business API with QR code generation
- **PhonePe Integration:** Merchant API with UPI deep linking
- **UPI Integration:** Direct UPI intent generation and verification
- **Automatic Reconciliation:** Daily settlement matching with bank deposits
- **Split Payments:** Support for partial payments across multiple modes
- **Refund Management:** Automated refund processing with status tracking

### 7. WhatsApp Business Integration

**Purpose:** Official WhatsApp Business API integration for customer communication.

**Key Classes:**

```typescript
interface WhatsAppManager {
  sendInvoice(customerId: string, invoiceId: string): Promise<MessageResult>;
  sendPaymentReminder(customerId: string, amount: number): Promise<MessageResult>;
  sendOrderConfirmation(orderId: string): Promise<MessageResult>;
  processIncomingMessage(webhook: WhatsAppWebhook): Promise<void>;
  shareCatalog(customerId: string): Promise<MessageResult>;
}

interface MessageResult {
  messageId: string;
  status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
  timestamp: Date;
  cost: number;
}

interface WhatsAppWebhook {
  from: string;
  message: string;
  messageType: 'text' | 'image' | 'document';
  timestamp: Date;
}
```

**Implementation Details:**
- **Official API Integration:** WhatsApp Business API (not unofficial libraries)
- **Template Messages:** Pre-approved templates for invoices, reminders, confirmations
- **Interactive Messages:** Buttons for payment links, order status, catalog browsing
- **Media Sharing:** PDF invoices, product images, catalog documents
- **Webhook Processing:** Real-time message status updates and customer responses
- **Chatbot Integration:** Automated responses for common queries
- **Broadcast Lists:** Bulk messaging for promotions and announcements

### 8. Mobile App Architecture (Offline-First)

**Purpose:** Native-like mobile experience with offline capabilities for field sales and POS.

**Key Components:**

```typescript
interface OfflineManager {
  syncData(): Promise<SyncResult>;
  queueTransaction(transaction: Transaction): Promise<string>;
  resolveConflicts(conflicts: DataConflict[]): Promise<void>;
  getOfflineCapabilities(): OfflineCapabilities;
}

interface SyncResult {
  uploaded: number;
  downloaded: number;
  conflicts: DataConflict[];
  errors: SyncError[];
  lastSyncTime: Date;
}

interface DataConflict {
  type: 'INVENTORY' | 'CUSTOMER' | 'PRICING';
  localData: any;
  serverData: any;
  resolution: 'SERVER_WINS' | 'CLIENT_WINS' | 'MERGE';
}
```

**Implementation Details:**
- **PWA with Service Workers:** Offline-first architecture using service workers
- **IndexedDB Storage:** Local database for transactions, products, customers
- **Background Sync:** Automatic sync when connection is restored
- **Conflict Resolution:** Deterministic merge rules for data conflicts
- **Camera Integration:** Barcode scanning, photo capture, document scanning
- **GPS Integration:** Location tracking for van sales and delivery
- **Bluetooth/USB Support:** Hardware integration for printers and scanners

## Data Models

### Core Database Schema

```sql
-- Pricing Engine Tables
CREATE TABLE price_lists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL, -- 'GLOBAL', 'REGION', 'CUSTOMER_GROUP', 'CUSTOMER'
  scope_id UUID, -- References customer_id, customer_group_id, or region_id
  effective_from DATE NOT NULL,
  effective_to DATE,
  priority INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE price_list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  price_list_id UUID REFERENCES price_lists(id),
  product_id UUID REFERENCES products(id),
  base_price DECIMAL(15,4) NOT NULL,
  min_quantity INTEGER DEFAULT 1,
  max_quantity INTEGER,
  uom VARCHAR(50) NOT NULL,
  margin_percentage DECIMAL(5,2),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Scheme Management Tables
CREATE TABLE schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL, -- 'VOLUME_DISCOUNT', 'BUY_X_GET_Y', etc.
  description TEXT,
  conditions JSONB NOT NULL,
  actions JSONB NOT NULL,
  stacking_rules JSONB,
  budget_amount DECIMAL(15,2),
  budget_used DECIMAL(15,2) DEFAULT 0,
  valid_from DATE NOT NULL,
  valid_to DATE NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE scheme_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scheme_id UUID REFERENCES schemes(id),
  invoice_id UUID REFERENCES invoices(id),
  customer_id UUID REFERENCES customers(id),
  discount_amount DECIMAL(15,2) NOT NULL,
  free_quantity INTEGER DEFAULT 0,
  applied_at TIMESTAMP DEFAULT NOW()
);

-- Tax Management Tables
CREATE TABLE tax_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hsn_code VARCHAR(20) NOT NULL,
  state_code VARCHAR(10) NOT NULL,
  cgst_rate DECIMAL(5,2) NOT NULL,
  sgst_rate DECIMAL(5,2) NOT NULL,
  igst_rate DECIMAL(5,2) NOT NULL,
  cess_rate DECIMAL(5,2) DEFAULT 0,
  effective_from DATE NOT NULL,
  effective_to DATE,
  is_active BOOLEAN DEFAULT true
);

CREATE TABLE indian_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_name VARCHAR(100) NOT NULL,
  state_code VARCHAR(10) UNIQUE NOT NULL,
  gst_state_code VARCHAR(10) NOT NULL,
  is_union_territory BOOLEAN DEFAULT false
);

-- Credit Management Tables
CREATE TABLE customer_credit_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id),
  credit_limit DECIMAL(15,2) NOT NULL,
  credit_days INTEGER NOT NULL,
  current_outstanding DECIMAL(15,2) DEFAULT 0,
  overdue_amount DECIMAL(15,2) DEFAULT 0,
  last_payment_date DATE,
  risk_category VARCHAR(20) DEFAULT 'LOW', -- 'LOW', 'MEDIUM', 'HIGH'
  auto_reminder_enabled BOOLEAN DEFAULT true,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE payment_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID REFERENCES customers(id),
  invoice_id UUID REFERENCES invoices(id),
  reminder_type VARCHAR(20) NOT NULL, -- 'EMAIL', 'SMS', 'WHATSAPP'
  sent_at TIMESTAMP DEFAULT NOW(),
  status VARCHAR(20) DEFAULT 'SENT', -- 'SENT', 'DELIVERED', 'READ', 'FAILED'
  response_received BOOLEAN DEFAULT false
);
```

### Performance Indexes

```sql
-- Indexes for pricing engine performance
CREATE INDEX idx_price_lists_scope_priority ON price_lists(scope_id, priority DESC, effective_from);
CREATE INDEX idx_price_list_items_product ON price_list_items(product_id, min_quantity);
CREATE INDEX idx_schemes_validity ON schemes(valid_from, valid_to, is_active);
CREATE INDEX idx_tax_rates_hsn_state ON tax_rates(hsn_code, state_code, effective_from DESC);

-- Partitioning for large transaction tables
CREATE TABLE invoices_2024 PARTITION OF invoices 
FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');

-- Materialized views for analytics
CREATE MATERIALIZED VIEW customer_analytics AS
SELECT 
  customer_id,
  COUNT(*) as total_orders,
  SUM(total_amount) as total_value,
  AVG(total_amount) as avg_order_value,
  MAX(created_at) as last_order_date
FROM invoices 
WHERE created_at >= NOW() - INTERVAL '12 months'
GROUP BY customer_id;
```

## API Specifications

### Pricing Engine APIs

```typescript
// GET /api/v1/pricing/evaluate
interface PricingEvaluationRequest {
  productId: string;
  customerId: string;
  quantity: number;
  uom: string;
  transactionDate?: string;
}

interface PricingEvaluationResponse {
  finalPrice: number;
  basePrice: number;
  appliedRules: AppliedRule[];
  discounts: Discount[];
  margin: number;
  marginPercentage: number;
  requiresApproval: boolean;
  trace: PriceTrace[];
}

// POST /api/v1/schemes/evaluate
interface SchemeEvaluationRequest {
  customerId: string;
  items: {
    productId: string;
    quantity: number;
    unitPrice: number;
  }[];
  transactionDate?: string;
}

interface SchemeEvaluationResponse {
  applicableSchemes: ApplicableScheme[];
  totalDiscount: number;
  freeItems: FreeItem[];
  budgetImpact: BudgetImpact[];
}
```

### Payment Gateway APIs

```typescript
// POST /api/v1/payments/create-link
interface CreatePaymentLinkRequest {
  invoiceId: string;
  amount: number;
  customerId: string;
  description: string;
  expiryMinutes?: number;
}

// POST /api/v1/payments/webhook/razorpay
interface RazorpayWebhook {
  event: string;
  payload: {
    payment: {
      entity: PaymentEntity;
    };
  };
}

// GET /api/v1/payments/reconcile
interface PaymentReconciliationResponse {
  settlements: Settlement[];
  unmatched: UnmatchedTransaction[];
  totalSettled: number;
  totalFees: number;
}
```

### WhatsApp Integration APIs

```typescript
// POST /api/v1/whatsapp/send-invoice
interface SendInvoiceRequest {
  customerId: string;
  invoiceId: string;
  templateName: string;
  includePaymentLink: boolean;
}

// POST /api/v1/whatsapp/webhook
interface WhatsAppWebhookPayload {
  messages: WhatsAppMessage[];
  statuses: MessageStatus[];
}

// POST /api/v1/whatsapp/send-catalog
interface SendCatalogRequest {
  customerId: string;
  categoryId?: string;
  maxItems?: number;
}
```

## Error Handling and Monitoring

### Error Handling Strategy

```typescript
interface ErrorHandler {
  handlePricingError(error: PricingError): PricingErrorResponse;
  handlePaymentError(error: PaymentError): PaymentErrorResponse;
  handleIntegrationError(error: IntegrationError): IntegrationErrorResponse;
  logError(error: SystemError): Promise<void>;
}

interface SystemMonitor {
  trackAPIPerformance(endpoint: string, duration: number): void;
  trackErrorRate(service: string, errorCount: number): void;
  trackBusinessMetrics(metrics: BusinessMetrics): void;
  sendAlert(alert: SystemAlert): Promise<void>;
}

class PricingEngineError extends Error {
  constructor(
    message: string,
    public code: string,
    public context: PricingContext,
    public recoverable: boolean = true
  ) {
    super(message);
  }
}
```

### Monitoring and Alerting

```typescript
interface MonitoringConfig {
  // Performance thresholds
  maxResponseTime: number; // 500ms
  maxErrorRate: number; // 1%
  maxMemoryUsage: number; // 80%
  
  // Business thresholds
  maxNegativeMarginAlerts: number; // 10 per hour
  maxFailedPayments: number; // 5%
  maxSchemeBudgetUtilization: number; // 90%
}

interface AlertManager {
  sendSlackAlert(message: string, severity: 'LOW' | 'MEDIUM' | 'HIGH'): Promise<void>;
  sendEmailAlert(recipients: string[], subject: string, body: string): Promise<void>;
  sendSMSAlert(phoneNumbers: string[], message: string): Promise<void>;
  createJiraTicket(issue: JiraIssue): Promise<string>;
}
```

## Security and Audit Implementation

### Security Architecture

```typescript
interface SecurityManager {
  validateGSTIN(gstin: string): Promise<GSTINValidation>;
  encryptSensitiveData(data: any): string;
  decryptSensitiveData(encryptedData: string): any;
  logSecurityEvent(event: SecurityEvent): Promise<void>;
  validateAPIAccess(request: APIRequest): Promise<boolean>;
}

interface AuditLogger {
  logPricingDecision(context: PricingContext, result: PricingResult): Promise<void>;
  logSchemeApplication(schemeId: string, customerId: string, amount: number): Promise<void>;
  logManagerOverride(userId: string, reason: string, amount: number): Promise<void>;
  logDataAccess(userId: string, resource: string, action: string): Promise<void>;
}

interface ComplianceChecker {
  validateInvoiceCompliance(invoice: Invoice): ComplianceResult;
  checkGSTCompliance(transaction: Transaction): GSTComplianceResult;
  validatePricingCompliance(pricing: PricingResult): PricingComplianceResult;
}
```

### Audit Trail Schema

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type VARCHAR(50) NOT NULL, -- 'PRICING_DECISION', 'SCHEME_APPLICATION', etc.
  entity_type VARCHAR(50) NOT NULL, -- 'INVOICE', 'CUSTOMER', 'PRODUCT', etc.
  entity_id UUID NOT NULL,
  user_id UUID REFERENCES users(id),
  action VARCHAR(50) NOT NULL, -- 'CREATE', 'UPDATE', 'DELETE', 'APPROVE'
  old_values JSONB,
  new_values JSONB,
  metadata JSONB, -- Additional context like IP, user agent, etc.
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE TABLE pricing_audit_trail (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL,
  product_id UUID REFERENCES products(id),
  customer_id UUID REFERENCES customers(id),
  base_price DECIMAL(15,4) NOT NULL,
  final_price DECIMAL(15,4) NOT NULL,
  applied_rules JSONB NOT NULL,
  rule_trace JSONB NOT NULL,
  margin_percentage DECIMAL(5,2),
  required_approval BOOLEAN DEFAULT false,
  approved_by UUID REFERENCES users(id),
  approval_reason TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
```

## Testing Strategy

### Unit Testing

```typescript
// Unit Tests
describe('PricingEngine', () => {
  test('should apply customer-specific pricing over group pricing', async () => {
    const context: PricingContext = {
      productId: 'prod-123',
      customerId: 'cust-456',
      quantity: 10,
      uom: 'pieces'
    };
    
    const result = await pricingEngine.evaluatePrice(context);
    
    expect(result.finalPrice).toBe(95.00);
    expect(result.appliedRules).toHaveLength(1);
    expect(result.appliedRules[0].type).toBe('CUSTOMER_SPECIFIC');
  });
});

// Integration Tests
describe('Payment Gateway Integration', () => {
  test('should create Razorpay payment link and handle webhook', async () => {
    const paymentLink = await paymentGateway.createPaymentLink({
      invoiceId: 'inv-123',
      amount: 1000,
      customerId: 'cust-456'
    });
    
    expect(paymentLink.url).toMatch(/https:\/\/rzp\.io\/.+/);
    expect(paymentLink.qrCode).toBeDefined();
  });
});

// Load Tests
describe('Performance Tests', () => {
  test('should handle 1000 concurrent pricing evaluations', async () => {
    const promises = Array.from({ length: 1000 }, () => 
      pricingEngine.evaluatePrice(mockContext)
    );
    
    const startTime = Date.now();
    await Promise.all(promises);
    const duration = Date.now() - startTime;
    
    expect(duration).toBeLessThan(5000); // 5 seconds for 1000 requests
  });
});
```

### End-to-End Testing

```typescript
// E2E Test Scenarios
const e2eScenarios = [
  {
    name: 'Complete B2B Invoice Flow',
    steps: [
      'Login as sales user',
      'Create customer order',
      'Apply volume discount scheme',
      'Generate GST-compliant invoice',
      'Send invoice via WhatsApp',
      'Process payment via Razorpay',
      'Update inventory and accounting'
    ]
  },
  {
    name: 'Van Sales Offline Sync',
    steps: [
      'Login on mobile app',
      'Go offline',
      'Create multiple invoices',
      'Process cash payments',
      'Come back online',
      'Sync all transactions',
      'Verify data consistency'
    ]
  }
];
```

## Performance Optimization

### Caching Strategy

```typescript
interface CacheManager {
  // Price list caching (5 minutes TTL)
  getPriceList(key: string): Promise<PriceList | null>;
  setPriceList(key: string, data: PriceList): Promise<void>;
  
  // Tax rate caching (1 hour TTL)
  getTaxRate(hsnCode: string, stateCode: string): Promise<TaxRate | null>;
  
  // Customer data caching (15 minutes TTL)
  getCustomerData(customerId: string): Promise<Customer | null>;
  
  // Scheme evaluation caching (1 minute TTL)
  getSchemeResult(key: string): Promise<SchemeResult | null>;
}
```

### Performance Targets

- Pricing evaluation: < 100ms
- Scheme evaluation: < 200ms
- Invoice generation: < 500ms
- Dashboard load: < 2 seconds
- Mobile app sync: < 30 seconds for 1000 transactions

## Deployment Architecture

### Production Environment

```yaml
# docker-compose.production.yml
version: '3.8'
services:
  app:
    image: indian-pricing-system:latest
    environment:
      - NODE_ENV=production
      - DATABASE_URL=${DATABASE_URL}
      - REDIS_URL=${REDIS_URL}
      - RAZORPAY_KEY_ID=${RAZORPAY_KEY_ID}
      - WHATSAPP_API_TOKEN=${WHATSAPP_API_TOKEN}
    deploy:
      replicas: 3
      resources:
        limits:
          memory: 1G
          cpus: '0.5'
  
  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
  
  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./ssl:/etc/nginx/ssl
```

### Infrastructure as Code

```typescript
// Infrastructure setup script
interface DeploymentConfig {
  environment: 'development' | 'staging' | 'production';
  region: string;
  instanceType: string;
  autoScaling: {
    minInstances: number;
    maxInstances: number;
    targetCPU: number;
  };
  database: {
    instanceClass: string;
    multiAZ: boolean;
    backupRetention: number;
  };
  monitoring: {
    enableCloudWatch: boolean;
    enableNewRelic: boolean;
    logRetention: number;
  };
}
```

## Data Migration and Onboarding

### Migration Tools

```typescript
interface DataMigrationService {
  importFromTally(tallyData: TallyExport): Promise<MigrationResult>;
  importFromExcel(excelFile: File): Promise<MigrationResult>;
  importFromCSV(csvData: CSVData): Promise<MigrationResult>;
  validateImportData(data: ImportData): ValidationResult;
  previewImport(data: ImportData): PreviewResult;
}

interface OCRService {
  extractInvoiceData(imageFile: File): Promise<InvoiceData>;
  extractCustomerData(imageFile: File): Promise<CustomerData>;
  extractProductData(imageFile: File): Promise<ProductData>;
  validateExtractedData(data: ExtractedData): ValidationResult;
}

// Onboarding Wizard
interface OnboardingWizard {
  step1_BusinessType(): BusinessTypeSelection;
  step2_DataImport(): DataImportOptions;
  step3_SchemeTemplates(): SchemeTemplateSelection;
  step4_TaxConfiguration(): TaxSetup;
  step5_PaymentGateways(): PaymentGatewaySetup;
  step6_TestTransactions(): TestingEnvironment;
}
```

## Compliance and Regulatory Features

### GST Compliance Engine

```typescript
interface GSTComplianceEngine {
  validateGSTIN(gstin: string): Promise<GSTINValidation>;
  generateGSTR1Data(period: string): Promise<GSTR1Data>;
  generateGSTR3BData(period: string): Promise<GSTR3BData>;
  reconcileGSTReturns(filed: GSTReturn, computed: GSTReturn): ReconciliationResult;
  handleGSTRateChanges(changes: GSTRateChange[]): Promise<void>;
}

interface EInvoiceService {
  generateEInvoice(invoice: Invoice): Promise<EInvoiceResult>;
  cancelEInvoice(irn: string, reason: string): Promise<CancellationResult>;
  getEInvoiceStatus(irn: string): Promise<EInvoiceStatus>;
  bulkEInvoiceGeneration(invoices: Invoice[]): Promise<BulkEInvoiceResult>;
}

interface EWaybillService {
  generateEWaybill(consignment: Consignment): Promise<EWaybillResult>;
  updateVehicleDetails(ewbNo: string, vehicle: VehicleDetails): Promise<UpdateResult>;
  extendEWaybillValidity(ewbNo: string, reason: string): Promise<ExtensionResult>;
  cancelEWaybill(ewbNo: string, reason: string): Promise<CancellationResult>;
}
```

## Business Intelligence and Analytics

### Analytics Engine

```typescript
interface AnalyticsEngine {
  generateSalesAnalytics(period: DateRange): Promise<SalesAnalytics>;
  generateCustomerAnalytics(customerId?: string): Promise<CustomerAnalytics>;
  generateSchemePerformance(schemeId?: string): Promise<SchemeAnalytics>;
  generateProfitabilityAnalysis(filters: AnalyticsFilters): Promise<ProfitabilityReport>;
  generateCompetitiveAnalysis(): Promise<CompetitiveReport>;
}

interface ReportGenerator {
  generateDailySalesReport(): Promise<Report>;
  generateMonthlySalesReport(): Promise<Report>;
  generateCustomerAgeingReport(): Promise<Report>;
  generateInventoryValuationReport(): Promise<Report>;
  generateGSTLiabilityReport(): Promise<Report>;
  generateSchemeUtilizationReport(): Promise<Report>;
}
```

## Scalability and Future Enhancements

### Microservices Architecture (Future)

```typescript
// Service boundaries for future microservices split
interface ServiceArchitecture {
  pricingService: {
    responsibilities: ['Price evaluation', 'Rule management', 'Margin calculation'];
    apis: ['/pricing/evaluate', '/pricing/rules', '/pricing/audit'];
  };
  
  schemeService: {
    responsibilities: ['Scheme management', 'Budget tracking', 'Application logic'];
    apis: ['/schemes/evaluate', '/schemes/budget', '/schemes/templates'];
  };
  
  paymentService: {
    responsibilities: ['Gateway integration', 'Payment processing', 'Reconciliation'];
    apis: ['/payments/create', '/payments/webhook', '/payments/reconcile'];
  };
  
  complianceService: {
    responsibilities: ['GST compliance', 'E-invoice', 'E-waybill', 'Tax calculation'];
    apis: ['/gst/calculate', '/einvoice/generate', '/ewaybill/create'];
  };
}
```

### API Versioning Strategy

```typescript
interface APIVersioning {
  currentVersion: 'v1';
  supportedVersions: ['v1'];
  deprecationPolicy: {
    noticeMonths: 6;
    supportMonths: 12;
  };
  versioningStrategy: 'URL_PATH'; // /api/v1/, /api/v2/
}
```

## Implementation Roadmap

### Phase 1: Core Foundation (Weeks 1-4)
- Database schema implementation
- Basic pricing engine
- Authentication and RBAC
- Core API endpoints

### Phase 2: Business Logic (Weeks 5-8)
- Scheme management system
- Tax calculation engine
- Invoice generation
- Credit control system

### Phase 3: Integrations (Weeks 9-12)
- Payment gateway integration
- WhatsApp Business API
- GST portal integration
- E-invoice and E-waybill

### Phase 4: Mobile & Offline (Weeks 13-16)
- PWA implementation
- Offline sync capabilities
- Mobile-specific features
- Hardware integrations

### Phase 5: Production Readiness (Weeks 17-20)
- Performance optimization
- Security hardening
- Monitoring and alerting
- Load testing and optimization
- Documentation and training

## Success Metrics

### Technical Metrics
- API response time < 200ms (p95)
- System uptime > 99.9%
- Error rate < 0.1%
- Database query time < 50ms (p95)

### Business Metrics
- Invoice generation time < 30 seconds
- Payment collection rate > 95%
- Scheme utilization tracking accuracy 100%
- Customer satisfaction score > 4.5/5

### Compliance Metrics
- GST return accuracy 100%
- E-invoice success rate > 99%
- Audit trail completeness 100%
- Data retention compliance 100%

---

**Document Version:** 1.0  
**Last Updated:** November 2024  
**Status:** Ready for Implementation
