# Integration Test Suite

This directory contains comprehensive integration tests for the ERP system, covering API endpoints, database operations, authentication flows, RBAC enforcement, and workflow execution.

## Test Coverage

### 1. API Endpoints (`api-endpoints.test.ts`)

Tests RESTful API endpoints with authentication, authorization, and rate limiting:

- **Authentication Tests**
  - Session-based authentication
  - Bearer token authentication
  - API key authentication
  - Authentication failure scenarios

- **Authorization Tests**
  - Permission-based access control
  - Company-level data isolation
  - Role-based endpoint access

- **Rate Limiting Tests**
  - Request throttling
  - Rate limit headers
  - Retry-After responses

- **Query Parameter Tests**
  - Filtering and pagination
  - Search functionality
  - Sorting and ordering

**Requirements Covered:** 14.1, 14.2, 14.5, 14.6

### 2. Database Operations (`database-operations.test.ts`)

Tests database operations including transactions, RLS, and data integrity:

- **CRUD Operations**
  - Product management
  - Inventory transactions
  - Sales order processing
  - Purchase order management

- **Transaction Management**
  - Atomic operations
  - Rollback on failure
  - Multi-table updates

- **Row Level Security (RLS)**
  - Company-level data isolation
  - Cross-company access prevention
  - User-level filtering

- **Data Integrity**
  - Foreign key constraints
  - Check constraints
  - Unique constraints
  - Validation rules

**Requirements Covered:** 1.7, 2.1, 3.1, 4.1, 5.3, 5.4

### 3. Authentication Flows (`authentication-flows.test.ts`)

Tests authentication mechanisms and security features:

- **Session Authentication**
  - Cookie-based sessions
  - Session expiration
  - Session validation

- **Bearer Token Authentication**
  - JWT token validation
  - Token expiration
  - Invalid token handling

- **API Key Authentication**
  - API key validation
  - IP whitelisting
  - Key-based permissions

- **Permission Checks**
  - Module-level permissions
  - Action-level permissions
  - Wildcard permissions

- **Rate Limiting**
  - Per-user rate limits
  - Per-API-key rate limits
  - Rate limit enforcement

- **Session Security**
  - Activity tracking
  - Suspicious activity detection
  - Device tracking

**Requirements Covered:** 1.1, 1.5, 1.6, 17.2, 17.3

### 4. RBAC Enforcement (`rbac-enforcement.test.ts`)

Tests role-based access control system:

- **Role Management**
  - System roles
  - Custom roles
  - Role creation and updates
  - Role deletion prevention

- **User Role Assignment**
  - Assign roles to users
  - Remove roles from users
  - Prevent duplicate assignments
  - Multi-role support

- **Permission Aggregation**
  - Merge permissions from multiple roles
  - Handle conflicting permissions
  - Permission inheritance

- **Permission Checking**
  - Module-level checks
  - Action-level checks
  - Resource-level checks
  - Context-based checks

- **Audit Logging**
  - Log all user actions
  - Filter audit logs
  - Date range queries
  - Export audit trails

- **Department-Based Access**
  - Department filtering
  - Cross-department restrictions

**Requirements Covered:** 1.1, 1.2, 1.3, 1.4

### 5. Workflow Execution (`workflow-execution.test.ts`)

Tests workflow engine and approval routing:

- **Workflow Definition**
  - Create workflow definitions
  - Multi-step workflows
  - Conditional workflows
  - Parallel workflows

- **Workflow Execution**
  - Start workflow instances
  - Step progression
  - Workflow completion
  - Workflow cancellation

- **Approval Routing**
  - Threshold-based routing
  - Role-based assignment
  - Dynamic assignee selection
  - Parallel approvals

- **Step Completion**
  - Approve/reject actions
  - Move to next step
  - Complete workflow
  - Handle rejections

- **Notifications**
  - Notify assignees
  - Email notifications
  - In-app notifications
  - Escalation alerts

- **Workflow Queries**
  - Get workflow by entity
  - Get pending tasks
  - Get workflow history
  - Filter workflows

**Requirements Covered:** 4.3, 15.2, 15.5, 20.1

## Running the Tests

### Prerequisites

Ensure you have the required testing dependencies installed:

```bash
npm install --save-dev jest @types/jest ts-jest @testing-library/jest-dom
```

### Run All Integration Tests

