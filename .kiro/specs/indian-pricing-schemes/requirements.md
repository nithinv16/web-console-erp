# Requirements Document: Indian Retail/Distributor Pricing & Scheme Management

## Introduction

This document specifies requirements for a comprehensive pricing and scheme management system tailored for Indian retailers, distributors, and small manufacturers. The system addresses concrete market demands including customer-specific pricing, complex discount schemes, B2B/B2C workflows, credit control, and GST compliance with fast POS capabilities.

## Glossary

- **Pricing Engine**: The core system component that evaluates and applies pricing rules at runtime
- **Scheme**: A promotional rule or discount program with conditions and actions (e.g., volume discounts, buy-X-get-Y)
- **Price List**: A collection of prices for products, applicable to specific customers, groups, or regions
- **Contract Pricing**: Fixed or volume-based pricing agreed with specific customers for a defined period
- **Party**: A customer or supplier entity in the system
- **Credit Limit**: Maximum outstanding amount allowed for a party
- **E-Invoice**: Electronic invoice compliant with Indian GST regulations
- **E-Waybill**: Electronic document required for goods movement under GST
- **Van Sales**: Mobile sales operations where billing happens on delivery vehicles
- **Negative Margin**: Situation where selling price is below cost price
- **Stacking Rules**: Logic determining if multiple schemes can be combined
- **MRP**: Maximum Retail Price (legally mandated ceiling price in India)
- **Trade Scheme**: Discount or incentive program for dealers/distributors
- **Reverse Charge**: GST mechanism where recipient pays tax instead of supplier
- **Composition Scheme**: Simplified GST scheme for small businesses

## Requirements

### Requirement 1: Customer-Specific Pricing Management

**User Story:** As a sales manager, I want to maintain different price lists for different customers and customer groups, so that I can honor negotiated contracts and market segmentation strategies.

#### Acceptance Criteria

1. WHEN a user creates a price list THEN the system SHALL allow assignment to global, region, customer group, or individual customer scope
2. WHEN multiple price lists apply to a customer THEN the system SHALL evaluate them in priority order (customer > group > region > global)
3. WHEN a price list has effective dates THEN the system SHALL apply prices only within the valid date range
4. WHEN contract pricing specifies volume tiers THEN the system SHALL apply stepped pricing based on order quantity
5. WHERE a customer has no specific pricing THEN the system SHALL inherit pricing from their customer group

### Requirement 2: Complex Scheme and Promotion Management

**User Story:** As a marketing manager, I want to create and manage trade schemes with multiple conditions and actions, so that I can run promotional campaigns that drive sales while controlling costs.

#### Acceptance Criteria

1. WHEN a user defines a scheme THEN the system SHALL support conditions including SKU set, date range, minimum quantity, and customer group
2. WHEN a scheme is defined THEN the system SHALL support actions including percentage discount, fixed amount off, free items, and extra quantity
3. WHEN a scheme has a budget limit THEN the system SHALL track utilization and prevent exceeding the allocated budget
4. WHEN multiple schemes apply THEN the system SHALL evaluate stacking rules to determine if schemes are exclusive or combinable
5. WHEN a scheme is created THEN the system SHALL provide a preview mode to show effective discount before activation

### Requirement 3: B2B and B2C Billing Workflows

**User Story:** As a billing operator, I want different invoice formats and tax treatments for B2B and B2C transactions, so that I can comply with regulations and meet customer expectations.

#### Acceptance Criteria

1. WHEN creating an invoice THEN the system SHALL select appropriate template based on transaction type (B2B, B2C, export, pro-forma)
2. WHEN a B2B transaction involves reverse charge THEN the system SHALL apply reverse charge tax treatment and display appropriate notes
3. WHEN a composition dealer creates an invoice THEN the system SHALL apply composition scheme tax rules
4. WHEN invoice value exceeds threshold THEN the system SHALL automatically generate e-invoice if enabled for that customer
5. WHERE a B2C transaction occurs THEN the system SHALL generate retail POS slip format instead of detailed invoice

### Requirement 4: Party-Wise Credit Control

**User Story:** As a credit controller, I want to monitor and enforce credit limits for each customer, so that I can minimize bad debt while maintaining customer relationships.

#### Acceptance Criteria

1. WHEN a customer is created THEN the system SHALL allow setting credit limit, credit days, and payment terms
2. WHEN an order is placed THEN the system SHALL check if total outstanding plus new order exceeds credit limit
3. WHEN credit limit is exceeded THEN the system SHALL block order or require manager override with reason
4. WHEN payments are overdue THEN the system SHALL calculate aging buckets (0-30, 31-60, 61-90, 90+ days)
5. WHEN payment reminders are due THEN the system SHALL send automated reminders via WhatsApp, SMS, or email

### Requirement 5: Multi-Location and Van Sales Support

**User Story:** As a distribution manager, I want to manage stock across locations and support mobile van sales, so that I can serve customers efficiently in the field.

#### Acceptance Criteria

