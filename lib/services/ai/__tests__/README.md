# AI Services Test Suite

This directory contains comprehensive unit tests for the AI Integration features of the ERP system.

## Test Coverage

### Core AI Services

#### 1. Inventory Intelligence Tests (`inventory-intelligence.test.ts`)
Tests AI-powered inventory management and demand forecasting:
- **Demand Forecasting** (Requirements 1.1, 1.2, 1.3)
  - Generate forecasts with festival impact
  - Handle insufficient historical data
  - Apply seasonal adjustments
- **Reorder Point Calculation** (Requirements 1.4, 1.5)
  - Calculate based on lead time and demand
  - Include safety stock calculations
- **Stock Optimization** (Requirements 1.6, 1.7)
  - Identify slow-moving stock
  - Optimize distribution across warehouses

#### 2. GST Engine Tests (`gst-engine.test.ts`)
Tests automated GST compliance and tax calculations:
- **Transaction Classification** (Requirements 2.1, 2.2, 10.1)
  - Classify with correct GST rates
  - Calculate IGST for interstate transactions
  - Calculate CGST/SGST for intrastate transactions
- **GSTIN Validation** (Requirements 2.6, 10.5)
  - Validate GSTIN format
  - Check GSTIN checksum
- **Return Generation** (Requirements 2.3, 10.2)
  - Generate GSTR-1 with B2B and B2C sections
  - Calculate Input Tax Credit (ITC)

#### 3. Credit Risk AI Tests (`credit-risk-ai.test.ts`)
Tests credit scoring and payment prediction:
- **Credit Scoring** (Requirements 5.1, 5.2)
  - Calculate score based on payment history
  - Assign appropriate risk levels
- **Payment Prediction** (Requirements 5.3, 5.4)
  - Predict payment delays with confidence
  - Estimate expected delay days
- **Credit Limit Management** (Requirement 5.5)
  - Approve orders within credit limit
  - Reject orders exceeding limit
- **Collection Prioritization** (Requirement 5.6)
  - Prioritize by amount, aging, and recovery probability
  - Calculate Days Sales Outstanding (DSO)

#### 4. NLP Engine Tests (`nlp-engine.test.ts`)
Tests Hindi-English natural language processing:
- **Query Processing** (Requirements 3.1, 3.2, 3.3, 3.4)
  - Understand Hindi queries
  - Understand English queries
  - Understand Hinglish (Hindi in Roman script)
  - Extract entities from queries
- **Language Detection**
  - Detect Hindi script (Devanagari)
  - Detect English
  - Detect Hinglish
- **Business Term Extraction**
  - Extract business terms from queries
  - Recognize common business phrases

#### 5. Fraud Detection Tests (`fraud-detection.test.ts`)
Tests AI-powered fraud detection and anomaly identification:
- **Transaction Analysis** (Requirements 12.1, 12.2)
  - Detect duplicate invoice numbers
  - Detect unusual discounts
  - Detect irregular timing
  - Detect rounded amounts
  - Pass normal transactions
- **GSTIN Validation** (Requirement 12.3)
  - Validate GSTIN format
  - Detect fake GSTIN patterns
- **Inventory Shrinkage** (Requirement 12.4)
  - Identify locations with high shrinkage
  - Track variance between expected and actual
- **Employee Fraud** (Requirement 12.5)
  - Detect unusual employee behavior
  - Identify suspicious patterns

#### 6. Smart Pricing Engine Tests (`smart-pricing-engine.test.ts`)
Tests AI-powered dynamic pricing:
- **Price Recommendations** (Requirements 6.1, 6.2)
  - Recommend based on cost and margin
  - Different prices for B2B vs B2C
- **Minimum Price Calculation** (Requirement 6.5)
  - Calculate with target margin
  - Ensure profitability
- **Promotional Pricing** (Requirement 6.3)
  - Suggest discounts for high inventory
  - Maintain minimum margins
- **Dynamic Pricing** (Requirement 6.4)
  - Apply rules based on conditions
  - Adjust for stock levels and seasonality
- **Demand Elasticity** (Requirement 6.2)
  - Calculate price sensitivity
  - Optimize pricing strategy
- **Pricing Opportunities** (Requirement 6.6)
  - Identify products with pricing power
  - Compare with competitor prices

#### 7. Accessibility Tests (`accessibility.test.ts`)
Tests accessibility features for all users:
- **Settings Management** (Requirements 29.1-29.7)
  - Update text size within valid range
  - Enable high contrast mode
  - Enable voice output
  - Enable one-handed mode
- **High Contrast Mode** (Requirement 29.2)
  - Apply high contrast theme
  - Validate WCAG AA compliance (4.5:1 ratio)
- **Text Scaling** (Requirement 29.1)
  - Scale text 100-200%
  - Maintain layout at maximum size
- **Voice Output** (Requirement 29.5)
  - Initialize in user language
  - Support multiple Indian languages
- **Keyboard Navigation** (Requirement 29.6)
  - Verify keyboard accessibility
  - Detect missing tab indices
