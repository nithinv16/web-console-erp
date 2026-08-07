# Indian Retail & Distributor Scheme Templates Guide

## Overview

This guide provides 20 real-world scheme templates commonly used by Indian retailers, distributors, and small manufacturers. Each template is production-ready and can be configured through the system's declarative rule interface.

---

## Volume & Quantity-Based Schemes

### 1. Case Discount (SCH001)
**What it does:** Provides a fixed discount per case purchased, encouraging bulk buying.

**Configuration:**
- Minimum quantity: 1 case (typically 12-24 units)
- Discount: ₹X per case OR Y% per case
- Applies to: Specific SKU, brand, or category

**Real Example:**
```
Scheme: Soap Case Discount
- Buy any quantity of "Lux Soap 100g" cases
- Get ₹50 discount per case
- Customer buys 10 cases → Total discount: ₹500
```

**Stacking:** Can combine with other schemes
**Budget Control:** Set maximum scheme budget

---

### 2. Volume Slab Pricing (SCH002)
**What it does:** Different price per unit based on quantity purchased (tiered pricing).

**Configuration:**
- Define quantity slabs with prices
- Example: 0-50 units (₹100), 51-100 (₹95), 101+ (₹90)

**Real Example:**
```
Scheme: Wholesale Rice Pricing
- 0-50 kg: ₹60/kg
- 51-100 kg: ₹57/kg  
- 101-500 kg: ₹54/kg
- 500+ kg: ₹52/kg
```

**Stacking:** Exclusive (cannot combine with other pricing)
**Budget Control:** No limit (pricing structure)

---

### 3. Buy X Get Y Free (SCH003)
**What it does:** Classic free goods offer - purchase X units, receive Y units free.

**Configuration:**
- Purchase quantity: X units
- Free quantity: Y units (same or different SKU)
- Date range: Campaign period

**Real Example:**
```
Scheme: Shampoo Promotion
- Buy 10 bottles of "Clinic Plus 200ml"
- Get 2 bottles free
- Effective discount: 16.67%
- Valid: 1st-15th of month
```

**Stacking:** Can combine with cash discounts
**Budget Control:** Set budget + per-customer cap

---

### 4. Buy X Get Y% Off (SCH004)
**What it does:** Percentage discount when minimum quantity is purchased.

**Configuration:**
- Minimum purchase: X units
- Discount: Y% off entire purchase

**Real Example:**
```
Scheme: Biscuit Bulk Discount
- Buy 5 or more packets
- Get 15% off total bill
- Example: 5 × ₹100 = ₹500 → After discount: ₹425
```

**Stacking:** Yes, if not conflicting with other % discounts
**Budget Control:** Set maximum scheme budget

---

## Trade & Dealer Schemes

### 5. Dealer Incentive (SCH005)
**What it does:** Monthly target-based incentive for dealers/distributors.

**Configuration:**
- Monthly target: ₹X lakhs
- Incentive: Y% of achieved value OR fixed amount
- Payment: Credit note or bank transfer

**Real Example:**
```
Scheme: Monthly Dealer Target
- Target: ₹5,00,000 per month
- Achievement: ₹6,00,000
- Incentive: 2% of purchase = ₹12,000
- Paid as: Credit note for next month
```

**Stacking:** Exclusive (one incentive scheme at a time)
**Budget Control:** Monthly budget per region

---

### 6. Trade Margin Scheme (SCH016)
**What it does:** Guarantees minimum margin for dealers on products.

**Configuration:**
- Customer type: Dealers/Distributors only
- Margin: Cost + X% guaranteed
- Products: All or specific categories

**Real Example:**
```
Scheme: FMCG Dealer Margin
- All FMCG products
- Dealer price: Cost + 15% margin
- Example: Cost ₹100 → Dealer pays ₹115
- Ensures consistent profitability
```

**Stacking:** Exclusive pricing scheme
**Budget Control:** No limit (margin-based)

---

## MRP & Retail Schemes

### 7. MRP-Based Discount (SCH006)
**What it does:** Discount calculated from Maximum Retail Price for retail customers.

**Configuration:**
- Products: MRP-tagged items
- Customer: B2C/Retail
- Discount: X% off MRP

**Real Example:**
```
Scheme: Festival Sale
- All apparel items
- 20% off MRP
- Example: Shirt MRP ₹1,000 → Sale price ₹800
- Valid during: Diwali week
```

**Stacking:** Can combine with payment mode discounts
**Budget Control:** Set festival budget

---

### 8. Clearance Sale (SCH013)
**What it does:** Deep discounts to clear slow-moving or near-expiry inventory.

**Configuration:**
- Products: Marked for clearance
- Stock age: >90 days OR expiry <60 days
- Discount: 30-50% off