1. WHEN stock is transferred between locations THEN the system SHALL update inventory at both source and destination warehouses
2. WHEN a van sales route is planned THEN the system SHALL create a route manifest with assigned stock
3. WHEN billing occurs on van THEN the system SHALL support offline mode with local queue
4. WHEN van returns to depot THEN the system SHALL sync transactions and reconcile cash and credit collections
5. WHEN conflicts occur during sync THEN the system SHALL apply deterministic merge rules using transaction GUIDs

### Requirement 6: Barcode and Hardware Integration

**User Story:** As a cashier, I want to scan barcodes and integrate with weighing scales, so that I can process transactions quickly and accurately.

#### Acceptance Criteria

1. WHEN a barcode is scanned THEN the system SHALL look up product and add to transaction within 200 milliseconds
2. WHEN a weighing scale is connected THEN the system SHALL read weight via Bluetooth or USB and calculate price for bulk items
3. WHEN multiple products are scanned rapidly THEN the system SHALL queue and process without lag or data loss
4. WHEN a product has variants THEN the system SHALL support variant-specific barcodes
5. WHEN barcode is not found THEN the system SHALL provide quick manual product search by name or code

### Requirement 7: Batch and Expiry Tracking

**User Story:** As an inventory manager, I want to track batch numbers and expiry dates, so that I can manage recalls and prevent selling expired products.

#### Acceptance Criteria

1. WHEN a batch-tracked product is received THEN the system SHALL require batch number and expiry date entry
2. WHEN a batch-tracked product is sold THEN the system SHALL apply FIFO or FEFO (First Expiry First Out) logic
3. WHEN products are nearing expiry THEN the system SHALL generate alerts 30, 15, and 7 days before expiry
4. WHEN a recall is initiated THEN the system SHALL identify all transactions involving the affected batch
5. WHEN batch costing is enabled THEN the system SHALL maintain separate cost for each batch

### Requirement 8: Rule-Driven Price Application

**User Story:** As a system administrator, I want pricing rules to be evaluated transparently at billing time, so that cashiers understand why a price was applied and can explain to customers.

#### Acceptance Criteria

1. WHEN a product is added to transaction THEN the system SHALL evaluate all applicable pricing rules in priority order
2. WHEN contract price exists THEN the system SHALL apply contract price with higher priority than schemes
3. WHEN scheme discount is applied THEN the system SHALL check stacking rules before combining with other discounts
4. WHEN final price results in negative margin THEN the system SHALL show alert and require manager approval
5. WHEN pricing decision is made THEN the system SHALL log the rule trace with rule name, priority, and applied value

### Requirement 9: GST Compliance and E-Invoice Integration

**User Story:** As an accountant, I want automated GST compliance features, so that I can file returns accurately and avoid penalties.

#### Acceptance Criteria

1. WHEN an invoice is finalized THEN the system SHALL automatically generate e-invoice via GST portal API if threshold is met
2. WHEN e-waybill is required THEN the system SHALL generate e-waybill with vehicle and transporter details
3. WHEN GST return period ends THEN the system SHALL generate GSTR-1 and GSTR-3B draft data
4. WHEN bank statement is uploaded THEN the system SHALL parse and match transactions for reconciliation
5. WHEN GST rate changes THEN the system SHALL support date-based rate application for products

### Requirement 10: Fast Onboarding and Data Migration

**User Story:** As an implementation consultant, I want quick data import tools, so that I can onboard new customers rapidly without manual data entry.

#### Acceptance Criteria

1. WHEN onboarding starts THEN the system SHALL provide CSV templates for SKU list, customers, and price lists
2. WHEN historical invoices are uploaded THEN the system SHALL use OCR to extract data from photos or PDFs
3. WHEN imported data has ambiguities THEN the system SHALL present suggested mappings for one-click confirmation
4. WHEN configuration wizard runs THEN the system SHALL auto-populate pricing rules based on business type selection
5. WHEN dry-run mode is enabled THEN the system SHALL simulate billing for a month to show margin impact before go-live

### Requirement 11: Audit Trail and Explainability

**User Story:** As a compliance officer, I want complete audit trails for all pricing decisions, so that I can investigate discrepancies and prove regulatory compliance.

#### Acceptance Criteria

1. WHEN a pricing rule is changed THEN the system SHALL log who made the change, timestamp, and rationale
2. WHEN a price override occurs THEN the system SHALL require reason and manager approval signature
3. WHEN a scheme budget is exhausted THEN the system SHALL log the event and notify stakeholders
4. WHEN an invoice is queried THEN the system SHALL display the complete rule evaluation trace
5. WHEN audit report is generated THEN the system SHALL show all pricing exceptions and overrides for the period

### Requirement 12: Scheme Template Library

**User Story:** As a sales manager, I want pre-built scheme templates for common Indian trade practices, so that I can quickly set up promotions without custom configuration.

#### Acceptance Criteria

1. WHEN scheme library is accessed THEN the system SHALL provide templates for case discount, volume slab, buy-X-get-Y, and dealer incentive schemes
2. WHEN a template is selected THEN the system SHALL pre-fill scheme parameters with typical values for that scheme type
3. WHEN MRP-based scheme is needed THEN the system SHALL provide template that calculates discount from MRP
4. WHEN festival scheme is created THEN the system SHALL provide seasonal templates with date ranges for major Indian festivals
5. WHEN scheme is activated from template THEN the system SHALL allow customization of all parameters before saving