```bash
# Run all integration tests
npm test -- lib/__tests__/integration

# Run with coverage
npm test -- lib/__tests__/integration --coverage

# Run in watch mode
npm test -- lib/__tests__/integration --watch
```

### Run Specific Test Files

```bash
# API endpoints tests
npm test -- lib/__tests__/integration/api-endpoints.test.ts

# Database operations tests
npm test -- lib/__tests__/integration/database-operations.test.ts

# Authentication flows tests
npm test -- lib/__tests__/integration/authentication-flows.test.ts

# RBAC enforcement tests
npm test -- lib/__tests__/integration/rbac-enforcement.test.ts

# Workflow execution tests
npm test -- lib/__tests__/integration/workflow-execution.test.ts
```

### Run Specific Test Suites

```bash
# Run only authentication tests
npm test -- --testNamePattern="Authentication"

# Run only RBAC tests
npm test -- --testNamePattern="RBAC"

# Run only workflow tests
npm test -- --testNamePattern="Workflow"
```

## Test Structure

Each test file follows this structure:

```typescript
describe('Feature Integration Tests', () => {
  beforeEach(() => {
    // Setup mocks and test data
  })

  describe('Specific Functionality', () => {
    it('should perform expected behavior', async () => {
      // Arrange
      // Act
      // Assert
    })
  })
})
```

## Mocking Strategy

### Supabase Client

All tests mock the Supabase client to avoid actual database calls:

```typescript
const createMockSupabase = (): SupabaseClient => {
  const mockQuery = {
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    // ... other methods
  }
  return {
    from: jest.fn(() => mockQuery),
    rpc: jest.fn(),
  } as any
}
```

### External Services

- API authentication middleware is mocked
- Rate limiter service is mocked
- Notification services are mocked
- Email services are mocked

## Coverage Goals

- **Integration Tests**: 70%+ coverage of integration points
- **Critical Paths**: 100% coverage for:
  - Authentication flows
  - Authorization checks
  - Database transactions
  - Workflow execution
  - API endpoints

## Requirements Mapping

| Test File | Requirements Covered |
|-----------|---------------------|
| `api-endpoints.test.ts` | 14.1, 14.2, 14.5, 14.6 |
| `database-operations.test.ts` | 1.7, 2.1, 3.1, 4.1, 5.3, 5.4 |
| `authentication-flows.test.ts` | 1.1, 1.5, 1.6, 17.2, 17.3 |
| `rbac-enforcement.test.ts` | 1.1, 1.2, 1.3, 1.4 |
| `workflow-execution.test.ts` | 4.3, 15.2, 15.5, 20.1 |

## Continuous Integration

These tests should be run as part of your CI/CD pipeline:

```yaml
# Example GitHub Actions workflow
- name: Run integration tests
  run: npm test -- lib/__tests__/integration --ci --coverage --maxWorkers=2
```

## Troubleshooting

### Common Issues

1. **Mock not working**: Ensure mocks are cleared between tests with `jest.clearAllMocks()`
2. **Async test timeouts**: Increase timeout with `jest.setTimeout(10000)` if needed
3. **Module resolution**: Check `moduleNameMapper` in jest.config.js matches tsconfig paths

### Debugging Tests

```bash
# Run tests with verbose output
npm test -- lib/__tests__/integration --verbose

# Run tests with debugging
node --inspect-brk node_modules/.bin/jest lib/__tests__/integration

# Run single test
npm test -- --testNamePattern="should authenticate user with valid session"
```

## Best Practices

1. **Isolation**: Each test should be independent and not rely on other tests
2. **Mocking**: Mock external dependencies to ensure tests are fast and reliable
3. **Assertions**: Use specific assertions that clearly indicate what is being tested
4. **Cleanup**: Always clean up mocks and test data in `beforeEach` or `afterEach`
5. **Naming**: Use descriptive test names that explain the expected behavior
6. **Coverage**: Aim for high coverage but focus on testing critical paths

## Future Enhancements

- Add E2E tests with real database (test environment)
- Add performance benchmarks for critical operations
- Add load testing for concurrent operations
- Add security testing for common vulnerabilities
- Add snapshot testing for API responses

## Related Documentation

- [Unit Tests README](../services/__tests__/README.md)
- [API Documentation](../../../docs/API_DOCUMENTATION.md)
- [RBAC Implementation](../../services/RBAC_README.md)
- [Workflow Engine](../../services/WORKFLOW_ENGINE_README.md)
