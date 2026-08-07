# AI Integration Design Document

## Overview

This design document outlines the technical architecture for integrating comprehensive AI capabilities into the ERP system specifically designed for Indian MSMEs (retailers, wholesalers, distributors, and local manufacturers). The system prioritizes simplicity, multilingual support (all 22 Indian languages), GST compliance automation, and an ultra-intuitive UI that enables non-tech-savvy users to leverage enterprise-grade AI tools.

The design focuses on three core pillars:
1. **AI-powered business intelligence and automation** - Predictive analytics, demand forecasting, and intelligent recommendations
2. **End-to-end GST and tax compliance with complete data interconnection** - Automated filing, real-time validation, and seamless audit trails
3. **Ultra-simple, voice-enabled, multilingual interface** - Accessible to users with varying literacy levels and technical expertise

**Design Rationale:** The architecture is designed to work offline-first, support low-bandwidth scenarios common in India, and provide enterprise-grade capabilities through a simplified interface. All AI models are optimized for edge deployment to ensure fast response times even on modest hardware.

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Presentation Layer                        │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Mobile PWA   │  │ Web App      │  │ Voice UI     │     │
│  │ (Offline)    │  │ (Responsive) │  │ (22 langs)   │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                  API Gateway & Middleware                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Language     │  │ Auth &       │  │ Offline      │     │
│  │ Switcher     │  │ Security     │  │ Sync Manager │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                    AI Services Layer                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Inventory    │  │ GST Engine   │  │ NLP Engine   │     │
│  │ Intelligence │  │ (Compliance) │  │ (22 langs)   │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Supply Chain │  │ Credit Risk  │  │ Smart        │     │
│  │ Optimizer    │  │ AI           │  │ Pricing      │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Fraud        │  │ Working      │  │ Business     │     │
│  │ Detection    │  │ Capital AI   │  │ Intelligence │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                  Business Logic Layer                        │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Inventory    │  │ Finance      │  │ Sales        │     │
│  │ Management   │  │ Management   │  │ Management   │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Tax          │  │ Document     │  │ Notification │     │
│  │ Compliance   │  │ Generation   │  │ Manager      │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                    Data Layer                                │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ PostgreSQL   │  │ Redis Cache  │  │ IndexedDB    │     │
│  │ (Primary)    │  │ (Fast Access)│  │ (Offline)    │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│  ┌──────────────┐  ┌──────────────┐                        │
│  │ ML Model     │  │ Audit Trail  │                        │
│  │ Storage      │  │ Database     │                        │
│  └──────────────┘  └──────────────┘                        │
└─────────────────────────────────────────────────────────────┘
                            │
┌─────────────────────────────────────────────────────────────┐
│                  External Integrations                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ GST Portal   │  │ WhatsApp     │  │ E-Way Bill   │     │
│  │ API (NIC)    │  │ Business API │  │ Portal       │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Speech-to-   │  │ SMS Gateway  │  │ E-Invoice    │     │
│  │ Text API     │  │              │  │ Portal (IRP) │     │
│  └──────────────┘  └──────────────┘  └──────────────┘     │
└─────────────────────────────────────────────────────────────┘
```

**Architecture Decisions:**
- **Offline-First Design:** All critical operations work without internet, syncing when available
- **Edge AI Processing:** TensorFlow.js models run on device for instant responses
- **Microservices for AI:** Python-based AI services can scale independently
- **Progressive Enhancement:** Basic features work on all devices, advanced features on capable devices

### Technology Stack

**Frontend:**
- Next.js 14+ with App Router (React 18+)
- TypeScript for type safety
- Tailwind CSS for responsive, mobile-first design
- PWA capabilities with service workers
- IndexedDB for offline storage (Dexie.js wrapper)
- Web Speech API for voice input/output
- React Query for data fetching and caching

**Backend:**
- Node.js 20+ with Next.js API routes
- PostgreSQL 15+ for primary database
- Redis 7+ for caching and real-time features
- Python 3.11+ microservices for AI/ML models
- Bull Queue for background job processing

**AI/ML:**
- TensorFlow.js 4+ for client-side inference
- Python with scikit-learn, pandas, NumPy for server-side ML
- Hugging Face Transformers for NLP
- IndicNLP library for Indian language processing
- Prophet for time-series forecasting
- Custom LSTM models for demand forecasting

**External Services:**
- GST Portal API (NIC) for filing and validation
- E-Way Bill Portal API for logistics compliance
- E-Invoice Portal (IRP) for B2B invoicing
- WhatsApp Business API for customer communication
- Google Speech-to-Text API (multilingual) with fallback to Web Speech API
- SMS gateway (MSG91 or similar) for notifications

## Components and Interfaces

### 1. Multilingual System Architecture (Requirements 3, 13, 16)

#### Language Manager Service

```typescript
// lib/services/ai/language-manager.ts
interface LanguageConfig {
  code: string; // ISO 639-1 code
  name: string; // Native script name
  nativeName: string; // English name
  script: 'devanagari' | 'latin' | 'tamil' | 'bengali' | 'gujarati' | 
          'gurmukhi' | 'telugu' | 'kannada' | 'malayalam' | 'odia' | 
          'arabic' | 'assamese' | 'maithili' | 'santali' | 'kashmiri' | 
          'nepali' | 'sindhi' | 'dogri' | 'konkani' | 'manipuri' | 'bodo';
  direction: 'ltr' | 'rtl';
  numberFormat: 'indian' | 'western';
  dateFormat: string;
  currencyFormat: string;
  voiceSupported: boolean;
}

class LanguageManager {
  private supportedLanguages: Map<string, LanguageConfig>;
  private currentLanguage: string;
  private translations: Map<string, Map<string, string>>;
  private userPreferences: Map<string, string>; // userId -> languageCode
  