### Requirement 13: Offline POS Capability

**User Story:** As a store owner, I want the POS to work even when internet is unavailable, so that I can continue serving customers during connectivity issues.

#### Acceptance Criteria

1. WHEN internet connection is lost THEN the system SHALL continue accepting transactions using cached data
2. WHEN transactions are queued offline THEN the system SHALL store them locally with transaction GUIDs
3. WHEN connection is restored THEN the system SHALL sync queued transactions to server automatically
4. WHEN sync conflicts occur THEN the system SHALL apply last-write-wins for inventory and sum for financial transactions
5. WHEN offline mode is active THEN the system SHALL display clear indicator to cashier

### Requirement 14: Multi-Unit of Measure Support

**User Story:** As a warehouse operator, I want to handle products in different units (case, pack, piece), so that I can manage inventory and billing flexibly.

#### Acceptance Criteria

1. WHEN a product is defined THEN the system SHALL support multiple UoM with conversion factors (e.g., 1 case = 12 packs = 144 pieces)
2. WHEN stock is received THEN the system SHALL allow entry in any defined UoM and convert to base UoM
3. WHEN billing occurs THEN the system SHALL allow selling in any UoM and apply correct pricing
4. WHEN scheme applies to UoM THEN the system SHALL evaluate scheme based on converted quantity in scheme UoM
5. WHEN inventory report is generated THEN the system SHALL display stock in all defined UoMs

### Requirement 15: Manager Override Workflow

**User Story:** As a store manager, I want to approve pricing exceptions in real-time, so that cashiers can complete transactions that require special authorization.

#### Acceptance Criteria

1. WHEN negative margin is detected THEN the system SHALL prompt cashier to request manager override
2. WHEN manager override is requested THEN the system SHALL send notification to manager's device
3. WHEN manager reviews override THEN the system SHALL display transaction details, margin impact, and reason
4. WHEN manager approves THEN the system SHALL allow transaction to proceed and log approval
5. WHEN manager rejects THEN the system SHALL return to cashier with rejection reason and suggested action

### Requirement 16: Customer-Specific Scheme Caps

**User Story:** As a scheme administrator, I want to set per-customer limits on scheme benefits, so that I can prevent abuse while rewarding loyal customers.

#### Acceptance Criteria

1. WHEN a scheme is created THEN the system SHALL allow setting per-customer maximum benefit amount or quantity
2. WHEN a customer avails scheme benefit THEN the system SHALL track cumulative benefit against their cap
3. WHEN customer cap is reached THEN the system SHALL stop applying scheme for that customer
4. WHEN scheme period resets THEN the system SHALL reset customer-wise utilization counters
5. WHEN cap is approached THEN the system SHALL notify customer of remaining benefit amount

### Requirement 17: Route Planning and Optimization

**User Story:** As a logistics coordinator, I want to plan optimal delivery routes, so that I can minimize fuel costs and maximize customer coverage.

#### Acceptance Criteria

1. WHEN route is planned THEN the system SHALL suggest optimal sequence based on customer locations
2. WHEN route is assigned THEN the system SHALL calculate estimated time and distance
3. WHEN route is modified THEN the system SHALL recalculate and show impact on time and distance
4. WHEN route is completed THEN the system SHALL track actual vs planned performance
5. WHEN route history is analyzed THEN the system SHALL identify patterns for future optimization

### Requirement 18: Payment Mode Reconciliation

**User Story:** As a cashier, I want to accept multiple payment modes and reconcile at day end, so that I can provide payment flexibility while maintaining accurate records.

#### Acceptance Criteria

1. WHEN payment is collected THEN the system SHALL support cash, cheque, DD, bank transfer, UPI, and card
2. WHEN cheque is received THEN the system SHALL record cheque number, bank, and date for tracking
3. WHEN day-end reconciliation occurs THEN the system SHALL match expected vs actual cash and identify variances
4. WHEN bank transfer is recorded THEN the system SHALL allow matching with bank statement entries
5. WHEN payment mode report is generated THEN the system SHALL show breakdown by mode with reconciliation status

### Requirement 19: Declarative Rule Configuration

**User Story:** As a business user, I want to configure pricing rules in plain language, so that I can manage rules without technical expertise.

#### Acceptance Criteria

1. WHEN creating a rule THEN the system SHALL provide form-based interface with dropdowns and date pickers
2. WHEN rule condition is specified THEN the system SHALL use business terms like "apply 10% off on SKU group X for dealers in city Y"
3. WHEN rule is saved THEN the system SHALL validate for conflicts and show warnings
4. WHEN rule is tested THEN the system SHALL provide test mode to simulate application on sample transactions
5. WHEN rule is activated THEN the system SHALL require confirmation and log activation event

### Requirement 20: Industry Pack Pre-Configuration

**User Story:** As an implementation consultant, I want industry-specific configuration packs, so that I can deploy faster with best practices built-in.

