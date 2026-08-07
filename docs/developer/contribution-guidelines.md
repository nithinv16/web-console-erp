# Contribution Guidelines

Thank you for your interest in contributing to the DukaaOn ERP System! This document provides guidelines and best practices for contributing to the project.

## Table of Contents

1. [Code of Conduct](#code-of-conduct)
2. [Getting Started](#getting-started)
3. [Development Workflow](#development-workflow)
4. [Coding Standards](#coding-standards)
5. [Commit Guidelines](#commit-guidelines)
6. [Pull Request Process](#pull-request-process)
7. [Testing Requirements](#testing-requirements)
8. [Documentation](#documentation)
9. [Review Process](#review-process)

## Code of Conduct

### Our Pledge

We are committed to providing a welcoming and inclusive environment for all contributors, regardless of experience level, gender, gender identity and expression, sexual orientation, disability, personal appearance, body size, race, ethnicity, age, religion, or nationality.

### Expected Behavior

- Be respectful and considerate
- Welcome newcomers and help them get started
- Provide constructive feedback
- Focus on what is best for the project
- Show empathy towards other contributors

### Unacceptable Behavior

- Harassment or discriminatory language
- Personal attacks or trolling
- Publishing others' private information
- Other conduct that could reasonably be considered inappropriate

## Getting Started

### Prerequisites

Before contributing, ensure you have:

1. **Node.js** (v18 or higher)
2. **npm** (v9 or higher)
3. **Git** (v2.30 or higher)
4. **Supabase Account** (for database access)
5. **Code Editor** (VS Code recommended)

### Setting Up Development Environment

1. **Fork the Repository**

```bash
# Fork on GitHub, then clone your fork
git clone https://github.com/YOUR_USERNAME/dukaon-erp.git
cd dukaon-erp
```

2. **Add Upstream Remote**

```bash
git remote add upstream https://github.com/dukaon/dukaon-erp.git
```

3. **Install Dependencies**

```bash
npm install
```

4. **Set Up Environment Variables**

```bash
cp .env.local.example .env.local
# Edit .env.local with your Supabase credentials
```

5. **Run Development Server**

```bash
npm run dev
```

6. **Verify Setup**

Open http://localhost:3000 and verify the application loads.

## Development Workflow

### 1. Create a Feature Branch

```bash
# Update your main branch
git checkout main
git pull upstream main

# Create a feature branch
git checkout -b feature/your-feature-name
```

### Branch Naming Conventions

- **Features**: `feature/feature-name`
- **Bug Fixes**: `fix/bug-description`
- **Documentation**: `docs/what-changed`
- **Refactoring**: `refactor/what-changed`
- **Performance**: `perf/what-improved`
- **Tests**: `test/what-tested`

### 2. Make Your Changes

- Write clean, readable code
- Follow the [Code Style Guide](./code-style-guide.md)
- Add tests for new functionality
- Update documentation as needed
- Keep commits focused and atomic

### 3. Test Your Changes

```bash
# Run unit tests
npm test

# Run integration tests
npm run test:integration

# Run linting
npm run lint

# Run type checking
npm run type-check

# Run all checks
npm run validate
```

### 4. Commit Your Changes

Follow the [Commit Guidelines](#commit-guidelines) below.

### 5. Push to Your Fork

```bash
git push origin feature/your-feature-name
```

### 6. Create Pull Request

- Go to GitHub and create a pull request
- Fill out the PR template completely
- Link related issues
- Request reviews from maintainers

## Coding Standards

### General Principles

1. **SOLID Principles**: Follow SOLID design principles
2. **DRY**: Don't Repeat Yourself
3. **KISS**: Keep It Simple, Stupid
4. **YAGNI**: You Aren't Gonna Need It
5. **Separation of Concerns**: Keep code modular

### TypeScript Guidelines

```typescript
// ✅ Good: Explicit types
interface User {
  id: string
  name: string
  email: string
}

function getUser(id: string): Promise<User> {
  // Implementation
}

// ❌ Bad: Implicit any
function getUser(id) {
  // Implementation
}
```

### React Component Guidelines

```typescript
// ✅ Good: Functional component with TypeScript
interface ProductFormProps {
  product?: Product
  onSubmit: (data: Product) => Promise<void>
  onCancel: () => void
}

export function ProductForm({ product, onSubmit, onCancel }: ProductFormProps) {
  // Implementation
}

// ❌ Bad: No types, unclear props
export function ProductForm(props) {
  // Implementation
}
```

### Service Layer Guidelines

```typescript
// ✅ Good: Service with proper error handling
export class ProductService extends BaseService<Product> {
  async createProduct(data: CreateProductInput): Promise<Product> {
    try {
      // Validate input
      const validated = await this.validate(data)
      
      // Business logic
      const product = await this.create(validated)
      
      // Audit log
      await this.auditLog('product.create', product.id)
      
      return product
    } catch (error) {
      throw new ServiceError('Failed to create product', error)
    }
  }
}

// ❌ Bad: No error handling, no validation
export class ProductService {
  async createProduct(data) {
    return await this.create(data)
  }
}
```

### File Organization

```
feature-module/
├── components/           # React components
│   ├── FeatureList.tsx
│   ├── FeatureForm.tsx
│   └── FeatureDetail.tsx
├── hooks/               # Custom hooks
│   └── useFeature.ts
├── services/            # Business logic
│   └── feature.ts
├── types/               # TypeScript types
│   └── feature.ts
└── __tests__/          # Tests
    ├── FeatureList.test.tsx
    └── feature.test.ts
```

## Commit Guidelines

### Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- **feat**: New feature
- **fix**: Bug fix
- **docs**: Documentation changes
- **style**: Code style changes (formatting, etc.)
- **refactor**: Code refactoring
- **perf**: Performance improvements
- **test**: Adding or updating tests
- **chore**: Maintenance tasks
- **ci**: CI/CD changes

### Examples

```bash
# Feature
git commit -m "feat(inventory): add batch tracking support"

# Bug fix
git commit -m "fix(sales): correct tax calculation for international orders"

# Documentation
git commit -m "docs(api): update authentication guide"

# Breaking change
git commit -m "feat(auth)!: migrate to new authentication system

BREAKING CHANGE: Old authentication tokens are no longer valid.
Users must re-authenticate after this update."
```

### Commit Best Practices

1. **Atomic Commits**: One logical change per commit
2. **Clear Messages**: Describe what and why, not how
3. **Present Tense**: "Add feature" not "Added feature"
4. **Imperative Mood**: "Fix bug" not "Fixes bug"
5. **Reference Issues**: Include issue numbers when applicable

## Pull Request Process

### Before Submitting

- [ ] Code follows style guidelines
- [ ] All tests pass
- [ ] New tests added for new features
- [ ] Documentation updated
- [ ] No console.log or debug code
- [ ] No commented-out code
- [ ] Branch is up to date with main

### PR Title Format

Follow the same format as commit messages:

```
feat(inventory): add batch tracking support
```

### PR Description Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Related Issues
Closes #123

## Changes Made
- Added batch tracking to inventory module
- Updated product form to include batch fields
- Added database migration for batch_tracking table

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests added/updated
- [ ] Manual testing completed

## Screenshots (if applicable)
[Add screenshots here]

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex code
- [ ] Documentation updated
- [ ] No new warnings generated
- [ ] Tests pass locally
```

### Review Process

1. **Automated Checks**: CI/CD pipeline runs automatically
2. **Code Review**: At least one maintainer must approve
3. **Testing**: QA team may test for major features
4. **Approval**: Maintainer approves and merges

### Addressing Review Comments

```bash
# Make requested changes
git add .
git commit -m "refactor: address review comments"
git push origin feature/your-feature-name
```

## Testing Requirements

### Unit Tests

Required for:
- Service layer functions
- Utility functions
- Complex business logic
- Data transformations

```typescript
// Example unit test
describe('ProductService', () => {
  it('should create product with valid data', async () => {
    const service = new ProductService(mockSupabase)
    const product = await service.createProduct(validProductData)
    expect(product).toHaveProperty('id')
    expect(product.name).toBe(validProductData.name)
  })
})
```

### Integration Tests

Required for:
- API endpoints
- Database operations
- Authentication flows
- Multi-step workflows

```typescript
// Example integration test
describe('Product API', () => {
  it('should create product via API', async () => {
    const response = await fetch('/api/v1/products', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(productData)
    })
    expect(response.status).toBe(201)
  })
})
```

### Component Tests

Required for:
- User interactions
- Form submissions
- Conditional rendering
- Error states

```typescript
// Example component test
describe('ProductForm', () => {
  it('should submit form with valid data', async () => {
    const onSubmit = jest.fn()
    render(<ProductForm onSubmit={onSubmit} />)
    
    fireEvent.change(screen.getByLabelText('Product Name'), {
      target: { value: 'Test Product' }
    })
    fireEvent.click(screen.getByText('Submit'))
    
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled()
    })
  })
})
```

### Test Coverage

- **Minimum**: 70% code coverage
- **Target**: 80% code coverage
- **Critical Paths**: 100% coverage

## Documentation

### Code Documentation

```typescript
/**
 * Creates a new product in the system
 * 
 * @param data - Product creation data
 * @param options - Optional configuration
 * @returns Created product with generated ID
 * @throws {ValidationError} If product data is invalid
 * @throws {DuplicateError} If SKU already exists
 * 
 * @example
 * ```typescript
 * const product = await productService.createProduct({
 *   name: 'Widget',
 *   sku: 'WDG-001',
 *   price: 99.99
 * })
 * ```
 */
async createProduct(
  data: CreateProductInput,
  options?: CreateOptions
): Promise<Product> {
  // Implementation
}
```

### README Updates

Update relevant README files when:
- Adding new features
- Changing configuration
- Modifying setup process
- Adding dependencies

### API Documentation

Update OpenAPI spec (`docs/openapi.yaml`) when:
- Adding new endpoints
- Changing request/response formats
- Modifying authentication
- Adding query parameters

## Review Process

### What Reviewers Look For

1. **Correctness**: Does it work as intended?
2. **Code Quality**: Is it clean and maintainable?
3. **Performance**: Are there any performance concerns?
4. **Security**: Are there any security vulnerabilities?
5. **Testing**: Is it adequately tested?
6. **Documentation**: Is it properly documented?

### Response Time

- **Initial Review**: Within 2 business days
- **Follow-up Reviews**: Within 1 business day
- **Urgent Fixes**: Within 4 hours

### Merge Criteria

Pull requests are merged when:
- All automated checks pass
- At least one maintainer approves
- All review comments are addressed
- Documentation is updated
- Tests are passing

## Getting Help

### Resources

- **Documentation**: Check existing docs first
- **Issues**: Search existing issues
- **Discussions**: Use GitHub Discussions for questions
- **Slack**: Join our developer Slack channel

### Asking Questions

When asking for help:
1. Search existing resources first
2. Provide context and details
3. Include error messages
4. Share relevant code snippets
5. Describe what you've tried

### Mentorship

New contributors can request mentorship:
- Tag issues with `good-first-issue`
- Request a mentor in discussions
- Attend office hours (schedule TBD)

## Recognition

Contributors are recognized through:
- **Contributors List**: Added to CONTRIBUTORS.md
- **Release Notes**: Mentioned in release notes
- **Badges**: GitHub contributor badges
- **Swag**: Stickers and t-shirts for significant contributions

## License

By contributing, you agree that your contributions will be licensed under the same license as the project.

## Questions?

If you have questions about contributing, please:
- Open a discussion on GitHub
- Email: developers@dukaon.com
- Join our Slack channel

Thank you for contributing to DukaaOn ERP! 🎉
