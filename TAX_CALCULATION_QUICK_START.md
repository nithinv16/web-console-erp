# Tax Calculation Engine - Quick Start Guide

## 🚀 What's Implemented

The Tax Calculation Engine provides comprehensive GST tax calculation for Indian businesses with:

✅ **Automatic Supply Type Detection**
- Intrastate (CGST+SGST) vs Interstate (IGST)
- Based on seller and buyer state codes

✅ **HSN-based Tax Rates**
- Correct GST rates based on HSN code
- Effective date-based rate lookup

✅ **Reverse Charge Mechanism**
- Automatic detection for GTA, Advocate services, etc.
- Tax liability determination (seller vs buyer)

✅ **Special Scenarios**
- SEZ zero-rated supplies
- Export transactions (zero-rated)
- State-specific cess (Kerala Flood Cess)

✅ **Place of Supply Rules**
- For goods and services
- Registered vs unregistered buyers

## 📦 Installation

The tax calculation engine is already integrated. No additional installation required.

## 🎯 Quick Examples

### Example 1: Simple Intrastate Transaction

```typescript
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';

const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '8471', // Computers
  seller_state_code: 'MH', // Maharashtra
  buyer_state_code: 'MH'   // Same state
});

// Result:
// CGST: ₹900 (9%)
// SGST: ₹900 (9%)
// Total Tax: ₹1,800
// Total Amount: ₹11,800
```

### Example 2: Interstate Transaction

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '8471',
  seller_state_code: 'MH', // Maharashtra
  buyer_state_code: 'DL'   // Delhi (different state)
});

// Result:
// IGST: ₹1,800 (18%)
// Total Tax: ₹1,800
// Total Amount: ₹11,800
```

### Example 3: Reverse Charge

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 50000,
  seller_state_code: 'MH',
  buyer_state_code: 'DL',
  is_reverse_charge: true
});

// Tax liability shifts to buyer
// Buyer must pay GST directly to government
```

### Example 4: SEZ Supply

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 100000,
  seller_state_code: 'MH',
  buyer_state_code: 'MH',
  is_sez: true
});

// Result:
// Total Tax: ₹0 (zero-rated)
// Total Amount: ₹100,000
```

### Example 5: Export

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 500000,
  seller_state_code: 'MH',
  buyer_state_code: 'US',
  is_export: true
});

// Result:
// Total Tax: ₹0 (zero-rated)
// Total Amount: ₹500,000
```

### Example 6: Kerala Flood Cess

```typescript
const result = await taxCalculationEngine.calculateTax({
  taxable_amount: 10000,
  hsn_code: '8471',
  seller_state_code: 'KL', // Kerala
  buyer_state_code: 'KL'
});

// Result:
// CGST: ₹900 (9%)
// SGST: ₹900 (9%)
// Cess: ₹100 (1% Kerala Flood Cess)
// Total Tax: ₹1,900
// Total Amount: ₹11,900
```

### Example 7: Bulk Calculation

```typescript
const lineItems = [
  {
    taxable_amount: 10000,
    hsn_code: '8471',
    seller_state_code: 'MH',
    buyer_state_code: 'DL'
  },
  {
    taxable_amount: 5000,
    hsn_code: '2202',
    seller_state_code: 'MH',
    buyer_state_code: 'DL'
  }
];

const summary = await taxCalculationEngine.getTaxSummary(lineItems);

// Result:
// Total Taxable: ₹15,000
// Total IGST: ₹2,700
// Total Tax: ₹2,700
// Total Amount: ₹17,700
```

## 🌐 API Usage

### Calculate Tax

```bash
curl -X POST http://localhost:3000/api/tax/calculate \
  -H "Content-Type: application/json" \
  -d '{
    "taxable_amount": 10000,
    "hsn_code": "8471",
    "seller_state_code": "MH",
    "buyer_state_code": "DL"
  }'
```

### Calculate Bulk

```bash
curl -X POST http://localhost:3000/api/tax/calculate-bulk \
  -H "Content-Type: application/json" \
  -d '{
    "line_items": [
      {
        "taxable_amount": 10000,
        "hsn_code": "8471",
        "seller_state_code": "MH",
        "buyer_state_code": "DL"
      }
    ]
  }'
```

### Get HSN Rates

```bash
curl http://localhost:3000/api/tax/hsn-rates?hsn_code=8471
```

### Get State Rules

```bash
curl http://localhost:3000/api/tax/state-rules?state_code=MH
```

### Check Reverse Charge

```bash
curl -X POST http://localhost:3000/api/tax/reverse-charge/check \
  -H "Content-Type: application/json" \
  -d '{
    "service_category": "GTA",
    "seller_registered": false,
    "buyer_registered": true
  }'
```

## 📊 State Codes

All 36 Indian states/UTs are supported:

| Code | State/UT |
|------|----------|
| AN | Andaman and Nicobar Islands |
| AP | Andhra Pradesh |
| AR | Arunachal Pradesh |
| AS | Assam |
| BR | Bihar |
| CH | Chandigarh |
| CT | Chhattisgarh |
| DN | Dadra and Nagar Haveli and Daman and Diu |
| DL | Delhi |
| GA | Goa |
| GJ | Gujarat |
| HR | Haryana |
| HP | Himachal Pradesh |
| JK | Jammu and Kashmir |
| JH | Jharkhand |
| KA | Karnataka |
| KL | Kerala (with 1% Flood Cess) |
| LA | Ladakh |
| LD | Lakshadweep |
| MP | Madhya Pradesh |
| MH | Maharashtra |
| MN | Manipur |
| ML | Meghalaya |
| MZ | Mizoram |
| NL | Nagaland |
| OR | Odisha |
| PY | Puducherry |
| PB | Punjab |
| RJ | Rajasthan |
| SK | Sikkim |
| TN | Tamil Nadu |
| TG | Telangana |
| TR | Tripura |
| UP | Uttar Pradesh |
| UT | Uttarakhand |
| WB | West Bengal |

## 🔧 Common HSN Codes

| HSN Code | Description | GST Rate |
|----------|-------------|----------|
| 0000 | Unclassified | 0% |
| 1001 | Wheat and meslin | 0% |
| 1006 | Rice | 0% |
| 2201 | Waters (natural/mineral) | 18% |
| 2202 | Aerated waters | 18% |
| 3004 | Medicaments | 12% |
| 6403 | Footwear | 18% |
| 8471 | Computers | 18% |

## 🎨 Integration with Invoice

```typescript
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';

async function createInvoice(invoiceData) {
  // Calculate tax for each line item
  const lineItemsWithTax = await Promise.all(
    invoiceData.line_items.map(async (item) => {
      const taxResult = await taxCalculationEngine.calculateTax({
        taxable_amount: item.amount,
        hsn_code: item.hsn_code,
        seller_state_code: invoiceData.seller_state,
        buyer_state_code: invoiceData.buyer_state,
        is_reverse_charge: invoiceData.is_reverse_charge,
        is_sez: invoiceData.is_sez,
        is_export: invoiceData.is_export
      });

      return {
        ...item,
        cgst_amount: taxResult.cgst_amount,
        sgst_amount: taxResult.sgst_amount,
        igst_amount: taxResult.igst_amount,
        cess_amount: taxResult.cess_amount,
        total_tax: taxResult.total_tax_amount,
        total_amount: taxResult.total_amount
      };
    })
  );

  // Create invoice with calculated tax
  const invoice = {
    ...invoiceData,
    line_items: lineItemsWithTax,
    total_taxable: lineItemsWithTax.reduce((sum, item) => sum + item.amount, 0),
    total_cgst: lineItemsWithTax.reduce((sum, item) => sum + item.cgst_amount, 0),
    total_sgst: lineItemsWithTax.reduce((sum, item) => sum + item.sgst_amount, 0),
    total_igst: lineItemsWithTax.reduce((sum, item) => sum + item.igst_amount, 0),
    total_cess: lineItemsWithTax.reduce((sum, item) => sum + item.cess_amount, 0),
    total_tax: lineItemsWithTax.reduce((sum, item) => sum + item.total_tax, 0),
    grand_total: lineItemsWithTax.reduce((sum, item) => sum + item.total_amount, 0)
  };

  return invoice;
}
```

## 🧪 Testing

```bash
# Run tests
npm test lib/services/tax-calculation-engine.test.ts
```

## 📚 Documentation

- **Full Documentation**: `lib/services/TAX_CALCULATION_README.md`
- **Design Document**: `.kiro/specs/production-readiness/design.md`
- **Requirements**: `.kiro/specs/production-readiness/requirements.md`

## ✅ Requirements Covered

- ✅ **3.2**: Auto-determine intrastate (CGST+SGST) vs interstate (IGST)
- ✅ **3.3**: Apply correct GST rates based on HSN code and destination state
- ✅ **3.5**: Handle reverse charge mechanism
- ✅ **3.6**: Support SEZ zero-rated supply rules
- ✅ **3.7**: Track Place of Supply (PoS) rules for services
- ✅ **3.4**: State-specific cess rules (Kerala Flood Cess)
- ✅ **3.8**: Tax rate management with effective dates

## 🚀 Next Steps

1. ✅ Tax calculation service implemented
2. ✅ API routes created
3. ⏳ Create UI for tax configuration (Task 3.7)
4. ⏳ Add PIN code validation (Task 3.6)
5. ⏳ Generate state-wise tax liability reports (Task 3.5)

## 💡 Tips

1. **Always provide HSN code** for accurate tax rates
2. **Use state codes** (not full names) for calculations
3. **Cache is automatic** - no manual refresh needed
4. **Reverse charge** - check applicability before invoicing
5. **SEZ/Export** - ensure proper documentation

## 🆘 Troubleshooting

### Issue: "State tax rules not found"
**Solution**: Ensure state code is valid (2-letter code like 'MH', 'DL')

### Issue: "HSN code not found"
**Solution**: System will use default 18% GST rate. Add HSN code to database for accurate rates.

### Issue: "Tax calculation failed"
**Solution**: Check that taxable_amount, seller_state_code, and buyer_state_code are provided.

## 📞 Support

For issues or questions:
- Check documentation: `lib/services/TAX_CALCULATION_README.md`
- Review requirements: `.kiro/specs/production-readiness/requirements.md`
- Check design: `.kiro/specs/production-readiness/design.md`