#### Acceptance Criteria

1. WHEN industry pack is selected THEN the system SHALL offer options for grocery, FMCG distributor, and small manufacturer
2. WHEN pack is applied THEN the system SHALL pre-configure pricing rules, scheme templates, and invoice formats
3. WHEN pack is applied THEN the system SHALL set up appropriate account groups and tax configurations
4. WHEN pack is applied THEN the system SHALL provide sample data for training and testing
5. WHEN pack is customized THEN the system SHALL allow modification of all pre-configured elements

### Requirement 21: State-Wise Tax Rules & Compliance

**User Story:** As a business operating across multiple Indian states, I want automatic tax calculation based on state-specific rules, so that I can ensure compliance without manual intervention.

#### Acceptance Criteria

1. THE system SHALL maintain a master table of all 36 Indian states/UTs with their state codes, GST rates, and special cess rules
2. WHEN creating an invoice THEN the system SHALL automatically determine if transaction is intrastate (CGST+SGST) or interstate (IGST) based on seller and buyer locations
3. THE system SHALL apply correct GST rates based on HSN code and destination state, including special rates for specific states
4. WHERE state-specific cess applies THEN the system SHALL automatically calculate and add it to the invoice
5. THE system SHALL handle reverse charge mechanism for specific categories with automatic tax liability calculation
6. WHEN goods are sold to SEZ THEN the system SHALL apply zero-rated supply rules and generate required documentation
7. THE system SHALL track Place of Supply rules for services and apply tax accordingly
8. IF tax rates change THEN the system SHALL allow bulk update with effective date and maintain rate history
9. THE system SHALL generate state-wise tax liability reports showing CGST, SGST, IGST, and cess payable to each state
10. THE system SHALL validate PIN codes against state boundaries and alert if mismatch detected

### Requirement 22: Indian Payment Gateway Integration

**User Story:** As a business accepting digital payments, I want integration with popular Indian payment gateways, so that I can offer customers convenient payment options and automatically reconcile payments.

#### Acceptance Criteria

1. THE system SHALL integrate with Razorpay, Paytm, PhonePe, and UPI payment gateways with API-based payment collection
2. WHEN generating an invoice THEN the system SHALL create a payment link that customers can use to pay via UPI, cards, net banking, or wallets
3. THE system SHALL automatically update invoice status to "Paid" when payment is received via gateway with payment reference number
4. THE system SHALL support QR code generation for UPI payments with dynamic amount and customer reference
5. WHERE payment fails THEN the system SHALL retry automatically up to 3 times and send payment reminder to customer
6. THE system SHALL reconcile gateway settlements with bank deposits showing gateway fees, GST on fees, and net amount received
7. WHEN refunds are processed THEN the system SHALL initiate refund via gateway API and track refund status until completion
8. THE system SHALL generate payment gateway reconciliation reports
9. IF gateway is down THEN the system SHALL fall back to manual payment recording with offline payment options
10. THE system SHALL support split payments where customer pays partially via gateway and partially via cash/cheque

### Requirement 23: WhatsApp Business Integration

**User Story:** As a business owner, I want WhatsApp integration for customer communication, so that I can engage customers on their preferred platform.

#### Acceptance Criteria

1. THE system SHALL integrate with WhatsApp Business API for automated messaging
2. WHEN invoice is created THEN the system SHALL send invoice PDF to customer's WhatsApp number with payment link
3. THE system SHALL send automated payment reminders via WhatsApp 3 days, 1 day, and on due date
4. THE system SHALL allow customers to place orders via WhatsApp by sending product codes or photos
5. WHERE customer inquires about order status THEN the system SHALL respond automatically with current status and expected delivery
6. THE system SHALL send daily business summary to owner's WhatsApp showing sales, collections, pending orders, and low stock alerts
7. WHEN payment is received THEN the system SHALL send thank you message with payment confirmation via WhatsApp
8. THE system SHALL support WhatsApp catalog sharing with product images, prices, and stock availability
9. THE system SHALL track WhatsApp message delivery, read receipts, and customer responses for follow-up
10. THE system SHALL provide WhatsApp chatbot for common queries

### Requirement 24: Mobile App for Field Sales & Delivery

**User Story:** As a field sales representative or delivery person, I want a mobile app, so that I can work efficiently while visiting customers.

#### Acceptance Criteria

1. THE system SHALL provide native mobile app for Android with offline-first architecture
2. WHEN visiting customer THEN the sales rep SHALL be able to take orders on mobile app with product catalog, pricing, and stock visibility
3. THE system SHALL support GPS-based check-in/check-out for customer visits with automatic visit logging
4. THE system SHALL allow capturing customer photos, shop photos, and order photos for verification
5. WHERE internet is unavailable THEN the app SHALL store orders locally and sync when connection is restored
6. THE system SHALL provide delivery app for delivery personnel with route optimization and delivery tracking
7. WHEN delivering goods THEN the delivery person SHALL capture customer signature, delivery photo, and GPS location
8. THE system SHALL send real-time delivery updates to customers via SMS/WhatsApp with estimated delivery time
9. THE system SHALL track sales representative performance
10. THE system SHALL provide mobile dashboard for sales managers