**Real Example:**
```
Scheme: Expiry Clearance
- Products expiring in 45 days
- 40% off MRP
- Example: Biscuit MRP ₹100 → Clearance ₹60
- Auto-applies at billing
```

**Stacking:** Clearance exclusive (highest discount)
**Budget Control:** No limit (inventory clearance)

---

## Brand & Category Schemes

### 9. Brand Scheme (SCH007)
**What it does:** Discount on all products of a specific brand.

**Configuration:**
- Brand: Select brand (e.g., Unilever, ITC)
- Discount: Flat X% on all brand SKUs
- Period: Campaign duration

**Real Example:**
```
Scheme: Unilever Brand Promotion
- All Unilever products (Lux, Lifebuoy, Surf, etc.)
- 10% discount
- Valid: Entire month
- Applies automatically at checkout
```

**Stacking:** Can combine with volume discounts
**Budget Control:** Per-brand budget allocation

---

### 10. Cross-Category Discount (SCH018)
**What it does:** Discount when purchasing from multiple product categories.

**Configuration:**
- Categories: Minimum 2-3 categories
- Min value per category: ₹X
- Discount: Y% off total

**Real Example:**
```
Scheme: Complete Shopping Discount
- Buy from: Grocery + Personal Care + Household
- Minimum ₹500 per category
- Get 10% off total bill
- Example: ₹1000 + ₹500 + ₹500 = ₹2000 → ₹1800
```

**Stacking:** Can combine with payment discounts
**Budget Control:** Daily/weekly budget

---

## Combo & Bundle Schemes

### 11. Combo Offer (SCH008)
**What it does:** Discount when buying specific product combinations.

**Configuration:**
- Products: Define combo (SKU A + B + C)
- Quantity: Minimum 1 each
- Discount: Fixed amount or % off

**Real Example:**
```
Scheme: Kitchen Essentials Combo
- Rice (5kg) + Dal (2kg) + Oil (1L)
- Individual: ₹500 + ₹300 + ₹400 = ₹1,200
- Combo price: ₹1,100 (₹100 off)
- Save: 8.3%
```

**Stacking:** Yes, if products don't overlap with other schemes
**Budget Control:** Set combo budget

---

### 12. Pack Size Promotion (SCH017)
**What it does:** Better per-unit pricing on larger pack sizes.

**Configuration:**
- Pack sizes: Define sizes (500g, 1kg, 5kg)
- Pricing: Better rate on larger packs
- Discount: Implicit in per-unit rate

**Real Example:**
```
Scheme: Atta Pack Pricing
- 500g pack: ₹25 (₹50/kg)
- 1kg pack: ₹48 (₹48/kg) - 4% better
- 5kg pack: ₹225 (₹45/kg) - 10% better
- Encourages bulk purchase
```

**Stacking:** Can combine with other schemes
**Budget Control:** No limit (pricing structure)

---

## Seasonal & Festival Schemes

### 13. Seasonal Festival Scheme (SCH010)
**What it does:** Special promotions during major Indian festivals.

**Configuration:**
- Festival: Diwali, Holi, Eid, Pongal, etc.
- Date range: Festival period (7-15 days)
- Offers: Mix of discounts, free goods, gifts

**Real Example:**
```
Scheme: Diwali Dhamaka
- All sweets and snacks
- Buy 3 Get 1 Free
- Plus: Free decorative box with purchase >₹500
- Valid: 5 days before Diwali to 2 days after
```

**Stacking:** Festival schemes are exclusive
**Budget Control:** High budget allocation for festivals

---

## Customer Acquisition & Retention

### 14. New Customer Onboarding (SCH011)
**What it does:** Progressive discounts for first-time customers.

**Configuration:**
- Eligibility: New customers only
- Period: First 90 days
- Discounts: Decreasing over first 3 orders

**Real Example:**
```
Scheme: Welcome Offer
- First order: 15% off (max ₹500)
- Second order: 10% off (max ₹300)
- Third order: 5% off (max ₹150)
- Encourages repeat purchase
```

**Stacking:** Exclusive to new customers
**Budget Control:** Per-customer budget

---

### 15. Loyalty Tier Discount (SCH012)
**What it does:** Ongoing discount based on customer loyalty tier.

**Configuration:**
- Tiers: Silver, Gold, Platinum
- Criteria: Based on 12-month purchase value
- Discounts: Increasing with tier

**Real Example:**
```
Scheme: Loyalty Rewards
- Silver (₹50K-₹2L): 5% discount
- Gold (₹2L-₹5L): 8% discount
- Platinum (₹5L+): 12% discount
- Auto-applies on all purchases
```

**Stacking:** Can combine with product schemes
**Budget Control:** No limit (loyalty program)

---

### 16. Repeat Order Discount (SCH019)
**What it does:** Incentive for ordering again within short timeframe.

**Configuration:**
- Previous order: Within last 30 days
- Discount: X% off repeat order
- Applies: To same or different products

