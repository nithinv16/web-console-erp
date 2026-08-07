# Sales Module Unit Tests

This directory contains comprehensive unit tests for the Sales Module, covering:

## Test Coverage

### SalesOrderService Tests (`sales-order.test.ts`)

Tests the core sales order functionality including:

1. **Pricing Calculation Logic** (Requirement 5.6)
   - Calculate totals with no discounts
   - Calculate totals with item-level discounts
   - Handle multiple items with different tax rates
   - Handle zero quantity items
   - Apply discounts correctly in order totals

2. **Credit Limit Validation** (Requirement 5.5)
   - Pass when customer has no credit limit
   - Pass when order is within credit limit
   - Throw error when order exceeds credit limit
   - Throw error when customer account is blocked
   - Calculate total exposure including outstanding orders

3. **Stock Reservation Logic** (Requirements 5.3, 5.4)
   - Check inventory availability before order creation
   - Reserve inventory when order is confirmed
   - Release inventory when order is cancelled
   - Handle insufficient inventory scenarios
   - Rollback on transaction failures

4. **Order Lifecycle**
   - Create sales orders with validation
   - Confirm orders and reserve inventory
   - Cancel orders and release inventory
   - Prevent invalid state transitions

### PricingService Tests (`pricing.test.ts`)

Tests the pricing engine functionality including:

1. **Pricing Rule Validation**
   - Validate rule structure and data
   - Enforce percentage discount limits (0-100%)
   - Prevent negative fixed discounts
   - Validate date ranges
   - Validate quantity ranges

2. **Price Calculation** (Requirement 5.6)
   - Calculate base prices
   - Apply percentage discounts
   - Apply fixed amount discounts
   - Apply special prices
   - Handle multiple rules in priority order
   - Ensure final price never goes negative

3. **Discount Approval Workflow**
   - Flag discounts requiring approval
   - Check approval thresholds
   - Use default thresholds when not configured

4. **Volume-Based Pricing**
   - Apply volume tier discounts
   - Validate non-overlapping tiers
   - Select correct tier based on quantity

## Running the Tests

### Prerequisites

First, install the required testing dependencies:

```bash
npm install --save-dev jest @types/jest ts-jest @testing-library/jest-dom
```

### Configuration

Create a `jest.config.js` file in the project root:

```javascript
const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-node',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  testMatch: [
    '**/__tests__/**/*.test.ts',
    '**/__tests__/**/*.test.tsx',
  ],
  collectCoverageFrom: [
    'lib/services/**/*.ts',
    '!lib/services/**/*.d.ts',
    '!lib/services/__tests__/**',
  ],
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig)
```

Create a `jest.setup.js` file in the project root:

```javascript
// Add custom jest matchers from jest-dom
import '@testing-library/jest-dom'
```

### Update package.json

Add test scripts to your `package.json`:

```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  }
}
```

### Run Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# Run specific test file
npm test sales-order.test.ts

# Run tests matching a pattern
npm test -- --testNamePattern="credit limit"
```

## Test Structure

Each test file follows this structure:

1. **Setup**: Mock dependencies and create service instances
2. **Test Suites**: Organized by functionality using `describe` blocks
3. **Individual Tests**: Each test case using `it` or `test`
4. **Assertions**: Using Jest's `expect` matchers

## Mocking Strategy

- **Supabase Client**: Mocked to avoid database calls
- **InventoryService**: Mocked in SalesOrderService tests
- **Database Queries**: Mocked with controlled responses

## Coverage Goals

- **Unit Tests**: 80%+ code coverage
- **Critical Paths**: 100% coverage for:
  - Credit limit validation
  - Stock reservation logic
  - Pricing calculations
  - Order state transitions

## Requirements Mapping

| Test File | Requirements Covered |
|-----------|---------------------|
| `sales-order.test.ts` | 5.3, 5.4, 5.5, 5.6 |
| `pricing.test.ts` | 5.6 |

### Requirement Details

- **5.3**: Sales order creation with inventory availability checking
- **5.4**: Stock reservation on order confirmation
- **5.5**: Credit limit validation before order creation
- **5.6**: Pricing rules and discount management

## Continuous Integration

These tests should be run as part of your CI/CD pipeline:

```yaml
# Example GitHub Actions workflow
- name: Run tests
  run: npm test -- --ci --coverage --maxWorkers=2
```

## Troubleshooting

### Common Issues

1. **Module not found errors**: Ensure `moduleNameMapper` in jest.config.js matches your tsconfig paths
2. **Async test timeouts**: Increase timeout with `jest.setTimeout(10000)` in test files
3. **Mock not working**: Clear mocks between tests with `jest.clearAllMocks()` in `beforeEach`

## Future Enhancements

- Add integration tests with test database
- Add E2E tests for complete order workflows
- Add performance tests for bulk operations
- Add snapshot tests for complex calculations