### Requirement 25: Performance Optimization for Scale

**User Story:** As a growing business, I want the system to perform well even with large data volumes, so that my operations are not slowed down.

#### Acceptance Criteria

1. THE system SHALL load dashboard within 2 seconds even with 1 million+ transactions
2. THE system SHALL use database indexing on frequently queried fields
3. THE system SHALL implement pagination for all list views showing 50 records per page with infinite scroll
4. THE system SHALL use caching for frequently accessed data
5. WHERE reports take more than 10 seconds THEN the system SHALL generate them asynchronously with progress indicator
6. THE system SHALL archive old transactions to separate tables while maintaining query access
7. WHEN searching products or customers THEN the system SHALL use full-text search with results appearing within 1 second
8. THE system SHALL optimize images for web delivery with automatic compression and lazy loading
9. THE system SHALL use CDN for static assets for faster page loads
10. THE system SHALL monitor performance metrics and alert on degradation


---

## Feature Prioritization & Implementation Strategy

### MUST-HAVE (MVP) — Build These First

These solve the core pain points that stop adoption and are critical for initial launch.

#### 1. Fast POS with Barcode & Scanner Support (Offline-First)

**User Story:** As a retailer, I want a fast offline-first POS system with barcode scanning, so that checkout is reliable even without internet connectivity.

**Acceptance Criteria:**

1. WHEN the POS system operates offline THEN the system SHALL queue all transactions locally and sync when connectivity is restored
2. WHEN a barcode is scanned via Bluetooth or USB scanner THEN the system SHALL instantly retrieve product details and add to cart
3. WHEN thermal printer is connected THEN the system SHALL print receipts immediately after transaction completion
4. WHEN transactions are synced THEN the system SHALL use deterministic idempotent sync with local invoice GUIDs to prevent duplicates
5. WHEN the POS processes a transaction THEN the system SHALL complete checkout in under 3 seconds

**Implementation Notes:**
- PWA + Android wrapper supporting Bluetooth/USB scanners & thermal printers
- Local queue + sync with deterministic idempotent sync
- Local invoice GUIDs to prevent duplicate syncing
- Speed and reliability at checkout wins customer adoption

#### 2. Flexible SKU & UoM Support (Multi-UoM & Packs)

**User Story:** As a distributor, I want to manage products in multiple units of measure with automatic conversions, so that I can sell in cases, pieces, or loose quantities.

**Acceptance Criteria:**

1. WHEN a product is defined THEN the system SHALL support multiple UoMs (case, piece, loose, kg, liter)
2. WHEN conversion factors are set THEN the system SHALL automatically convert between UoMs (e.g., 1 case = 24 pieces)
3. WHEN pricing is applied THEN the system SHALL calculate correct prices based on the selected UoM
4. WHEN inventory is updated THEN the system SHALL maintain accurate stock across all UoM levels
5. WHEN invoicing THEN the system SHALL display quantities in the customer's preferred UoM

**Target Industries:** FMCG, grocery, wholesale distribution

#### 3. Customer/Dealer Pricing & Rule Engine

**User Story:** As a sales manager, I want customer-specific pricing rules with precedence, so that different customers get their contracted prices automatically.

**Acceptance Criteria:**

1. WHEN evaluating price THEN the system SHALL apply rules in order: Customer-specific > Customer-group > Region > Global
2. WHEN multiple rules match THEN the system SHALL apply the highest priority rule based on effective dates
3. WHEN contract pricing exists THEN the system SHALL enforce contract prices within validity periods
4. WHEN prices change THEN the system SHALL maintain audit trail of all pricing decisions
5. WHEN negative margin is detected THEN the system SHALL flag for manager approval

**Business Justification:** Dealers demand this feature - it's non-negotiable for B2B adoption

#### 4. Scheme & Promotion Engine (Declarative)

**User Story:** As a marketing manager, I want to create promotional schemes with stacking rules and budget caps, so that I can run complex promotions without manual calculations.

**Acceptance Criteria:**

1. WHEN creating a scheme THEN the system SHALL support types: BXGY, volume slabs, freebies, bill value discounts
2. WHEN schemes overlap THEN the system SHALL apply stacking rules (exclusive, combinable, priority-based)
3. WHEN budget is set THEN the system SHALL track utilization and alert at 80%, 90%, 100% thresholds
4. WHEN invoice is created THEN the system SHALL evaluate and apply all applicable schemes automatically
5. WHEN scheme is tested THEN the system SHALL provide dry-run preview before activation

**Reference:** See SCHEME_TEMPLATES_CATALOG.csv for 20 pre-built templates

#### 5. GST / E-Invoice / E-Waybill Integration + GSP Connectivity

**User Story:** As a business owner, I want automatic GST compliance with e-invoice and e-waybill generation, so that I meet all regulatory requirements without manual work.

**Acceptance Criteria:**

