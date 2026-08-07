# Installing Test Dependencies

## Quick Start

To install all required testing dependencies and run the tests, execute:

```bash
npm install
```

This will install:
- jest
- @types/jest
- ts-jest
- jest-environment-node
- @testing-library/jest-dom

## Verify Installation

After installation, verify the setup:

```bash
# Check Jest is installed
npx jest --version

# Run tests
npm test
```

## Expected Output

```
 PASS  lib/services/__tests__/sales-order.test.ts
 PASS  lib/services/__tests__/pricing.test.ts

Test Suites: 2 passed, 2 total
Tests:       45+ passed, 45+ total
Snapshots:   0 total
Time:        X.XXXs
```

## Troubleshooting

### If you see "Cannot find name 'jest'" errors

This is expected before running `npm install`. The TypeScript compiler doesn't know about Jest types yet.

After running `npm install`, these errors will disappear.

### If tests fail to run

1. Clear node_modules and reinstall:
```bash
rm -rf node_modules package-lock.json
npm install
```

2. Clear Jest cache:
```bash
npx jest --clearCache
```

3. Verify Jest config:
```bash
npx jest --showConfig
```

## Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch

# Run specific test file
npm test sales-order.test.ts
```

## Next Steps

Once dependencies are installed:
1. Run `npm test` to execute all tests
2. Review coverage report with `npm run test:coverage`
3. Check the test output to verify all tests pass
