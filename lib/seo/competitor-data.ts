/**
 * Competitor Comparison Dataset & Analysis
 *
 * Provides honest, structured, easy-to-understand comparisons between DukaaOn
 * and major industry alternatives across India:
 * - Aggregators: Udaan, Jumbotail
 * - Lead Directories: IndiaMART, TradeIndia
 * - Accounting / ERP Tools: Marg ERP, Tally Prime, Vyapar, myBillBook
 */

export interface ComparisonCriterion {
  name: string;
  category: 'Platform & Economics' | 'Ordering & Demand' | 'Logistics & Delivery' | 'ERP & Technology' | 'Control & Relations';
  dukaaon: string;
  dukaaonAdvantage: boolean;
  udaan: string;
  indiamart: string;
  margErp: string;
  tallyPrime: string;
  vyapar: string;
  explanation: string;
}

export interface CompetitorDetail {
  slug: string;
  name: string;
  category: 'B2B Marketplace' | 'B2B Directory' | 'Desktop Accounting / ERP';
  tagline: string;
  whatTheyDo: string;
  theWholesalerPainPoint: string;
  howDukaaOnIsDifferent: string;
  keyShortcomings: string[];
  dukaaonCounterparts: string[];
}

export const COMPARISON_CRITERIA: ComparisonCriterion[] = [
  {
    name: 'Direct Retailer Demand Channel (www.dukaaon.in)',
    category: 'Ordering & Demand',
    dukaaon: 'Built-in dedicated Retailer App (www.dukaaon.in) where 100+ active shops browse live stock & order 24/7',
    dukaaonAdvantage: true,
    udaan: 'Marketplace app, but retailer belongs to Udaan (private labels replace your products)',
    indiamart: 'No ordering app. Broadcasts raw inquiries to multiple competitors',
    margErp: 'None. You still take orders by phone calls, paper slips, or WhatsApp messages',
    tallyPrime: 'None. Purely internal accounting software with zero retailer connection',
    vyapar: 'Basic online store link, no active marketplace retailer discovery network',
    explanation: 'DukaaOn directly connects the retailer app with your seller console. Retailers order anytime—even late at night after closing—increasing your monthly order frequency.',
  },
  {
    name: 'Working Capital & Ecosystem Credit Infusion',
    category: 'Platform & Economics',
    dukaaon: 'Ecosystem Credit Infusion: Wholesalers get paid upfront on behalf of the customer. Retailers get flexible credit terms. Zero working capital locked & 0% risk for the seller',
    dukaaonAdvantage: true,
    udaan: 'Finances only goods sold through Udaan’s private catalog; delays merchant payouts',
    indiamart: 'Zero financing. Wholesalers risk 100% of their working capital on unknown leads',
    margErp: 'No financing. 30%–50% of wholesaler capital stays trapped in market udhar with high default risk',
    tallyPrime: 'No financing. Passive ledger with zero cash infusion',
    vyapar: 'No financing. Basic ledger recording only',
    explanation: 'DukaaOn infuses credit directly into the existing wholesale-retail relationship. DukaaOn provides upfront settlement to the wholesaler on behalf of the customer, while the retailer gets an extended credit period to sell goods before paying. Wholesalers preserve 100% of their working capital with zero credit risk.',
  },
  {
    name: 'Doorstep Retailer Delivery Support',
    category: 'Logistics & Delivery',
    dukaaon: 'Yes. DukaaOn helps deliver your products directly to the retailer’s shop',
    dukaaonAdvantage: true,
    udaan: 'Yes, but forces your goods into their central warehouse with delayed payouts',
    indiamart: 'No logistics support whatsoever. Wholesaler manages 100% of transport alone',
    margErp: 'No delivery assistance. Manual driver and trip coordination',
    tallyPrime: 'No delivery assistance. Isolated desktop software',
    vyapar: 'No delivery support. Basic manual delivery challans only',
    explanation: 'Partnering with DukaaOn takes delivery headaches off your plate. We assist in delivering orders from your warehouse to retail shops across the district.',
  },
  {
    name: 'Transaction Commission & Order Fees',
    category: 'Platform & Economics',
    dukaaon: '0% Commission. You keep 100% of your wholesale margins',
    dukaaonAdvantage: true,
    udaan: '8% to 18%+ commission margin per order, cutting deeply into thin wholesale profits',
    indiamart: 'Expensive annual subscription fee (₹30,000 – ₹1,00,000+) regardless of results',
    margErp: 'No order commission, but recurring annual maintenance contract (AMC) fees',
    tallyPrime: 'No commission, but high upfront license + per-user renewal costs',
    vyapar: 'Annual software subscription only',
    explanation: 'Traditional wholesale operates on 3% to 8% gross margins. Giving up 10%+ to aggregators is unsustainable. DukaaOn charges zero commission on your orders.',
  },
  {
    name: 'Customer & Relationship Ownership',
    category: 'Control & Relations',
    dukaaon: '100% Wholesaler Owned. Direct retailer relationship, private pricing, and custom credit terms',
    dukaaonAdvantage: true,
    udaan: 'Marketplace owns the customer. You are an anonymous supplier and easily replaced',
    indiamart: 'Leads are shared simultaneously with 5–10 competitors, sparking price undercutting wars',
    margErp: 'You own customer records, but have no digital ordering channel to engage them',
    tallyPrime: 'You own ledger data, but have no live connection with the retail buyer',
    vyapar: 'You own contacts stored in the app',
    explanation: 'On DukaaOn, you remain the merchant of record. Your buyers know your business, and you control your pricing, minimum order quantities (MOQ), and payment terms.',
  },
  {
    name: 'Integrated Cloud ERP & GST Billing',
    category: 'ERP & Technology',
    dukaaon: 'Complete Cloud ERP: GST e-Invoicing, e-Way bills, multi-warehouse, batch/expiry tracking & PWA offline sync',
    dukaaonAdvantage: true,
    udaan: 'Marketplace order portal only; no internal ERP, manufacturing, or multi-warehouse management',
    indiamart: 'No billing, no inventory management, no GST filing tools',
    margErp: 'Desktop ERP with strong pharma/FMCG features, but trapped on a single offline PC',
    tallyPrime: 'Robust desktop accounting, but requires local servers, manual backups, and complex setups',
    vyapar: 'Simplified billing suitable for small retailers, but lacks wholesale depth and batch routing',
    explanation: 'DukaaOn combines an enterprise-grade cloud ERP with live retailer ordering. No double data entry between your sales channel and your accounting books.',
  },
  {
    name: 'WhatsApp Automation & Payment Reminders',
    category: 'ERP & Technology',
    dukaaon: 'Native WhatsApp catalogues, order confirmations, dispatch tracking, and automated payment links',
    dukaaonAdvantage: true,
    udaan: 'Closed app notifications only',
    indiamart: 'Email/SMS lead alerts only',
    margErp: 'Requires expensive third-party SMS/WhatsApp gateway add-ons',
    tallyPrime: 'Requires costly third-party Tally WhatsApp plugins (TDL / extensions)',
    vyapar: 'Manual WhatsApp sharing from the mobile app',
    explanation: 'Indian retailers run their daily communication on WhatsApp. DukaaOn automatically sends invoice copies, delivery updates, and polite payment reminders on WhatsApp without extra plugins.',
  },
  {
    name: 'Credit Risk (Udhar) & Ledger Management',
    category: 'Control & Relations',
    dukaaon: 'Automated retailer credit limits, outstanding aging alerts, and live two-way ledger reconciliation',
    dukaaonAdvantage: true,
    udaan: 'Credit controlled by marketplace NBFC partners on their terms',
    indiamart: 'Zero payment or credit tracking features',
    margErp: 'Good desktop outstanding reports, but retailers cannot view their live balance online',
    tallyPrime: 'Comprehensive ledger, but completely invisible to the retail customer',
    vyapar: 'Basic payment due reminders with manual reconciliation',
    explanation: 'Retailers can see their exact outstanding balance and bill copies right inside their DukaaOn app, preventing ledger disputes and accelerating cash collection.',
  },
];