1. WHEN invoice is generated THEN the system SHALL auto-generate e-invoice via GSP API with IRN
2. WHEN goods are transported THEN the system SHALL generate e-waybill with Part-A and Part-B workflows
3. WHEN GSTIN is entered THEN the system SHALL validate in real-time via GST portal API
4. WHEN HSN code is used THEN the system SHALL pre-validate and suggest corrections
5. WHEN filing period ends THEN the system SHALL maintain GSTR-1 filing drafts ready for submission

**Compliance Note:** Non-negotiable for Indian market - regulatory requirement

#### 6. Inventory (Batch/Lot & FIFO Costing)

**User Story:** As a pharmacy/FMCG manager, I want batch tracking with expiry dates and FIFO costing, so that I can manage product recalls and prevent expired stock sales.

**Acceptance Criteria:**

1. WHEN receiving stock THEN the system SHALL capture batch number, manufacturing date, and expiry date
2. WHEN selling products THEN the system SHALL automatically select batches using FIFO method
3. WHEN batch recall occurs THEN the system SHALL identify all affected transactions and current locations
4. WHEN expiry approaches THEN the system SHALL alert 30, 15, and 7 days before expiration
5. WHEN costing inventory THEN the system SHALL calculate COGS using FIFO batch costing

**Target Industries:** Pharma, FMCG, food & beverage

#### 7. Customer Ledger & Credit Management

**User Story:** As an accounts manager, I want automated credit limit enforcement with aging analysis, so that I can control credit risk and improve collections.

**Acceptance Criteria:**

1. WHEN order is placed THEN the system SHALL check credit limit in real-time and block if exceeded
2. WHEN invoices age THEN the system SHALL calculate aging buckets (0-30, 31-60, 61-90, 90+ days)
3. WHEN payment is overdue THEN the system SHALL send automated reminders via WhatsApp/SMS
4. WHEN partial payment is received THEN the system SHALL allocate against oldest invoices first
5. WHEN credit limit is breached THEN the system SHALL require manager override with approval tracking

**Business Impact:** Critical for cash flow management and reducing bad debts

#### 8. Simple Import & Onboarding Tools

**User Story:** As a new user, I want to import my existing data quickly using CSV or OCR, so that I can go live in one day.

**Acceptance Criteria:**

1. WHEN importing data THEN the system SHALL provide CSV templates for products, customers, and opening balances
2. WHEN uploading invoices THEN the system SHALL use OCR to extract data and suggest field mappings
3. WHEN mapping fields THEN the system SHALL remember mappings for future imports
4. WHEN onboarding THEN the system SHALL provide guided wizard to complete setup in under 2 hours
5. WHEN errors occur THEN the system SHALL highlight issues with suggested corrections

**Onboarding Goal:** Go live in one day with minimal technical expertise

#### 9. Audit Trail & Explainable Pricing Decisions

**User Story:** As a cashier/manager, I want to see why a specific price or scheme was applied, so that I can explain to customers and resolve disputes.

**Acceptance Criteria:**

1. WHEN price is displayed THEN the system SHALL show complete trace of applied rules
2. WHEN scheme is applied THEN the system SHALL display which conditions were met
3. WHEN manager reviews THEN the system SHALL provide audit trail for CA reviews
4. WHEN dispute occurs THEN the system SHALL retrieve historical pricing decisions with timestamps
5. WHEN override happens THEN the system SHALL log user, reason, and approval chain

**Compliance:** Essential for audit compliance and dispute resolution

#### 10. Essential Reports & Dashboards

**User Story:** As a business owner, I want key reports and dashboards, so that I can monitor business performance daily.

**Acceptance Criteria:**

1. WHEN viewing dashboard THEN the system SHALL display daily sales, stock on hand, and top movers
2. WHEN checking receivables THEN the system SHALL show aging analysis with drill-down capability
3. WHEN analyzing margins THEN the system SHALL display margin by SKU, customer, and category
4. WHEN reviewing inventory THEN the system SHALL show stock levels, reorder alerts, and slow-moving items
5. WHEN exporting data THEN the system SHALL support PDF, Excel, and CSV formats

**Key Reports:** Daily sales, stock on hand, top movers, receivables aging, margin by SKU

---

### HIGH-VALUE (6-12 Months) — Differentiators for Retention

Build these after MVP to move customers from free/cheap alternatives and drive retention.

#### 11. Route/Van Sales and Field App

**User Story:** As a distributor, I want offline route manifests with GPS tracking and on-van invoicing, so that field sales teams can work independently.

**Acceptance Criteria:**

1. WHEN route is planned THEN the system SHALL generate offline manifest with customer list and inventory
2. WHEN salesperson visits customer THEN the system SHALL capture GPS location and timestamp
3. WHEN invoice is created on-van THEN the system SHALL work fully offline with local storage
4. WHEN day ends THEN the system SHALL reconcile cash, inventory, and invoices automatically
5. WHEN syncing THEN the system SHALL resolve conflicts using deterministic rules

**Critical For:** Distributors with field sales teams

#### 12. Advanced Warehouse Features

**User Story:** As a warehouse manager, I want multi-warehouse transfers with batch picking and replenishment suggestions, so that I can optimize inventory placement.

**Acceptance Criteria:**