**Real Example:**
```
Scheme: Quick Reorder Bonus
- Ordered in last 30 days
- Get 8% off next order
- Example: First order ₹5,000
  Next order ₹4,000 → 8% off = ₹3,680
```

**Stacking:** Can combine with loyalty discounts
**Budget Control:** Per-customer monthly cap

---

## Payment & Order Value Schemes

### 17. Early Payment Discount (SCH009)
**What it does:** Discount for paying before credit period ends.

**Configuration:**
- Payment window: Within X days
- Discount: Y% of invoice value
- Applies: Credit customers only

**Real Example:**
```
Scheme: Quick Payment Incentive
- Standard terms: 30 days credit
- Pay within 7 days: Get 2% discount
- Example: Invoice ₹10,000
  Pay in 7 days: ₹9,800
```

**Stacking:** Exclusive to payment terms
**Budget Control:** No limit (cash flow incentive)

---

### 18. Minimum Order Value Discount (SCH014)
**What it does:** Discount when order value exceeds threshold.

**Configuration:**
- Minimum order: ₹X
- Benefits: Y% discount + free delivery
- Applies: All customers or specific groups

**Real Example:**
```
Scheme: Big Order Bonus
- Minimum order: ₹5,000
- Benefits: 5% discount + free delivery
- Example: Order ₹6,000
  Discount: ₹300 (5%)
  Final: ₹5,700 + free delivery (saves ₹100)
```

**Stacking:** Can combine with product schemes
**Budget Control:** Daily/weekly budget

---

### 19. Payment Mode Discount (SCH020)
**What it does:** Incentive for using specific payment methods.

**Configuration:**
- Payment mode: UPI, digital wallet, card
- Discount: X% cashback (capped)
- Minimum order: ₹Y

**Real Example:**
```
Scheme: Digital Payment Cashback
- Pay via UPI/Paytm/PhonePe
- Get 3% cashback (max ₹100)
- Example: Order ₹5,000
  Cashback: ₹150 (capped at ₹100)
```

**Stacking:** Can combine with other schemes
**Budget Control:** Daily budget limit

---

### 20. Quantity Milestone Reward (SCH015)
**What it does:** Reward when cumulative quantity reaches milestone.

**Configuration:**
- Milestone: X units in period (month/quarter)
- Reward: Free units, credit, or discount
- Tracking: Cumulative per customer

**Real Example:**
```
Scheme: Century Club
- Buy 100 units of product in month
- Reward: 10 free units next month
- Example: Customer buys 120 units in March
  April: Receives 10 free units
```

**Stacking:** Milestone exclusive
**Budget Control:** Per-period budget

---

## Implementation Notes

### Stacking Rules Priority
1. **Exclusive schemes** (pricing, incentives) - only one applies
2. **Product schemes** (brand, category) - can stack
3. **Order-level schemes** (minimum value, payment mode) - can stack
4. **Customer schemes** (loyalty, new customer) - can stack with product schemes

### Budget Controls
- **Per-scheme budget**: Total amount allocated
- **Per-customer cap**: Maximum benefit per customer
- **Per-period limit**: Daily/weekly/monthly limits
- **Real-time tracking**: Budget utilization monitoring

### Configuration Best Practices
1. Start with templates, customize parameters
2. Test in dry-run mode before activation
3. Set clear start and end dates
4. Define stacking rules explicitly
5. Monitor budget utilization daily
6. Review scheme performance weekly

### Common Combinations
- **Festival Sale**: MRP discount + Buy X Get Y + Free gift
- **Dealer Program**: Volume slab + Monthly incentive + Early payment discount
- **Retail Store**: Loyalty tier + Payment mode + Minimum order value
- **Clearance**: Clearance sale + Additional discount for bulk purchase

---

## Quick Reference Table

| Scheme Type | Primary Goal | Typical Discount | Duration | Stacking |
|-------------|--------------|------------------|----------|----------|
| Case Discount | Volume | ₹50-200/case | Ongoing | Yes |
| Volume Slab | Bulk buying | 5-15% tiered | Ongoing | No |
| Buy X Get Y | Trial/Volume | 10-20% effective | Campaign | Yes |
| Dealer Incentive | Loyalty | 2-5% of value | Monthly | No |
| MRP Discount | Retail sales | 10-30% off MRP | Campaign | Yes |
| Brand Scheme | Brand push | 5-15% | Monthly | Yes |
| Festival | Seasonal boost | 15-40% | 7-15 days | No |
| New Customer | Acquisition | 10-15% first order | 90 days | No |
| Loyalty Tier | Retention | 5-12% ongoing | Ongoing | Yes |
| Early Payment | Cash flow | 2-3% | Ongoing | No |

---

## Support & Customization

All templates can be customized through the system's declarative rule interface. For complex requirements or custom schemes, contact your system administrator or implementation consultant.