export const COMPETITOR_PROFILES: CompetitorDetail[] = [
  {
    slug: 'udaan',
    name: 'Udaan',
    category: 'B2B Marketplace',
    tagline: 'Venture-backed B2B marketplace aggregator',
    whatTheyDo: 'Udaan operates as an e-commerce intermediary that sells directly to retailers while sourcing goods from manufacturers and large distributors.',
    theWholesalerPainPoint: 'Udaan bypasses traditional local distributors. When you sell through them, they control customer data, take 8%–18% commissions, and often introduce their own private-label products to replace you once they know what sells best.',
    howDukaaOnIsDifferent: 'DukaaOn does NOT replace wholesalers; it empowers them. We provide you with the technology and delivery support to sell directly to local retailers on www.dukaaon.in with 0% commission, letting you keep your full profit margins and customer loyalty.',
    keyShortcomings: [
      'Disintermediates local distributors and wholesalers',
      'High commission take-rates (8% to 18%+)',
      'Delays seller payment settlements',
      'Replaces best-selling distributor brands with private labels',
    ],
    dukaaonCounterparts: [
      'Wholesaler remains the merchant of record',
      '0% commission on all retail sales',
      'Doorstep retailer delivery support provided by DukaaOn',
      'Full ownership of retailer pricing, customer data, and credit terms',
    ],
  },
  {
    slug: 'indiamart',
    name: 'IndiaMART',
    category: 'B2B Directory',
    tagline: 'Listing and lead generation portal for Indian businesses',
    whatTheyDo: 'IndiaMART operates a vast search directory connecting buyers and suppliers across thousands of industrial and commercial categories.',
    theWholesalerPainPoint: 'IndiaMART does not process orders or manage inventory. It charges heavy annual subscription packages (₹30,000 to ₹1,00,000+) to sell inquiry leads. The same lead is sent to multiple suppliers at once, creating aggressive price-slashing wars, and over 60% of leads turn out to be casual retail inquiries or spam.',
    howDukaaOnIsDifferent: 'DukaaOn is not a lead-selling directory. It is a live connected commerce platform. When a verified retail store orders on www.dukaaon.in, it is a real, confirmed order that instantly reserves stock in your DukaaOn ERP and queues for dispatch.',
    keyShortcomings: [
      'No live ordering or inventory synchronization',
      'High non-refundable annual subscription fees',
      'Inquiries broadcast to multiple competitors simultaneously',
      'No invoicing, delivery support, or payment collection tools',
    ],
    dukaaonCounterparts: [
      'Real confirmed orders directly from verified retailers',
      'Zero lead-auctioning or race-to-the-bottom bidding',
      'Live two-sided stock reservation and ERP synchronization',
      'Integrated delivery assistance to retailer premises',
    ],
  },
  {
    slug: 'marg-erp',
    name: 'Marg ERP',
    category: 'Desktop Accounting / ERP',
    tagline: 'Legacy desktop inventory and accounting software for pharma and FMCG',
    whatTheyDo: 'Marg ERP is a widely used desktop software in India for managing inventory, batch numbers, GST billing, and accounting.',
    theWholesalerPainPoint: 'Marg ERP is an offline, single-computer desktop system. It has no connection to your retail customers. Your salesmen still have to travel shop-to-shop with paper notepads or type out messy WhatsApp text orders at night, causing billing errors, overselling, and delayed shipments.',
    howDukaaOnIsDifferent: 'DukaaOn replaces disconnected desktop software with a modern Cloud ERP directly linked to our retailer app (www.dukaaon.in). Retailers order directly from their phone, orders flow into your system automatically, and DukaaOn even helps deliver the goods.',
    keyShortcomings: [
      'Trapped on a single local PC; vulnerable to hard drive crashes',
      'No live retailer ordering channel (orders still booked manually)',
      'No built-in delivery logistics or fulfillment assistance',
      'Clunky legacy user interface requiring extensive staff training',
    ],
    dukaaonCounterparts: [
      'Cloud + Mobile + Offline PWA (accessible anywhere securely)',
      'Live order sync from the DukaaOn retailer app (www.dukaaon.in)',
      'Integrated delivery fulfillment support to retailers',
      'Modern, intuitive interface with automated GST e-Invoicing and e-Way bills',
    ],
  },
  {
    slug: 'tally-prime',
    name: 'Tally Prime',
    category: 'Desktop Accounting / ERP',
    tagline: 'Standard desktop accounting software in India',
    whatTheyDo: 'Tally Prime is the gold standard for traditional accounting, ledger management, and compliance across Indian trade.',
    theWholesalerPainPoint: 'Tally is purely an accounting tool. It does not generate a single rupee of new sales, does not connect you to new retailers, cannot accept orders online, and requires expensive per-seat licenses, dedicated servers, and complex third-party plugins for basic features like WhatsApp or barcode scanning.',
    howDukaaOnIsDifferent: 'DukaaOn delivers complete GST accounting and financial ledgers while simultaneously acting as your growth engine. Through www.dukaaon.in, new retailers discover your business, place orders 24/7, and DukaaOn helps deliver those products to their doorstep.',
    keyShortcomings: [
      'Zero demand generation (brings 0 new retailers to your business)',
      'No retailer ordering app or mobile customer portal',
      'High per-user licensing and annual Tally.NET renewal fees',
      'No delivery assistance or route optimization',
    ],
    dukaaonCounterparts: [
      'Brings you new retailers and increases sales volume',
      'Retailer app (www.dukaaon.in) allows 24/7 ordering and reordering',
      'Full ERP included with multi-user access and no per-seat penalty',
      'Logistics delivery assistance to retail storefronts',
    ],
  },
  {
    slug: 'vyapar',
    name: 'Vyapar',
    category: 'Desktop Accounting / ERP',
    tagline: 'Simple billing and accounting app for small businesses',
    whatTheyDo: 'Vyapar offers an easy-to-use billing application on mobile and desktop for small merchants to create GST bills and track basic expenses.',
    theWholesalerPainPoint: 'Vyapar is built for single-shop retailers or very small traders. It lacks wholesale depth: no multi-tier price lists per trade circle, no beat routes for field salesmen, no manufacturing Bills of Material (BOM), no multi-warehouse transfers, and no active retailer discovery marketplace.',
    howDukaaOnIsDifferent: 'DukaaOn is purpose-built for the scale of Wholesalers, Distributors, and Manufacturers. It manages complex price lists, credit limits, multi-batch expiry dates, and connects directly with verified retailers on www.dukaaon.in with delivery support.',
    keyShortcomings: [
      'Too lightweight for multi-warehouse wholesale and distribution',
      'No integrated B2B retailer marketplace for sales growth',
      'No delivery logistics or route dispatch capabilities',
      'Limited credit management and route aging analysis',
    ],
    dukaaonCounterparts: [
      'Enterprise-grade wholesale features (multi-warehouse, batch, BOM, routes)',
      'Active network of retailers on www.dukaaon.in driving repeat sales',
      'Doorstep retailer delivery support',
      'Comprehensive credit limits and automated WhatsApp ledger sync',
    ],
  },
];