1. WHEN transferring stock THEN the system SHALL support inter-warehouse transfers with in-transit tracking
2. WHEN picking orders THEN the system SHALL generate batch picking lists optimized by location
3. WHEN costing THEN the system SHALL support FIFO/LIFO/weighted average methods
4. WHEN stock is low THEN the system SHALL suggest replenishment quantities based on demand patterns
5. WHEN receiving THEN the system SHALL support barcode-based putaway with location tracking

#### 13. Order Management / B2B Procurement Portal

**User Story:** As a retailer, I want to reorder from my distributor via web or WhatsApp, so that ordering is convenient and automated.

**Acceptance Criteria:**

1. WHEN retailer logs in THEN the system SHALL display supplier catalogs with current prices
2. WHEN ordering via WhatsApp THEN the system SHALL accept orders via chatbot with confirmation
3. WHEN PO is created THEN the system SHALL route to supplier for approval and fulfillment
4. WHEN order status changes THEN the system SHALL notify retailer automatically
5. WHEN receiving goods THEN the system SHALL match PO with invoice for 3-way matching

#### 14. AI-Assisted OCR + Auto-Bookkeeping

**User Story:** As an accountant, I want OCR to extract invoice data and suggest ledger entries, so that bookkeeping is faster and more accurate.

**Acceptance Criteria:**

1. WHEN invoice image is uploaded THEN the system SHALL extract vendor, date, amount, and line items
2. WHEN data is extracted THEN the system SHALL suggest SKU mappings based on description
3. WHEN bank statement is uploaded THEN the system SHALL parse transactions and auto-match with invoices
4. WHEN matching THEN the system SHALL learn from corrections to improve accuracy
5. WHEN posting THEN the system SHALL suggest GL accounts based on historical patterns

#### 15. Demand Forecasting & Suggested Reorder

**User Story:** As a procurement manager, I want SKU-level demand forecasts with seasonality, so that I can reduce stockouts and overstock.

**Acceptance Criteria:**

1. WHEN forecasting THEN the system SHALL analyze historical sales with seasonality adjustments
2. WHEN festivals approach THEN the system SHALL boost forecasts based on historical festival patterns
3. WHEN suggesting reorder THEN the system SHALL consider lead time, safety stock, and current inventory
4. WHEN reviewing suggestions THEN the system SHALL show confidence levels and historical accuracy
5. WHEN ordering THEN the system SHALL generate POs automatically for approved suggestions

**Business Value:** Reduce stockouts by 30% and overstock by 25%

#### 16. Batch Manufacturing / Simple MRP for Small Manufacturers

**User Story:** As a small manufacturer, I want BOMs with batch recipes and yield tracking, so that I can manage production costs accurately.

**Acceptance Criteria:**

1. WHEN creating BOM THEN the system SHALL support multi-level BOMs with co-products and by-products
2. WHEN producing batch THEN the system SHALL track actual vs planned quantities and calculate yield
3. WHEN costing THEN the system SHALL roll up material, labor, and overhead costs to finished goods
4. WHEN formula changes THEN the system SHALL version BOMs with effective dates
5. WHEN batch completes THEN the system SHALL update inventory and calculate batch cost

**Target:** Process manufacturers needing formula & batch control

#### 17. Pricing Analytics & Margin Guardrails

**User Story:** As a pricing manager, I want alerts when schemes push margins negative, so that I can prevent unprofitable sales.

**Acceptance Criteria:**

1. WHEN scheme is created THEN the system SHALL simulate impact on margins across product mix
2. WHEN margin goes negative THEN the system SHALL alert immediately with affected SKUs
3. WHEN planning schemes THEN the system SHALL provide scenario analysis with projected P&L impact
4. WHEN reviewing THEN the system SHALL show margin trends by product, customer, and channel
5. WHEN approving THEN the system SHALL require justification for negative margin exceptions

#### 18. Integration Hub (Payments, Courier, GSPs, GST Filing Partners)

**User Story:** As a system administrator, I want pre-built connectors for common services, so that I don't need to stitch multiple systems together.

**Acceptance Criteria:**

1. WHEN integrating payment gateway THEN the system SHALL support Razorpay, Paytm, PhonePe, UPI
2. WHEN shipping THEN the system SHALL integrate with Delhivery, Blue Dart, DTDC for tracking
3. WHEN filing GST THEN the system SHALL connect with GSP partners for e-invoice and e-waybill
4. WHEN reconciling THEN the system SHALL auto-match payments with invoices
5. WHEN configuring THEN the system SHALL provide no-code integration setup

#### 19. Local Language Support + WhatsApp First UX

**User Story:** As a regional business owner, I want the system in my local language with WhatsApp notifications, so that my team can use it comfortably.

**Acceptance Criteria:**

1. WHEN selecting language THEN the system SHALL support Hindi, Tamil, Telugu, Bengali, Marathi, Gujarati
2. WHEN sending receipts THEN the system SHALL format in customer's preferred language
3. WHEN sending reminders THEN the system SHALL use WhatsApp as primary channel
4. WHEN onboarding THEN the system SHALL provide guided setup in local language
5. WHEN displaying numbers THEN the system SHALL use Indian locale formatting (lakhs, crores)