  async switchLanguage(languageCode: string, userId: string): Promise<void>;
  translate(key: string, params?: Record<string, any>): string;
  formatNumber(value: number, locale: string): string;
  formatCurrency(value: number, locale: string): string;
  formatDate(date: Date, locale: string): string;
  getUserLanguage(userId: string): string;
  saveUserPreference(userId: string, languageCode: string): Promise<void>;
}
```

**Supported Languages (All 22 Official Indian Languages):**

```typescript
const INDIAN_LANGUAGES: LanguageConfig[] = [
  { code: 'hi', name: 'हिन्दी', nativeName: 'Hindi', script: 'devanagari', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'en', name: 'English', nativeName: 'English', script: 'latin', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'bn', name: 'বাংলা', nativeName: 'Bengali', script: 'bengali', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'te', name: 'తెలుగు', nativeName: 'Telugu', script: 'telugu', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'mr', name: 'मराठी', nativeName: 'Marathi', script: 'devanagari', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'ta', name: 'தமிழ்', nativeName: 'Tamil', script: 'tamil', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'gu', name: 'ગુજરાતી', nativeName: 'Gujarati', script: 'gujarati', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'ur', name: 'اردو', nativeName: 'Urdu', script: 'arabic', direction: 'rtl', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'kn', name: 'ಕನ್ನಡ', nativeName: 'Kannada', script: 'kannada', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'ml', name: 'മലയാളം', nativeName: 'Malayalam', script: 'malayalam', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'or', name: 'ଓଡ଼ିଆ', nativeName: 'Odia', script: 'odia', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', nativeName: 'Punjabi', script: 'gurmukhi', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: true },
  { code: 'as', name: 'অসমীয়া', nativeName: 'Assamese', script: 'assamese', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'mai', name: 'मैथिली', nativeName: 'Maithili', script: 'maithili', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'sat', name: 'ᱥᱟᱱᱛᱟᱲᱤ', nativeName: 'Santali', script: 'santali', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'ks', name: 'कॉशुर', nativeName: 'Kashmiri', script: 'kashmiri', direction: 'rtl', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'ne', name: 'नेपाली', nativeName: 'Nepali', script: 'nepali', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'sd', name: 'سنڌي', nativeName: 'Sindhi', script: 'sindhi', direction: 'rtl', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'doi', name: 'डोगरी', nativeName: 'Dogri', script: 'dogri', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'kok', name: 'कोंकणी', nativeName: 'Konkani', script: 'konkani', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'mni', name: 'মৈতৈলোন্', nativeName: 'Manipuri', script: 'manipuri', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false },
  { code: 'brx', name: 'बड़ो', nativeName: 'Bodo', script: 'bodo', direction: 'ltr', numberFormat: 'indian', dateFormat: 'DD/MM/YYYY', currencyFormat: '₹#,##,###.##', voiceSupported: false }
];
```

**Design Decision:** Priority languages (Hindi, English, Bengali, Telugu, Marathi, Tamil, Gujarati, Urdu, Kannada, Malayalam, Punjabi) have full voice support. Others have text-only support initially, with voice capabilities added based on usage analytics.


### 2. Hindi-English NLP Engine (Requirement 3)

```typescript
// lib/services/ai/nlp-engine.ts
interface NLPQuery {
  text: string;
  language: 'hi' | 'en' | 'hinglish';
  context?: Record<string, any>;
}

interface NLPResponse {
  intent: string;
  entities: Record<string, any>;
  action: string;
  confidence: number;
  response: string;
}

class HindiNLPEngine {
  private intentClassifier: TFModel;
  private entityExtractor: TFModel;
  private conversationContext: Map<string, ConversationState>;
  
  async processQuery(query: NLPQuery, userId: string): Promise<NLPResponse>;
  async executeAction(action: string, entities: Record<string, any>): Promise<any>;
  private detectLanguage(text: string): 'hi' | 'en' | 'hinglish';
  private normalizeHinglish(text: string): string;
  private extractBusinessTerms(text: string): string[];
}

// Supported business phrases
const BUSINESS_PHRASES = {
  'kitna stock hai': { intent: 'check_inventory', action: 'getInventoryLevels' },
  'what is my stock': { intent: 'check_inventory', action: 'getInventoryLevels' },
  'udhar khata': { intent: 'check_credit', action: 'getCreditAccounts' },
  'baki': { intent: 'check_dues', action: 'getPendingPayments' },
  'jama-kharch': { intent: 'check_accounts', action: 'getAccountSummary' },
  'maal mangao': { intent: 'create_purchase_order', action: 'createPurchaseOrder' },
  'bill banao': { intent: 'create_invoice', action: 'createInvoice' },
  'payment record karo': { intent: 'record_payment', action: 'recordPayment' },
  'aaj ka sale': { intent: 'today_sales', action: 'getTodaySales' },
  'customer ka balance': { intent: 'customer_balance', action: 'getCustomerBalance' }
};
```

**Design Decision:** Use a hybrid approach with rule-based matching for common phrases (fast, works offline) and ML-based intent classification for complex queries (accurate, requires online). The system learns from user corrections to improve accuracy over time.


### 3. Voice Interface System (Requirement 18)

```typescript
// lib/services/ai/voice-interface.ts
interface VoiceConfig {
  language: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
}

class VoiceInterface {
  private recognition: SpeechRecognition;
  private synthesis: SpeechSynthesis;
  private isListening: boolean;
  private offlineMode: boolean;
  
  async startListening(config: VoiceConfig): Promise<void>;
  async stopListening(): Promise<string>;
  async speak(text: string, language: string): Promise<void>;
  private handleSpeechResult(event: SpeechRecognitionEvent): void;
  private handleSpeechError(event: SpeechRecognitionError): void;
  async processVoiceCommand(command: string): Promise<void>;
}

// Voice command mappings
const VOICE_COMMANDS = {
  'bill banao': () => router.push('/sales/invoices/new'),
  'stock check karo': () => router.push('/inventory/dashboard'),
  'aaj ka sale dikhao': () => showTodaySales(),
  'payment record karo': () => router.push('/finance/payments/new'),
  'customer list': () => router.push('/sales/customers')
};
```

**Design Decision:** Use Web Speech API as primary with Google Speech-to-Text as fallback for better accuracy. Offline voice recognition uses on-device models (limited vocabulary) for basic commands. Voice feedback confirms all actions to build user confidence.


### 4. AI-Powered Inventory Intelligence (Requirements 1, 11)

```typescript
// lib/services/ai/inventory-intelligence.ts
interface DemandForecast {
  productId: string;
  forecastedDemand: number;
  confidence: number;
  seasonalFactor: number;
  festivalImpact: string[];
  recommendedOrderQty: number;
  reorderDate: Date;
}

interface FestivalCalendar {
  name: string;
  date: Date;
  region: string[];
  demandMultiplier: number;
  affectedCategories: string[];
}

class InventoryIntelligence {
  private forecastModel: ProphetModel;
  private festivalCalendar: FestivalCalendar[];
  private historicalData: Map<string, SalesHistory[]>;
  
  async generateDemandForecast(productId: string, days: number): Promise<DemandForecast>;
  async identifySlowMovingStock(warehouseId: string): Promise<Product[]>;
  async optimizeStockDistribution(products: Product[], warehouses: Warehouse[]): Promise<StockAllocation[]>;
  async calculateEOQ(productId: string): Promise<number>;
  async predictStockout(productId: string): Promise<{ date: Date; probability: number }>;
  private applyFestivalAdjustments(forecast: number[], dateRange: Date[]): number[];
  private detectSeasonalPatterns(salesData: SalesHistory[]): SeasonalPattern;
}

// Indian festival calendar with demand patterns
const INDIAN_FESTIVALS: FestivalCalendar[] = [
  { name: 'Diwali', date: new Date('2024-11-01'), region: ['all'], demandMultiplier: 2.5, affectedCategories: ['sweets', 'gifts', 'electronics', 'clothing'] },
  { name: 'Holi', date: new Date('2024-03-25'), region: ['north', 'west'], demandMultiplier: 1.8, affectedCategories: ['colors', 'sweets', 'beverages'] },
  { name: 'Eid', date: new Date('2024-04-11'), region: ['all'], demandMultiplier: 2.0, affectedCategories: ['clothing', 'food', 'gifts'] },
  { name: 'Pongal', date: new Date('2024-01-15'), region: ['south'], demandMultiplier: 1.9, affectedCategories: ['rice', 'sugarcane', 'traditional-items'] },
  { name: 'Onam', date: new Date('2024-09-15'), region: ['kerala'], demandMultiplier: 2.2, affectedCategories: ['flowers', 'vegetables', 'clothing'] },
  { name: 'Durga Puja', date: new Date('2024-10-10'), region: ['east'], demandMultiplier: 2.3, affectedCategories: ['clothing', 'jewelry', 'sweets'] }
];
```

**Design Decision:** Use Facebook Prophet for time-series forecasting as it handles Indian holidays and seasonal patterns well. The model is retrained weekly with new sales data. Festival impact is calculated using historical multipliers specific to product categories and regions.


### 5. GST Compliance Engine (Requirements 2, 10, 30)

```typescript
// lib/services/ai/gst-engine.ts
interface GSTTransaction {
  transactionId: string;
  type: 'sale' | 'purchase';
  gstin: string;
  invoiceNumber: string;
  invoiceDate: Date;
  hsnCode: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  placeOfSupply: string;
  reverseCharge: boolean;
}

interface GSTReturn {
  period: string; // MMYYYY
  gstr1: GSTR1Data;
  gstr3b: GSTR3BData;
  itcEligible: number;
  itcAvailed: number;
  taxLiability: number;
}

class GSTEngine {
  private gstRates: Map<string, number>;
  private gstPortalAPI: GSTPortalClient;
  private transactionLog: GSTTransaction[];
  
  async classifyTransaction(transaction: Transaction): Promise<GSTTransaction>;
  async reconcileGSTR2A(period: string): Promise<ReconciliationReport>;
  async generateGSTR1(period: string): Promise<GSTR1Data>;
  async generateGSTR3B(period: string): Promise<GSTR3BData>;
  async generateGSTR9(financialYear: string): Promise<GSTR9Data>;
  async calculateITC(transactions: GSTTransaction[]): Promise<ITCCalculation>;
  async validateGSTIN(gstin: string): Promise<GSTINValidation>;
  async fileReturn(returnType: string, data: any): Promise<FilingStatus>;
  private determineGSTRate(hsnCode: string, productCategory: string): number;
  private calculatePlaceOfSupply(sellerState: string, buyerState: string): string;
}

// HSN-based GST rate mapping
const GST_RATES: Record<string, number> = {
  '0401': 0,    // Milk
  '1001': 0,    // Wheat
  '1006': 0,    // Rice
  '2106': 18,   // Food preparations
  '8517': 18,   // Telephones
  '8528': 28,   // Television
  '8703': 28,   // Motor cars
  '2203': 28,   // Beer
  '2402': 28    // Cigarettes
};
```

**Design Decision:** Maintain local HSN-GST rate mapping updated monthly from government notifications. All transactions are logged with complete GST details for audit trail. GSTR-2A reconciliation runs daily to catch discrepancies early. Integration with GST portal uses official NIC APIs with retry logic for reliability.


### 6. E-Way Bill and E-Invoice Generator (Requirement 10)

```typescript
// lib/services/ai/eway-bill-generator.ts
interface EWayBillData {
  invoiceNumber: string;
  invoiceDate: Date;
  invoiceValue: number;
  fromGSTIN: string;
  toGSTIN: string;
  fromPincode: string;
  toPincode: string;
  transportMode: 'road' | 'rail' | 'air' | 'ship';
  vehicleNumber?: string;
  transporterId?: string;
  distance: number;
  hsnCode: string;
  productDescription: string;
}

class EWayBillGenerator {
  private ewayPortalAPI: EWayBillPortalClient;
  private einvoiceAPI: EInvoicePortalClient;
  
  async generateEWayBill(invoice: Invoice): Promise<string>; // Returns EWB number
  async updateVehicleDetails(ewbNumber: string, vehicleNumber: string): Promise<void>;
  async cancelEWayBill(ewbNumber: string, reason: string): Promise<void>;
  async checkEWayBillValidity(ewbNumber: string): Promise<{ valid: boolean; expiryDate: Date }>;
  async generateEInvoice(invoice: Invoice): Promise<{ irn: string; qrCode: string }>;
  private shouldGenerateEWayBill(invoice: Invoice): boolean;
  private calculateDistance(fromPincode: string, toPincode: string): number;
}
```

**Design Decision:** Auto-generate e-way bills for invoices >₹50,000 with interstate movement. Use pincode-based distance calculation with cached routes. Send expiry alerts 12 hours before for long-distance shipments. E-invoice generation is mandatory for B2B transactions above threshold, integrated with IRP (Invoice Registration Portal).


### 7. TDS Compliance System (Requirement 7)

```typescript
// lib/services/ai/tds-engine.ts
interface TDSTransaction {
  transactionId: string;
  paymentType: 'salary' | 'professional_fees' | 'contractor' | 'rent' | 'commission';
  amount: number;
  tdsRate: number;
  tdsAmount: number;
  sectionCode: string; // 194C, 194J, etc.
  deducteePAN: string;
  deducteeName: string;
  paymentDate: Date;
  challanNumber?: string;
}

class TDSEngine {
  private tdsRates: Map<string, number>;
  private tdsThresholds: Map<string, number>;
  
  async calculateTDS(payment: Payment): Promise<TDSTransaction>;
  async generateForm26Q(quarter: string, financialYear: string): Promise<Form26QData>;
  async generateForm24Q(quarter: string, financialYear: string): Promise<Form24QData>;
  async generateForm16A(deducteePAN: string, financialYear: string): Promise<Form16AData>;
  async validatePAN(pan: string): Promise<boolean>;
  async reconcileForm26AS(pan: string, financialYear: string): Promise<ReconciliationReport>;
  private determineTDSSection(paymentType: string, amount: number): string;
  private checkThreshold(paymentType: string, amount: number): boolean;
}

// TDS rates and thresholds
const TDS_CONFIG = {
  '194C': { rate: 0.01, threshold: 30000, description: 'Contractor payments' },
  '194J': { rate: 0.10, threshold: 30000, description: 'Professional fees' },
  '194I': { rate: 0.10, threshold: 240000, description: 'Rent' },
  '194H': { rate: 0.05, threshold: 15000, description: 'Commission' },
  '192': { rate: 'slab', threshold: 0, description: 'Salary' }
};
```

**Design Decision:** Auto-detect TDS applicability based on payment type and amount. Maintain PAN database with validation against income tax portal. Generate quarterly returns automatically with 7-day advance reminders. Support both online and offline TDS calculation with sync.


### 8. Supply Chain Optimization AI (Requirement 4)

```typescript
// lib/services/ai/supply-chain-optimizer.ts
interface SupplierPerformance {
  supplierId: string;
  onTimeDeliveryRate: number;
  qualityScore: number;
  priceCompetitiveness: number;
  paymentTerms: number;
  averageLeadTime: number;
  reliabilityScore: number;
}

interface RouteOptimization {
  origin: string;
  destination: string;
  distance: number;
  estimatedTime: number;
  cost: number;
  tollCharges: number;
  statesCrossed: string[];
  recommendedVehicleType: string;
}

class SupplyChainOptimizer {
  private supplierScores: Map<string, SupplierPerformance>;
  private routeCache: Map<string, RouteOptimization>;
  
  async recommendSupplier(productId: string, quantity: number): Promise<Supplier[]>;
  async predictDeliveryDelay(purchaseOrderId: string): Promise<{ probability: number; estimatedDelay: number }>;
  async optimizeDeliveryRoute(deliveries: Delivery[]): Promise<RouteOptimization[]>;
  async calculateWorkingCapital(period: number): Promise<WorkingCapitalForecast>;
  async optimizeChannelMix(productId: string): Promise<ChannelRecommendation[]>;
  private scoreSupplier(supplier: Supplier, criteria: ScoringCriteria): number;
  private calculateLogisticsCost(route: RouteOptimization): number;
}
```

**Design Decision:** Use weighted scoring for supplier selection (40% price, 30% reliability, 20% quality, 10% payment terms). Route optimization considers Indian road conditions, state borders, and vehicle restrictions. Predictive models use historical delivery data and external factors (weather, festivals, strikes).


### 9. Credit Risk AI and Payment Prediction (Requirement 5)

```typescript
// lib/services/ai/credit-risk-ai.ts
interface CreditScore {
  customerId: string;
  score: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  recommendedCreditLimit: number;
  paymentBehavior: 'excellent' | 'good' | 'average' | 'poor';
  dso: number; // Days Sales Outstanding
  defaultProbability: number;
}

interface PaymentPrediction {
  invoiceId: string;
  predictedPaymentDate: Date;
  delayProbability: number;
  expectedDelay: number; // days
  confidence: number;
}

class CreditRiskAI {
  private creditModel: MLModel;
  private paymentHistoryData: Map<string, PaymentHistory[]>;
  
  async calculateCreditScore(customerId: string): Promise<CreditScore>;
  async predictPaymentDelay(invoiceId: string): Promise<PaymentPrediction>;
  async recommendCreditTerms(customerId: string, orderValue: number): Promise<CreditTerms>;
  async identifyDefaultRisk(customerId: string): Promise<{ risk: boolean; probability: number }>;
  async prioritizeCollections(invoices: Invoice[]): Promise<Invoice[]>;
  async checkCreditLimit(customerId: string, orderValue: number): Promise<{ approved: boolean; reason?: string }>;
  private analyzePaymentPattern(history: PaymentHistory[]): PaymentPattern;
  private calculateDSO(customerId: string): number;
}
```

**Design Decision:** Credit scoring uses 6-month payment history, order frequency, and payment delays. ML model (Random Forest) trained on historical data with 85% accuracy target. Real-time credit checks during order creation with instant approval/rejection. Collection prioritization based on amount, aging, and recovery probability.


### 10. Smart Pricing Engine (Requirement 6)

```typescript
// lib/services/ai/smart-pricing-engine.ts
interface PricingRecommendation {
  productId: string;
  currentPrice: number;
  recommendedPrice: number;
  minPrice: number; // Cost + minimum margin
  maxPrice: number; // Market ceiling
  expectedMargin: number;
  demandElasticity: number;
  competitorPrices: number[];
  reasoning: string;
}

interface DynamicPricingRule {
  condition: 'high_stock' | 'low_stock' | 'seasonal_peak' | 'seasonal_low' | 'competitor_change';
  priceAdjustment: number; // percentage
  maxDiscount: number;
  minMargin: number;
}

class SmartPricingEngine {
  private pricingModel: MLModel;
  private competitorPrices: Map<string, number[]>;
  private demandCurves: Map<string, DemandCurve>;
  
  async recommendPrice(productId: string, channel: 'b2b' | 'b2c'): Promise<PricingRecommendation>;
  async calculateMinimumPrice(productId: string): Promise<number>;
  async suggestPromotionalPricing(productId: string, targetTurnover: number): Promise<PricingRecommendation>;
  async identifyPricingOpportunities(category: string): Promise<Product[]>;
  async applyDynamicPricing(rules: DynamicPricingRule[]): Promise<PriceUpdate[]>;
  private analyzeDemandElasticity(productId: string): number;
  private getCompetitorPrices(productId: string): Promise<number[]>;
}
```

**Design Decision:** Pricing considers cost, margin targets, competitor prices, demand, and inventory levels. B2B pricing includes volume discounts. Dynamic pricing adjusts automatically based on rules (e.g., 10% discount when stock >90 days). Minimum price enforced to prevent losses. Competitor price tracking via manual input or web scraping (where legal).


### 11. Working Capital Optimization (Requirement 8)

```typescript
// lib/services/ai/working-capital-ai.ts
interface CashFlowForecast {
  date: Date;
  expectedInflow: number;
  expectedOutflow: number;
  netCashFlow: number;
  closingBalance: number;
  shortfallRisk: number;
}

interface WorkingCapitalMetrics {
  dso: number; // Days Sales Outstanding
  dpo: number; // Days Payable Outstanding
  inventoryTurnover: number;
  cashConversionCycle: number;
  workingCapitalRatio: number;
}

class WorkingCapitalAI {
  private cashFlowModel: ProphetModel;
  private historicalData: CashFlowHistory[];
  
  async generateCashFlowForecast(days: number): Promise<CashFlowForecast[]>;
  async identifyCashShortfall(threshold: number): Promise<CashShortfallAlert[]>;
  async recommendPaymentTiming(payables: Payable[]): Promise<PaymentSchedule[]>;
  async suggestCollectionActions(receivables: Receivable[]): Promise<CollectionAction[]>;
  async calculateWorkingCapitalMetrics(): Promise<WorkingCapitalMetrics>;
  async optimizeInventoryInvestment(products: Product[]): Promise<InventoryOptimization[]>;
  async suggestFinancingOptions(shortfall: number): Promise<FinancingOption[]>;
  private predictReceivableCollection(receivable: Receivable): Date;
  private calculateOptimalPaymentDate(payable: Payable): Date;
}
```

**Design Decision:** 90-day rolling forecast updated daily. Alerts sent 15 days before predicted shortfalls. Payment timing optimized to maximize cash retention while maintaining supplier relationships (pay on last day of terms). Collection acceleration through early payment discounts (2/10 net 30). Industry benchmarks from MSME sector data.


### 12. Business Intelligence Dashboard (Requirement 9)

```typescript
// lib/services/ai/business-intelligence.ts
interface BusinessInsight {
  type: 'opportunity' | 'risk' | 'trend' | 'anomaly';
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  actionable: boolean;
  recommendedAction?: string;
  metrics: Record<string, number>;
}

interface DashboardMetrics {
  dailySales: number;
  profitMargin: number;
  inventoryValue: number;
  outstandingReceivables: number;
  cashPosition: number;
  topProducts: Product[];
  topCustomers: Customer[];
  trends: Trend[];
}

class BusinessIntelligence {
  private anomalyDetector: MLModel;
  private trendAnalyzer: TrendAnalyzer;
  
  async generateDashboard(userId: string): Promise<DashboardMetrics>;
  async generateInsights(period: 'daily' | 'weekly' | 'monthly'): Promise<BusinessInsight[]>;
  async detectAnomalies(metrics: Metric[]): Promise<Anomaly[]>;
  async predictRevenue(months: number): Promise<RevenueForecast>;
  async comparePerformance(period: string): Promise<PerformanceComparison>;
  async runWhatIfAnalysis(scenario: Scenario): Promise<WhatIfResult>;
  async identifyTopPerformers(category: 'products' | 'customers' | 'regions'): Promise<any[]>;
  private generateNaturalLanguageInsight(data: any, language: string): string;
}
```

**Design Decision:** Dashboard updates in real-time using WebSocket connections. Insights generated using rule-based system + ML anomaly detection. Natural language summaries in user's preferred language (Hindi/English). What-if analysis uses Monte Carlo simulation for scenarios. Benchmarks from anonymized MSME data.


### 13. Fraud Detection System (Requirement 12)

```typescript
// lib/services/ai/fraud-detection.ts
interface FraudAlert {
  transactionId: string;
  alertType: 'duplicate_invoice' | 'unusual_discount' | 'irregular_timing' | 
             'fake_gstin' | 'suspicious_pattern' | 'inventory_shrinkage';
  riskScore: number; // 0-100
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  evidence: string[];
  recommendedAction: string;
}

class FraudDetection {
  private fraudModel: IsolationForestModel;
  private normalBehaviorProfiles: Map<string, BehaviorProfile>;
  
  async analyzeTransaction(transaction: Transaction): Promise<FraudAlert | null>;
  async detectEmployeeFraud(employeeId: string): Promise<FraudAlert[]>;
  async validateGSTIN(gstin: string): Promise<{ valid: boolean; risk: string }>;
  async detectInventoryShrinkage(warehouseId: string): Promise<ShrinkageReport>;
  async identifySuspiciousPatterns(customerId: string): Promise<Pattern[]>;
  async monitorRefunds(period: string): Promise<RefundAnalysis>;
  private buildBehaviorProfile(userId: string): BehaviorProfile;
  private calculateAnomalyScore(transaction: Transaction, profile: BehaviorProfile): number;
}

// Fraud detection rules
const FRAUD_RULES = {
  duplicateInvoice: (invoice: Invoice) => checkDuplicateNumber(invoice),
  roundedAmounts: (amount: number) => amount % 1000 === 0 && amount > 10000,
  unusualTiming: (time: Date) => time.getHours() < 6 || time.getHours() > 22,
  excessiveDiscount: (discount: number, price: number) => discount > price * 0.5,
  rapidRefunds: (customerId: string) => getRefundCount(customerId, 30) > 5
};
```

**Design Decision:** Real-time fraud detection using Isolation Forest algorithm for anomaly detection. GSTIN validation against GST portal with pattern matching for fake numbers. Employee behavior profiling with alerts for deviations. Inventory shrinkage tracked by location and product with ML-based normal range calculation.


### 14. Ultra-Simple UI Components (Requirements 17, 21, 23)

```typescript
// components/ai/SimplifiedUI.tsx
interface SimplifiedButtonProps {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  color: 'green' | 'red' | 'blue' | 'orange';
  size: 'large' | 'medium';
}

interface ProgressStepProps {
  steps: string[];
  currentStep: number;
  language: string;
}

interface DashboardCardProps {
  title: string;
  value: number | string;
  trend?: 'up' | 'down';
  trendValue?: number;
  color: 'green' | 'red' | 'blue' | 'orange';
  icon: ReactNode;
  onClick?: () => void;
}

// Design system for non-tech users
const UI_GUIDELINES = {
  minTouchTarget: 48, // pixels
  maxOptionsPerScreen: 7,
  fontSize: {
    label: 16,
    value: 24,
    heading: 20
  },
  colors: {
    success: '#10B981', // Green
    danger: '#EF4444',  // Red
    info: '#3B82F6',    // Blue
    warning: '#F59E0B'  // Orange
  },
  spacing: {
    card: 16,
    button: 12,
    section: 24
  }
};
```

**Design Decision:** Mobile-first design with 48px minimum touch targets. Maximum 5-7 primary actions per screen to avoid cognitive overload. Consistent color coding (green=success/profit, red=alert/loss, blue=info, orange=pending). Large fonts (16px minimum) for readability. Icons from daily life (shopping bag, truck, calculator) for familiarity.


### 15. Guided Workflows and Onboarding (Requirements 19, 28)

```typescript
// lib/services/ai/guided-workflows.ts
interface Tutorial {
  id: string;
  title: string;
  steps: TutorialStep[];
  estimatedTime: number;
  category: string;
  language: string;
}

interface TutorialStep {
  title: string;
  description: string;
  targetElement: string;
  action: 'highlight' | 'click' | 'input' | 'wait';
  helpText: string;
  videoUrl?: string;
}

interface OnboardingProgress {
  userId: string;
  currentStep: number;
  completedTutorials: string[];
  skippedSteps: string[];
  businessSetup: boolean;
  firstInvoiceCreated: boolean;
  gstConfigured: boolean;
}

class GuidedWorkflows {
  private tutorials: Map<string, Tutorial>;
  private userProgress: Map<string, OnboardingProgress>;
  
  async startTutorial(tutorialId: string, userId: string): Promise<void>;
  async getNextStep(userId: string): Promise<TutorialStep>;
  async markStepComplete(userId: string, stepId: string): Promise<void>;
  async suggestTutorial(context: string): Promise<Tutorial>;
  async trackUserStuck(userId: string, screenId: string, duration: number): Promise<void>;
  async generateContextualHelp(screenId: string, language: string): Promise<string>;
  private detectUserConfusion(userId: string): boolean;
}

// Common workflows
const COMMON_WORKFLOWS = [
  { id: 'create-invoice', title: 'Bill Kaise Banaye', steps: 5, priority: 1 },
  { id: 'add-product', title: 'Product Kaise Add Karein', steps: 4, priority: 2 },
  { id: 'record-payment', title: 'Payment Record Kaise Karein', steps: 3, priority: 3 },
  { id: 'check-stock', title: 'Stock Kaise Check Karein', steps: 2, priority: 4 },
  { id: 'gst-filing', title: 'GST Return Kaise Bharen', steps: 6, priority: 5 }
];
```

**Design Decision:** Interactive tutorials with animated arrows and highlights. First-time users see tutorial offer, can skip and access later. Video tutorials in Hindi and English showing real Indian business scenarios. Proactive help after 30 seconds of inactivity. 5-step onboarding wizard with optional steps. Sample data provided for exploration. Virtual assistant provides daily tips for first week.


### 16. Smart Defaults and Auto-Fill (Requirement 20)

```typescript
// lib/services/ai/smart-defaults.ts
interface SmartSuggestion {
  field: string;
  value: any;
  confidence: number;
  reasoning: string;
}

interface FrequentPattern {
  userId: string;
  context: string;
  patterns: Map<string, any>;
  frequency: number;
}

class SmartDefaults {
  private userPatterns: Map<string, FrequentPattern[]>;
  private suggestionEngine: MLModel;
  
  async suggestCustomer(phoneOrName: string): Promise<Customer[]>;
  async suggestProducts(customerId: string, context: string): Promise<Product[]>;
  async autoFillInvoice(customerId: string): Promise<Partial<Invoice>>;
  async suggestPaymentTerms(customerId: string): Promise<PaymentTerms>;
  async rememberFrequentValues(userId: string, field: string, value: any): Promise<void>;
  async suggestCompleteTransaction(customerId: string): Promise<Transaction>;
  async autoFillGSTRate(hsnCode: string): Promise<number>;
  private learnFromUserBehavior(userId: string, action: string): void;
  private fuzzyMatchCustomer(input: string): Customer[];
}

// Auto-fill rules
const AUTOFILL_RULES = {
  gstRate: (hsnCode: string) => GST_RATES[hsnCode] || 18,
  paymentTerms: (customerType: string) => customerType === 'wholesale' ? 30 : 0,
  discount: (customerTier: string) => DISCOUNT_TIERS[customerTier] || 0,
  shippingMethod: (distance: number) => distance > 500 ? 'courier' : 'own_vehicle'
};
```

**Design Decision:** Learn from user behavior to suggest defaults. Fuzzy matching for customer search (handles typos, partial names). Auto-calculate totals, taxes in real-time. Product suggestions based on customer purchase history and frequently bought together patterns. Remember last 10 transactions per customer for quick repeat orders. GST rates auto-filled from HSN codes.


### 17. Offline-First Architecture (Requirement 25)

```typescript
// lib/services/ai/offline-manager.ts
interface SyncItem {
  id: string;
  type: 'invoice' | 'payment' | 'product' | 'customer';
  operation: 'create' | 'update' | 'delete';
  data: any;
  timestamp: Date;
  priority: 'critical' | 'high' | 'medium' | 'low';
  synced: boolean;
}

interface ConflictResolution {
  itemId: string;
  localVersion: any;
  serverVersion: any;
  resolution: 'local' | 'server' | 'merge' | 'manual';
  resolvedData: any;
}

class OfflineManager {
  private localDB: IDBDatabase;
  private syncQueue: SyncItem[];
  private conflictResolver: ConflictResolver;
  
  async saveOffline(type: string, data: any): Promise<string>;
  async syncToServer(): Promise<SyncResult>;
  async resolveConflicts(conflicts: Conflict[]): Promise<ConflictResolution[]>;
  async getPendingSyncItems(): Promise<SyncItem[]>;
  async compressDataForSync(items: SyncItem[]): Promise<Blob>;
  async prioritizeSyncItems(items: SyncItem[]): SyncItem[];
  private detectConflicts(localData: any, serverData: any): Conflict[];
  private applySmartConflictResolution(conflict: Conflict): ConflictResolution;
}

// Sync priorities
const SYNC_PRIORITIES = {
  invoice: 'critical',
  payment: 'critical',
  customer: 'high',
  product: 'medium',
  report: 'low'
};
```

**Design Decision:** IndexedDB for local storage with Dexie.js wrapper. All core operations (billing, inventory, payments) work offline. Automatic sync when online with retry logic. Conflict resolution favors most recent changes with user override. Critical data (invoices, payments) synced first. Data compression for 2G/3G networks. Clear online/offline indicators with pending sync count.


### 18. WhatsApp Integration (Requirement 22)

```typescript
// lib/services/ai/whatsapp-integration.ts
interface WhatsAppMessage {
  to: string; // Phone number with country code
  type: 'text' | 'document' | 'image' | 'template';
  content: string | Buffer;
  templateName?: string;
  templateParams?: string[];
}

interface WhatsAppOrder {
  customerId: string;
  phoneNumber: string;
  message: string;
  products: string[];
  parsedOrder: Order;
}

class WhatsAppIntegration {
  private whatsappAPI: WhatsAppBusinessClient;
  private messageParser: NLPEngine;
  
  async sendInvoice(invoiceId: string, phoneNumber: string): Promise<void>;
  async sendPaymentReminder(customerId: string): Promise<void>;
  async sendDailySummary(userId: string): Promise<void>;
  async parseOrderMessage(message: string, customerId: string): Promise<WhatsAppOrder>;
  async sendProductCatalog(customerId: string): Promise<void>;
  async sendPaymentConfirmation(paymentId: string, phoneNumber: string): Promise<void>;
  async handleIncomingMessage(message: WhatsAppMessage): Promise<void>;
  private generateInvoicePDF(invoiceId: string): Promise<Buffer>;
  private formatBusinessSummary(data: DashboardMetrics, language: string): string;
}

// WhatsApp templates
const WHATSAPP_TEMPLATES = {
  invoice: 'invoice_notification',
  payment_reminder: 'payment_due_reminder',
  payment_confirmation: 'payment_received',
  daily_summary: 'business_summary',
  order_confirmation: 'order_confirmed'
};
```

**Design Decision:** Use WhatsApp Business API for automated messaging. Invoice PDFs sent as documents with preview. Order parsing using NLP to extract products and quantities. Daily summary sent at user-preferred time (default 9 AM). Product catalog with images, prices, stock status. Track delivery and read receipts for follow-up. Support for Hindi and English messages.


### 19. Intelligent Notification System (Requirement 24)

```typescript
// lib/services/ai/notification-manager.ts
interface SmartNotification {
  id: string;
  type: 'alert' | 'reminder' | 'insight' | 'action_required';
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
  channels: ('app' | 'sms' | 'whatsapp' | 'email')[];
  scheduledTime?: Date;
  language: string;
}

interface NotificationPreferences {
  userId: string;
  channels: {
    app: boolean;
    sms: boolean;
    whatsapp: boolean;
    email: boolean;
  };
  quietHours: { start: string; end: string };
  categories: {
    inventory: boolean;
    payments: boolean;
    gst: boolean;
    insights: boolean;
  };
}

class NotificationManager {
  private notificationQueue: SmartNotification[];
  private userPreferences: Map<string, NotificationPreferences>;
  
  async sendNotification(notification: SmartNotification): Promise<void>;
  async scheduleNotification(notification: SmartNotification, time: Date): Promise<void>;
  async groupNotifications(notifications: SmartNotification[]): Promise<SmartNotification[]>;
  async generateMorningSummary(userId: string): Promise<SmartNotification>;
  async sendCriticalAlert(type: string, data: any): Promise<void>;
  async updatePreferences(userId: string, preferences: NotificationPreferences): Promise<void>;
  private shouldSendNow(notification: SmartNotification, preferences: NotificationPreferences): boolean;
  private prioritizeNotifications(notifications: SmartNotification[]): SmartNotification[];
}

// Notification templates
const NOTIFICATION_TEMPLATES = {
  low_stock: { hi: 'Stock kam hai - {{product}} ka order karein', en: 'Low stock - Order {{product}}' },
  payment_due: { hi: '{{customer}} ka payment due hai - ₹{{amount}}', en: 'Payment due from {{customer}} - ₹{{amount}}' },
  gst_deadline: { hi: 'GST return {{days}} din mein bharna hai', en: 'GST return due in {{days}} days' },
  large_order: { hi: 'Bada order - {{customer}} ne ₹{{amount}} ka order diya', en: 'Large order - {{customer}} placed ₹{{amount}} order' }
};
```

**Design Decision:** Push notifications for critical events with actionable buttons. Simple language avoiding jargon. Snooze and mark-as-done actions. Morning summary at 8 AM with today's agenda. Unusual activity alerts (large discounts, high-value transactions). Notification grouping to prevent fatigue. User-configurable preferences for timing, frequency, channels. Quiet hours respected (default 10 PM - 7 AM).


### 20. Contextual Smart Suggestions (Requirement 27)

```typescript
// lib/services/ai/contextual-suggestions.ts
interface ContextualSuggestion {
  context: string;
  suggestions: Suggestion[];
  reasoning: string;
}

interface Suggestion {
  action: string;
  label: string;
  icon: string;
  priority: number;
  data?: any;
}

class ContextualSuggestions {
  private userBehaviorModel: MLModel;
  private contextHistory: Map<string, Context[]>;
  
  async getSuggestions(context: string, userId: string): Promise<ContextualSuggestion>;
  async suggestNextAction(currentScreen: string, userData: any): Promise<Suggestion[]>;
  async suggestProductBundle(customerId: string, productId: string): Promise<Product[]>;
  async suggestOptimalTiming(action: string, customerId: string): Promise<Date>;
  async learnFromUserAction(userId: string, suggestion: Suggestion, accepted: boolean): Promise<void>;
  private analyzeContext(context: string): ContextAnalysis;
  private rankSuggestions(suggestions: Suggestion[], userHistory: Context[]): Suggestion[];
}

// Context-based suggestions
const CONTEXTUAL_RULES = {
  'customer_with_pending_payment': [
    { action: 'send_reminder', label: 'Send Reminder', icon: 'bell', priority: 1 },
    { action: 'call_customer', label: 'Call Customer', icon: 'phone', priority: 2 },
    { action: 'offer_discount', label: 'Offer Early Payment Discount', icon: 'percent', priority: 3 }
  ],
  'low_stock_product': [
    { action: 'create_po', label: 'Create Purchase Order', icon: 'shopping-cart', priority: 1 },
    { action: 'check_alternatives', label: 'Check Alternative Products', icon: 'search', priority: 2 }
  ],
  'creating_invoice': [
    { action: 'suggest_products', label: 'Frequently Bought Together', icon: 'package', priority: 1 },
    { action: 'apply_discount', label: 'Apply Customer Discount', icon: 'percent', priority: 2 }
  ]
};
```

**Design Decision:** Context-aware suggestions based on current screen and user data. ML model learns from user acceptance/rejection of suggestions. Product bundling based on purchase history and association rules. Optimal timing suggestions (e.g., best time to call customer based on past interactions). Seasonal suggestions (e.g., stock up before Diwali). Proactive suggestions appear as floating action buttons or inline prompts.


### 21. Quick Actions and Shortcuts (Requirement 26)

```typescript
// lib/services/ai/quick-actions.ts
interface QuickAction {
  id: string;
  label: string;
  icon: string;
  shortcut?: string;
  action: () => void;
  frequency: number;
}

interface CommandPaletteItem {
  id: string;
  label: string;
  keywords: string[];
  action: () => void;
  category: string;
}

class QuickActions {
  private userActions: Map<string, QuickAction[]>;
  private commandPalette: CommandPaletteItem[];
  
  async getFrequentActions(userId: string, limit: number): Promise<QuickAction[]>;
  async trackAction(userId: string, actionId: string): Promise<void>;
  async createCustomShortcut(userId: string, action: QuickAction): Promise<void>;
  async searchCommands(query: string): Promise<CommandPaletteItem[]>;
  async getRecentActions(userId: string, limit: number): Promise<QuickAction[]>;
  async executeBulkOperation(operation: string, items: any[]): Promise<void>;
  private rankActionsByFrequency(actions: QuickAction[]): QuickAction[];
}

// Default quick actions
const DEFAULT_QUICK_ACTIONS = [
  { id: 'new_invoice', label: 'New Invoice', icon: 'file-text', shortcut: 'Ctrl+N' },
  { id: 'record_payment', label: 'Record Payment', icon: 'dollar-sign', shortcut: 'Ctrl+P' },
  { id: 'check_stock', label: 'Check Stock', icon: 'package', shortcut: 'Ctrl+I' },
  { id: 'add_customer', label: 'Add Customer', icon: 'user-plus', shortcut: 'Ctrl+U' },
  { id: 'view_dashboard', label: 'Dashboard', icon: 'home', shortcut: 'Ctrl+D' }
];

// Keyboard shortcuts
const KEYBOARD_SHORTCUTS = {
  'Ctrl+N': 'new_invoice',
  'Ctrl+P': 'record_payment',
  'Ctrl+S': 'save',
  'Ctrl+K': 'command_palette',
  'Ctrl+I': 'check_stock',
  'Ctrl+/': 'help'
};
```

**Design Decision:** Floating action button (FAB) shows 5 most common actions based on user behavior. Keyboard shortcuts for power users. Command palette (Ctrl+K) for quick navigation and actions. Recent actions menu for quick repeat. Bulk operations with confirmation dialogs. Barcode scanner integration for rapid product entry. Custom shortcuts saved per user.


### 22. Accessibility Features (Requirement 29)

```typescript
// lib/services/ai/accessibility.ts
interface AccessibilitySettings {
  userId: string;
  textSize: number; // 100-200%
  highContrast: boolean;
  screenReader: boolean;
  voiceOutput: boolean;
  oneHandedMode: boolean;
  reducedMotion: boolean;
  keyboardNavigation: boolean;
}

class AccessibilityManager {
  private settings: Map<string, AccessibilitySettings>;
  
  async updateSettings(userId: string, settings: Partial<AccessibilitySettings>): Promise<void>;
  async enableHighContrast(): Promise<void>;
  async adjustTextSize(percentage: number): Promise<void>;
  async enableVoiceOutput(language: string): Promise<void>;
  async optimizeForOneHanded(): Promise<void>;
  async announceScreenContent(element: HTMLElement): Promise<void>;
  private applyARIALabels(elements: HTMLElement[]): void;
  private ensureKeyboardNavigation(): void;
}

// Accessibility guidelines
const ACCESSIBILITY_STANDARDS = {
  minTextSize: 16, // pixels
  minContrastRatio: 4.5, // WCAG AA
  maxTouchTargetSize: 48, // pixels
  focusIndicatorWidth: 2, // pixels
  animationDuration: 200, // ms (reduced motion)
  keyboardNavigationOrder: 'logical'
};
```

**Design Decision:** Text size adjustable 100-200% without layout breaking. High contrast mode with WCAG AA compliance (4.5:1 ratio). Screen reader support with proper ARIA labels. Voice output reads screen content in user's language. One-handed mode moves controls to bottom half of screen. No time-based interactions requiring quick responses. Keyboard navigation with visible focus indicators. Reduced motion option for animations.


### 23. Simplified Accounting System (Requirement 15)

```typescript
// lib/services/ai/simplified-accounting.ts
interface SimplifiedTransaction {
  id: string;
  type: 'maal_khareed' | 'maal_becha' | 'kiraya' | 'bijli_pani' | 'salary' | 'other';
  amount: number;
  description: string;
  date: Date;
  category: string;
  categoryHindi: string;
}

interface SimplifiedReport {
  title: string;
  titleHindi: string;
  summary: string;
  summaryHindi: string;
  metrics: {
    label: string;
    labelHindi: string;
    value: number;
    formatted: string;
  }[];
}

class SimplifiedAccounting {
  private categoryMapping: Map<string, string>;
  
  async categorizeExpense(description: string): Promise<string>;
  async generateSimpleSummary(period: string, language: string): Promise<SimplifiedReport>;
  async explainFinancialTerm(term: string, language: string): Promise<string>;
  async calculateProfitMargin(productId: string): Promise<{ margin: number; explanation: string }>;
  async explainBreakEven(fixedCosts: number, variableC ost: number, price: number): Promise<string>;
  async generateDeadlineReminder(deadline: Date, type: string, language: string): Promise<string>;
  private translateAccountingTerm(term: string, language: string): string;
}

// Simplified category mapping
const SIMPLE_CATEGORIES = {
  'maal_khareed': { en: 'Purchases', hi: 'माल खरीद', icon: 'shopping-cart' },
  'maal_becha': { en: 'Sales', hi: 'माल बेचा', icon: 'trending-up' },
  'kiraya': { en: 'Rent', hi: 'किराया', icon: 'home' },
  'bijli_pani': { en: 'Utilities', hi: 'बिजली-पानी', icon: 'zap' },
  'salary': { en: 'Salaries', hi: 'वेतन', icon: 'users' },
  'transport': { en: 'Transportation', hi: 'ट्रांसपोर्ट', icon: 'truck' },
  'bank_charges': { en: 'Bank Charges', hi: 'बैंक चार्ज', icon: 'credit-card' }
};

// Plain language explanations
const PLAIN_LANGUAGE = {
  profit: { hi: 'आपका मुनाफा', en: 'Your profit' },
  loss: { hi: 'आपका नुकसान', en: 'Your loss' },
  due: { hi: 'बाकी', en: 'Outstanding' },
  paid: { hi: 'चुकाया', en: 'Paid' }
};
```

**Design Decision:** Avoid accounting jargon, use everyday Hindi/English terms. Auto-categorize expenses using NLP. Plain language summaries (e.g., "Aapka munafa is mahine ₹50,000 hai"). Guided workflows with step-by-step instructions. Visual explanations for concepts like profit margin, break-even. Deadline reminders in simple terms. Contextual help explaining each field.


### 24. Competitive Intelligence (Requirement 14)

```typescript
// lib/services/ai/competitive-intelligence.ts
interface MarketInsight {
  type: 'emerging_category' | 'declining_segment' | 'pricing_trend' | 'opportunity';
  title: string;
  description: string;
  impact: number; // Potential revenue impact
  confidence: number;
  actionable: boolean;
  recommendedAction?: string;
}

interface BenchmarkData {
  metric: string;
  yourValue: number;
  industryAverage: number;
  topPerformers: number;
  percentile: number;
}

class CompetitiveIntelligence {
  private marketData: MarketDataProvider;
  private trendAnalyzer: TrendAnalyzer;
  
  async identifyEmergingTrends(category: string): Promise<MarketInsight[]>;
  async benchmarkPerformance(businessType: string, region: string): Promise<BenchmarkData[]>;
  async identifyOpportunities(salesData: SalesHistory[]): Promise<MarketInsight[]>;
  async trackCompetitorPricing(productCategory: string): Promise<PricingTrend[]>;
  async identifyUnderservedSegments(region: string): Promise<CustomerSegment[]>;
  async predictMarketDemand(productId: string, months: number): Promise<DemandForecast>;
  private analyzeGrowthRate(salesData: SalesHistory[]): number;
  private identifyDecliningSeg ments(salesData: SalesHistory[]): string[];
}
```

**Design Decision:** Analyze sales trends to identify emerging/declining categories. Benchmark against anonymized MSME data by business type and region. Identify underserved customer segments and geographic areas. Track competitor pricing through manual input or web scraping. Predict market demand using historical data and external factors. Suggest new product opportunities based on market gaps.


### 25. Data Interconnection System (Requirement 30)

```typescript
// lib/services/ai/data-interconnection.ts
interface DataLink {
  sourceEntity: string;
  sourceId: string;
  targetEntity: string;
  targetId: string;
  linkType: string;
  metadata: Record<string, any>;
}

interface AuditTrail {
  transactionId: string;
  timestamp: Date;
  entity: string;
  operation: 'create' | 'update' | 'delete';
  userId: string;
  changes: Record<string, any>;
  relatedEntities: DataLink[];
  complianceImpact: string[];
}

class DataInterconnection {
  private linkRegistry: Map<string, DataLink[]>;
  private auditLog: AuditTrail[];
  
  async linkTransaction(transaction: Transaction): Promise<void>;
  async getRelatedEntities(entityType: string, entityId: string): Promise<DataLink[]>;
  async traceDataFlow(transactionId: string): Promise<DataFlowDiagram>;
  async generateComplianceReport(period: string): Promise<ComplianceReport>;
  async exportForAuditor(format: 'excel' | 'pdf' | 'tally_xml'): Promise<Buffer>;
  async validateDataIntegrity(): Promise<IntegrityReport>;
  private createDataLink(source: Entity, target: Entity, linkType: string): DataLink;
  private updateRelatedEntities(entity: Entity, changes: any): Promise<void>;
}

// Data interconnection rules
const INTERCONNECTION_RULES = {
  sale: {
    links: ['customer', 'products', 'inventory', 'accounts', 'gst', 'payment'],
    updates: ['inventory_quantity', 'customer_balance', 'revenue_account', 'gst_liability']
  },
  purchase: {
    links: ['supplier', 'products', 'inventory', 'accounts', 'gst', 'payment'],
    updates: ['inventory_quantity', 'supplier_balance', 'expense_account', 'gst_credit']
  },
  payment: {
    links: ['invoice', 'customer', 'bank_account', 'accounts'],
    updates: ['customer_balance', 'bank_balance', 'cash_flow']
  }
};
```

**Design Decision:** Every transaction automatically creates links to all related entities (customer, products, inventory, accounts, GST, payments). Real-time updates across all modules when any transaction is recorded. Complete audit trail showing data flow for compliance verification. Export formats for CA/auditors (Excel, PDF, Tally XML) with all interconnections preserved. Data integrity validation runs daily to ensure consistency.


## Data Models

### Core AI Data Models

```typescript
// AI Training Data
interface TrainingData {
  id: string;
  modelType: 'demand_forecast' | 'credit_risk' | 'pricing' | 'fraud_detection';
  features: Record<string, any>;
  label: any;
  timestamp: Date;
  userId: string;
}

// ML Model Metadata
interface MLModelMetadata {
  modelId: string;
  modelType: string;
  version: string;
  accuracy: number;
  lastTrained: Date;
  trainingDataSize: number;
  features: string[];
  hyperparameters: Record<string, any>;
}

// User Behavior Profile
interface UserBehaviorProfile {
  userId: string;
  preferredLanguage: string;
  commonActions: string[];
  workingHours: { start: string; end: string };
  deviceType: 'mobile' | 'desktop' | 'tablet';
  skillLevel: 'beginner' | 'intermediate' | 'advanced';
  completedTutorials: string[];
}

// Festival and Seasonal Data
interface SeasonalPattern {
  productId: string;
  season: string;
  festival: string;
  demandMultiplier: number;
  historicalData: { date: Date; sales: number }[];
  confidence: number;
}

// GST Compliance Data
interface GSTComplianceRecord {
  id: string;
  period: string;
  gstin: string;
  filingStatus: 'pending' | 'filed' | 'late' | 'revised';
  gstr1Filed: boolean;
  gstr3bFiled: boolean;
  itcClaimed: number;
  taxPaid: number;
  reconciliationStatus: 'matched' | 'mismatched' | 'pending';
  mismatches: GSTMismatch[];
}
```


## Error Handling

### AI Service Error Handling

```typescript
// lib/services/ai/error-handler.ts
class AIErrorHandler {
  async handleModelError(error: Error, modelType: string): Promise<void> {
    // Log error with context
    await this.logError(error, { modelType, timestamp: new Date() });
    
    // Fallback to rule-based system
    if (modelType === 'demand_forecast') {
      return this.fallbackToHistoricalAverage();
    }
    
    // Notify admin for critical failures
    if (this.isCritical(error)) {
      await this.notifyAdmin(error);
    }
  }
  
  async handleAPIError(error: Error, service: string): Promise<void> {
    // Retry with exponential backoff
    if (this.isRetryable(error)) {
      return this.retryWithBackoff(service);
    }
    
    // Use cached data if available
    if (service === 'gst_portal') {
      return this.useCachedGSTData();
    }
  }
  
  async handleOfflineError(operation: string): Promise<void> {
    // Queue for later sync
    await this.queueForSync(operation);
    
    // Show user-friendly message
    return this.showOfflineMessage(operation);
  }
}
```

**Error Handling Strategy:**
- **ML Model Failures:** Fallback to rule-based systems or historical averages
- **API Failures:** Retry with exponential backoff (3 attempts), use cached data if available
- **Offline Errors:** Queue operations for sync, show clear offline indicators
- **User Input Errors:** Friendly messages in user's language with correction suggestions
- **Data Validation Errors:** Highlight specific fields, provide examples of correct format
- **GST Portal Errors:** Retry automatically, save draft returns, notify user of portal issues

### User-Friendly Error Messages

```typescript
const ERROR_MESSAGES = {
  hi: {
    offline: 'Internet nahi hai. Data save ho gaya hai, baad mein sync hoga.',
    invalid_gstin: 'GSTIN galat hai. Kripya check karein.',
    low_stock: 'Stock kam hai. Kya aap order karna chahte hain?',
    payment_failed: 'Payment record nahi hua. Kripya phir se try karein.',
    gst_portal_down: 'GST portal abhi available nahi hai. Thodi der baad try karein.'
  },
  en: {
    offline: 'No internet. Data saved, will sync later.',
    invalid_gstin: 'Invalid GSTIN. Please check.',
    low_stock: 'Low stock. Would you like to order?',
    payment_failed: 'Payment not recorded. Please try again.',
    gst_portal_down: 'GST portal unavailable. Please try later.'
  }
};
```


## Testing Strategy

### AI Model Testing

**Unit Testing:**
- Test individual AI components (NLP engine, demand forecasting, credit scoring)
- Mock external APIs (GST portal, WhatsApp, Speech-to-Text)
- Test edge cases (empty data, extreme values, invalid inputs)
- Validate model accuracy against test datasets

**Integration Testing:**
- Test AI services with real ERP modules (inventory, finance, sales)
- Test offline-online sync scenarios
- Test multilingual functionality across all 22 languages
- Test voice interface with various accents and speech patterns

**Performance Testing:**
- Load test with 10,000+ products and 100,000+ transactions
- Test response times for AI predictions (<2 seconds target)
- Test offline performance on low-end devices
- Test sync performance on 2G/3G networks

**Accuracy Testing:**
- Demand forecasting: Target 85% accuracy within ±20% range
- Credit scoring: Target 85% accuracy for payment delay prediction
- Fraud detection: Target <5% false positive rate
- NLP intent classification: Target 90% accuracy for common phrases

### User Acceptance Testing

**Usability Testing with Target Users:**
- Test with non-tech-savvy MSME owners (5-10 users)
- Test voice interface with Hindi-speaking users
- Test simplified UI with low-literacy users
- Test offline functionality in areas with poor connectivity

**Accessibility Testing:**
- Test with screen readers (NVDA, JAWS)
- Test high contrast mode
- Test keyboard navigation
- Test one-handed mobile operation

**Localization Testing:**
- Test all 22 Indian languages for UI correctness
- Test number and currency formatting
- Test date formatting
- Test RTL languages (Urdu, Sindhi, Kashmiri)

### Test Data

```typescript
// Sample test data for AI models
const TEST_DATA = {
  demandForecast: {
    products: 100,
    historicalDays: 365,
    festivals: ['Diwali', 'Holi', 'Eid'],
    expectedAccuracy: 0.85
  },
  creditScoring: {
    customers: 500,
    paymentHistory: 180, // days
    expectedAccuracy: 0.85
  },
  fraudDetection: {
    transactions: 10000,
    fraudRate: 0.02, // 2%
    maxFalsePositiveRate: 0.05
  },
  nlpEngine: {
    phrases: 1000,
    languages: ['hi', 'en', 'hinglish'],
    expectedAccuracy: 0.90
  }
};
```

### Continuous Monitoring

**Model Performance Monitoring:**
- Track prediction accuracy in production
- Monitor model drift and retrain when accuracy drops below threshold
- Track user corrections to improve models
- A/B test new model versions

**System Performance Monitoring:**
- Track API response times
- Monitor offline sync success rates
- Track user engagement with AI features
- Monitor error rates and types


## Implementation Considerations

### Performance Optimization

**Client-Side AI:**
- Use TensorFlow.js for on-device inference (demand forecasting, NLP)
- Quantize models to reduce size (8-bit quantization)
- Cache model predictions for frequently accessed data
- Lazy load AI models only when needed

**Server-Side AI:**
- Use GPU acceleration for training (NVIDIA CUDA)
- Batch predictions for efficiency
- Cache expensive computations (Redis)
- Use async processing for non-critical predictions

**Data Optimization:**
- Index frequently queried fields (product_id, customer_id, date)
- Partition large tables by date
- Use materialized views for complex aggregations
- Compress historical data

### Security Considerations

**Data Privacy:**
- Encrypt sensitive data at rest (AES-256)
- Encrypt data in transit (TLS 1.3)
- Anonymize data used for ML training
- Implement data retention policies (7 years for tax data)

**API Security:**
- Rate limiting for external APIs (GST portal, WhatsApp)
- API key rotation for third-party services
- Input validation and sanitization
- CSRF protection for all forms

**AI Model Security:**
- Validate model inputs to prevent adversarial attacks
- Monitor for model poisoning attempts
- Secure model storage and versioning
- Audit model predictions for bias

### Scalability

**Horizontal Scaling:**
- Stateless API design for easy scaling
- Load balancing across multiple servers
- Database read replicas for reporting
- CDN for static assets

**Vertical Scaling:**
- Optimize database queries
- Use connection pooling
- Implement caching layers (Redis)
- Optimize AI model inference

**Data Scaling:**
- Partition data by company/tenant
- Archive old data to cold storage
- Use time-series databases for metrics
- Implement data lifecycle management

### Deployment Strategy

**Phased Rollout:**
1. **Phase 1 (Month 1-2):** Core AI features (inventory intelligence, GST engine, Hindi NLP)
2. **Phase 2 (Month 3-4):** Advanced AI (credit risk, pricing, supply chain optimization)
3. **Phase 3 (Month 5-6):** Full multilingual support, voice interface, fraud detection
4. **Phase 4 (Month 7+):** Continuous improvement based on user feedback

**Feature Flags:**
- Enable/disable AI features per user or tenant
- A/B test new AI models
- Gradual rollout of experimental features
- Quick rollback if issues detected

**Monitoring and Alerting:**
- Real-time error tracking (Sentry)
- Performance monitoring (New Relic)
- User analytics (Mixpanel)
- Business metrics dashboard

### Maintenance and Updates

**Model Retraining:**
- Weekly retraining for demand forecasting models
- Monthly retraining for credit scoring models
- Quarterly retraining for fraud detection models
- Continuous learning from user corrections

**Data Updates:**
- Daily GST rate updates from government notifications
- Weekly festival calendar updates
- Monthly competitor pricing updates
- Quarterly industry benchmark updates

**System Updates:**
- Zero-downtime deployments using blue-green strategy
- Automated database migrations
- Backward compatibility for API changes
- Gradual rollout of UI changes


## Key Design Decisions and Rationales

### 1. Offline-First Architecture
**Decision:** All core operations work offline with automatic sync when online.
**Rationale:** Indian MSMEs often operate in areas with unreliable internet. Offline capability ensures business continuity and user confidence.

### 2. Hybrid AI Approach (Rule-Based + ML)
**Decision:** Use rule-based systems for common cases, ML for complex scenarios.
**Rationale:** Rule-based systems are fast, work offline, and are explainable. ML provides accuracy for complex patterns. Hybrid approach balances performance, accuracy, and reliability.

### 3. Edge AI with TensorFlow.js
**Decision:** Run AI models on device using TensorFlow.js for critical features.
**Rationale:** Reduces latency, works offline, reduces server costs, and protects data privacy. Essential for voice interface and real-time predictions.

### 4. Multilingual from Day One
**Decision:** Support all 22 Indian languages from initial release.
**Rationale:** Language is a major barrier for MSME adoption. Supporting regional languages from start demonstrates commitment and builds trust with diverse user base.

### 5. Voice-First for Low-Literacy Users
**Decision:** Voice interface as primary input method, not just an add-on.
**Rationale:** Many MSME owners have limited typing skills or literacy. Voice interface removes this barrier and makes system accessible to wider audience.

### 6. Simplified UI with Maximum 5-7 Options
**Decision:** Limit choices per screen to prevent cognitive overload.
**Rationale:** Based on Miller's Law (7±2 items in working memory). Reduces decision fatigue and makes system less intimidating for non-tech users.

### 7. GST Compliance as Core Feature, Not Add-On
**Decision:** Integrate GST compliance deeply into every transaction.
**Rationale:** GST compliance is mandatory and complex. Deep integration ensures accuracy, reduces manual work, and prevents costly errors.

### 8. WhatsApp as Primary Communication Channel
**Decision:** Use WhatsApp for invoices, reminders, and customer communication.
**Rationale:** WhatsApp has 500M+ users in India. Using familiar channel reduces friction and increases engagement.

### 9. Festival-Aware Demand Forecasting
**Decision:** Build Indian festival calendar into forecasting models.
**Rationale:** Indian retail has strong seasonal patterns tied to festivals. Generic forecasting models miss these patterns, leading to stockouts or overstock.

### 10. Smart Defaults Based on User Behavior
**Decision:** Learn from user actions to suggest defaults and auto-fill forms.
**Rationale:** Reduces data entry time, minimizes errors, and makes system feel intelligent and helpful.

### 11. Contextual Suggestions Over Generic Menus
**Decision:** Show relevant actions based on current context and user data.
**Rationale:** Reduces cognitive load, speeds up workflows, and helps users discover features naturally.

### 12. Plain Language Over Accounting Jargon
**Decision:** Use everyday Hindi/English terms instead of technical accounting terms.
**Rationale:** Most MSME owners are not accountants. Plain language makes system accessible and reduces intimidation factor.

### 13. Data Interconnection for Compliance
**Decision:** Automatically link all related data (sales, inventory, accounts, GST).
**Rationale:** Ensures data consistency, enables automatic compliance reporting, and provides complete audit trail required by Indian tax laws.

### 14. Progressive Enhancement for AI Features
**Decision:** Basic features work on all devices, advanced AI on capable devices.
**Rationale:** Ensures accessibility on low-end smartphones common in India while providing enhanced experience on better devices.

### 15. Privacy-First AI Training
**Decision:** Anonymize data for ML training, keep sensitive data local.
**Rationale:** Builds trust with users, complies with data protection regulations, and reduces security risks.