- **ARIA Labels** (Requirement 29.3)
  - Add labels to interactive elements
  - Support screen readers
- **Touch Targets** (Requirement 29.4)
  - Validate minimum size (48px)
  - Ensure one-handed operation

## Running the Tests

### Prerequisites

Ensure testing dependencies are installed:

```bash
npm install --save-dev jest @types/jest ts-jest @testing-library/jest-dom
```

### Run All AI Tests

```bash
# Run all AI service tests
npm test -- lib/services/ai/__tests__

# Run with coverage
npm test -- lib/services/ai/__tests__ --coverage

# Run in watch mode
npm test -- lib/services/ai/__tests__ --watch
```

### Run Specific Test Suites

```bash
# Run inventory intelligence tests
npm test inventory-intelligence.test.ts

# Run GST engine tests
npm test gst-engine.test.ts

# Run credit risk AI tests
npm test credit-risk-ai.test.ts

# Run NLP engine tests
npm test nlp-engine.test.ts

# Run fraud detection tests
npm test fraud-detection.test.ts

# Run smart pricing tests
npm test smart-pricing-engine.test.ts

# Run accessibility tests
npm test accessibility.test.ts
```

### Run Tests by Pattern

```bash
# Run all tests matching "forecast"
npm test -- --testNamePattern="forecast"

# Run all tests matching "GST"
npm test -- --testNamePattern="GST"

# Run all tests matching "credit"
npm test -- --testNamePattern="credit"
```

## Test Structure

Each test file follows this structure:

1. **Imports**: Service under test and dependencies
2. **Mock Setup**: Mock Supabase client and external dependencies
3. **Test Suites**: Organized by functionality using `describe` blocks
4. **Individual Tests**: Each test case using `it` or `test`
5. **Assertions**: Using Jest's `expect` matchers

## Mocking Strategy

- **Supabase Client**: Mocked to avoid database calls
- **External APIs**: Mocked for GST portal, WhatsApp, etc.
- **ML Models**: Mocked with deterministic responses
- **Date/Time**: Controlled for consistent test results

## Coverage Goals

- **Unit Tests**: 80%+ code coverage for AI services
- **Critical Paths**: 100% coverage for:
  - GST calculations and compliance
  - Credit risk assessment
  - Fraud detection algorithms
  - Pricing calculations
  - Accessibility features

## Requirements Mapping

| Test File | Requirements Covered |
|-----------|---------------------|
| `inventory-intelligence.test.ts` | 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7 |
| `gst-engine.test.ts` | 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 10.1, 10.2, 30.1 |
| `credit-risk-ai.test.ts` | 5.1, 5.2, 5.3, 5.4, 5.5, 5.6 |
| `nlp-engine.test.ts` | 3.1, 3.2, 3.3, 3.4 |
| `fraud-detection.test.ts` | 12.1, 12.2, 12.3, 12.4, 12.5 |
| `smart-pricing-engine.test.ts` | 6.1, 6.2, 6.3, 6.4, 6.5, 6.6 |
| `accessibility.test.ts` | 29.1, 29.2, 29.3, 29.4, 29.5, 29.6, 29.7 |

## AI Model Testing Considerations

### Accuracy Targets

- **Demand Forecasting**: 85% accuracy
- **Credit Scoring**: 85% accuracy
- **Fraud Detection**: <5% false positives
- **NLP Intent Classification**: 90% accuracy

### Testing ML Models

1. **Unit Tests**: Test individual components and logic
2. **Integration Tests**: Test with sample data
3. **Accuracy Tests**: Validate against known datasets
4. **Performance Tests**: Ensure response times <2 seconds

## Multilingual Testing

Tests should verify:
- Hindi (Devanagari script)
- English
- Hinglish (Hindi in Roman script)
- Regional languages (Tamil, Telugu, Marathi, etc.)

## Accessibility Testing

Tests should verify:
- WCAG AA compliance (4.5:1 contrast ratio)
- Keyboard navigation
- Screen reader support (ARIA labels)
- Touch target sizes (48px minimum)
- Text scaling (100-200%)

## Continuous Integration

These tests should be run as part of CI/CD pipeline:

```yaml
# Example GitHub Actions workflow
- name: Run AI service tests
  run: npm test -- lib/services/ai/__tests__ --ci --coverage --maxWorkers=2
```

## Troubleshooting

### Common Issues

1. **Mock not working**: Clear mocks between tests with `jest.clearAllMocks()` in `beforeEach`
2. **Async test timeouts**: Increase timeout with `jest.setTimeout(10000)`
3. **Date-dependent tests**: Use fixed dates or mock `Date.now()`
4. **ML model tests**: Mock model responses for consistent results

## Future Enhancements

- Add integration tests with test database
- Add E2E tests for complete AI workflows
- Add performance tests for ML model inference
- Add multilingual test data sets
- Add accessibility audit automation
- Add visual regression tests for UI components

## Contributing

When adding new AI services:
1. Create corresponding test file in this directory
2. Follow existing test structure and patterns
3. Aim for 80%+ code coverage
4. Document requirements covered
5. Update this README with new test information