#### 20. CA / Filing Marketplace

**User Story:** As a business owner, I want one-click filing service via trusted CA partners, so that compliance is handled professionally.

**Acceptance Criteria:**

1. WHEN filing is due THEN the system SHALL offer "file for me" option with CA partner referral
2. WHEN CA is engaged THEN the system SHALL share required data securely with CA
3. WHEN filing is complete THEN the system SHALL receive confirmation and store filed returns
4. WHEN referring THEN the system SHALL earn referral commission from CA partners
5. WHEN reviewing THEN the system SHALL show filing status and upcoming deadlines

**Monetization:** Revenue via CA referral commissions

---

### DIFFERENTIATORS / LONG-TERM (12+ Months)

These make the system unique and defensible vs commodity ERPs.

#### 21. On-Device Inference & Offline AI Helpers

Small models on device to suggest SKUs, auto-complete, voice entry in local languages.

#### 22. Computer Vision Shelf / Low-Stock Detection

Photo of shelf identifies low stock SKUs for reorder suggestions.

#### 23. Embedded Financing & Trade Credit

Integrate with NBFCs to give short-term credit against invoices; automate underwriting using ledger/repayment history.

#### 24. Supplier-Led Micro-Marketplace

Allow distributors to push offers to retailers inside the app, capture orders (commissions revenue).

#### 25. Dynamic Pricing Rules for Channel Conflict Management

Territory enforcement, price ceilings by channel, controlled promotions.

#### 26. Pluggable CA Sandbox & E-Audit Tools

Tools for CAs to batch-review drafts and file returns with audit trails.

---

## Known Pain Points from User Research

Based on community feedback and reviews:

1. **Poor offline handling leading to duplicate invoices** - Need deterministic sync with idempotent operations
2. **Difficulty mapping historical invoices & prices** - Merchants want quick import/OCR capabilities
3. **Price override and manager approval flows required** - Staff turnover means easier UIs are essential
4. **Hardware interoperability issues** - Cheap Android devices, Bluetooth scanners, thermal printers must work reliably
5. **Duplicate invoice prevention** - Critical issue in offline scenarios requiring client-side GUIDs

---

## Implementation Guidance (Practical)

### Rule Engine First (Highest Leverage)

Implement a declarative rule schema (conditions + actions + precedence + stacking). Make it editable by business users. This is the single highest leverage component.

### Offline Sync Design

- Idempotent invoices with client-GUID
- Sync queue with conflict resolution policies
- Last-write rules for deterministic conflict resolution
- Atomic budget updates to avoid over-redemption

### Modular Compliance

Keep GST/e-invoice integration as a pluggable module. Partner with a GSP first to shorten time-to-market.

### Prebuilt Templates

Ship industry packs (Kirana, Distributor, Small Manufacturer) with prepopulated:
- Price lists
- Scheme templates
- Chart of accounts
- Sample workflows

This cuts onboarding time from days to hours.

### Preview/Dry-Run

Let managers simulate a month of billing under a new scheme before it goes live. This builds confidence and prevents costly mistakes.

---

## Prioritization Recommendation

Based on demand + implementation effort:

**Phase 1 (MVP - Months 1-4):**
1. POS + barcode + offline (MUST)
2. Pricing & scheme engine (MUST)
3. GST/e-invoice & basic reconciliation (MUST)
4. Customer ledger & credit + reminders (MUST)
5. Multi-UoM & pack support (MUST)
6. Batch/lot tracking (MUST)
7. Import tools (CSV + basic OCR) (MUST)
8. Audit trail & explainable pricing (MUST)
9. Essential reports & dashboards (MUST)

**Phase 2 (High-Value - Months 5-8):**
1. Route/van sales & field app (High impact)
2. Multi-warehouse & advanced inventory (High impact)
3. B2B procurement portal (High value)
4. Advanced OCR + auto-bookkeeping (Medium effort, high value)

**Phase 3 (Retention - Months 9-12):**
1. Demand forecasting & reorder AI (High value)
2. Batch manufacturing / simple MRP (Niche but valuable)
3. Pricing analytics & margin guardrails (High value)
4. Integration hub (payments, courier, GSPs) (High value)
5. Local language + WhatsApp UX (Market expansion)

**Phase 4 (Long-term - 12+ Months):**
1. On-device AI & offline helpers
2. Computer vision for inventory
3. Embedded financing
4. Marketplace features
5. CA sandbox & e-audit tools

---

## Evidence & Sources

- **Frappe Forum:** Practical device & POS notes from ERPNext community reporting barcode & offline requirements
- **Frappe Docs:** ERPNext e-invoicing / GST integration docs demonstrating compliance automation demand
- **Top 10 ERP:** Warehouse & distributor ERP feature lists (inventory, forecasting, EDI, routing)
- **Cybernews:** Process & batch manufacturing feature needs (BOM, batch tracking, formulas)
- **Retail ERP Reviews:** Demand for demand-planning, BI and POS features

---

**Document Version:** 1.1  
**Last Updated:** November 2024  
**Status:** Ready for Design Phase
