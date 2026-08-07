# Getting Started

This guide will help you set up your development environment and start contributing to the DukaaOn ERP System.

## Table of Contents

1. [System Requirements](#system-requirements)
2. [Installation](#installation)
3. [Project Structure](#project-structure)
4. [Running the Application](#running-the-application)
5. [Development Workflow](#development-workflow)
6. [Common Tasks](#common-tasks)
7. [Troubleshooting](#troubleshooting)

## System Requirements

### Hardware Requirements

- **CPU**: 2+ cores recommended
- **RAM**: 8GB minimum, 16GB recommended
- **Storage**: 10GB free space

### Software Requirements

- **Operating System**: Windows 10+, macOS 10.15+, or Linux
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- **Git**: v2.30.0 or higher
- **Code Editor**: VS Code recommended

### Optional Tools

- **Docker**: For containerized development
- **PostgreSQL**: For local database (optional, can use Supabase)
- **Postman**: For API testing

## Installation

### 1. Install Node.js and npm

#### Windows

Download and install from [nodejs.org](https://nodejs.org/)

```bash
# Verify installation
node --version
npm --version
```

#### macOS

```bash
# Using Homebrew
brew install node

# Verify installation
node --version
npm --version
```

#### Linux

```bash
# Using nvm (recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 18
nvm use 18

# Verify installation
node --version
npm --version
```

### 2. Install Git

#### Windows

Download from [git-scm.com](https://git-scm.com/)

#### macOS

```bash
brew install git
```

#### Linux

```bash
sudo apt-get install git  # Debian/Ubuntu
sudo yum install git      # CentOS/RHEL
```

### 3. Clone the Repository

```bash
# Clone via HTTPS
git clone https://github.com/your-org/dukaon-erp.git

# Or via SSH (if configured)
git clone git@github.com:your-org/dukaon-erp.git

# Navigate to project directory
cd dukaon-erp
```

### 4. Install Dependencies

```bash
# Install all dependencies
npm install

# This will install:
# - Next.js and React
# - Material-UI components
# - Supabase client
# - Development tools
# - Testing libraries
```

### 5. Set Up Environment Variables

```bash
# Copy example environment file
cp .env.local.example .env.local

# Edit .env.local with your credentials
# Use your preferred editor (nano, vim, VS Code, etc.)
nano .env.local
```

Required environment variables:

```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here

# Application Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 6. Set Up Supabase

#### Option A: Use Supabase Cloud (Recommended for beginners)

1. Go to [supabase.com](https://supabase.com)
2. Sign up for a free account
3. Create a new project
4. Copy the project URL and anon key to `.env.local`
5. Run database migrations (see below)

#### Option B: Use Local Supabase (Advanced)

```bash
# Install Supabase CLI
npm install -g supabase

# Initialize Supabase
supabase init

# Start local Supabase
supabase start

# This will start:
# - PostgreSQL database
# - Supabase Studio (GUI)
# - API server
```

### 7. Run Database Migrations

```bash
# If using Supabase Cloud
# 1. Open Supabase Dashboard
# 2. Go to SQL Editor
# 3. Run migrations from sql/ directory in order

# If using local Supabase
supabase db push
```

### 8. Seed Initial Data (Optional)

```bash
# Run seed script
npm run db:seed

# This creates:
# - Default roles
# - System settings
# - Sample data (optional)
```

## Project Structure

```
dukaon-erp/
├── app/                      # Next.js app directory
│   ├── api/                 # API routes
│   │   └── v1/             # API version 1
│   ├── [locale]/           # Internationalized routes
│   ├── dashboard/          # Dashboard pages
│   ├── inventory/          # Inventory module
│   ├── sales/              # Sales module
│   ├── finance/            # Finance module
│   └── ...                 # Other modules
│
├── components/              # React components
│   ├── common/             # Shared components
│   │   ├── Button.tsx
│   │   ├── DataTable.tsx
│   │   └── ...
│   ├── layout/             # Layout components
│   └── [module]/           # Module-specific components
│
├── contexts/               # React contexts
│   ├── AuthContext.tsx    # Authentication state
│   └── ...
│
├── hooks/                  # Custom React hooks
│   ├── usePermissions.ts
│   ├── useCache.ts
│   └── ...
│
├── lib/                    # Core libraries
│   ├── api/               # API client
│   ├── middleware/        # Middleware functions
│   ├── services/          # Business logic
│   │   ├── base.ts       # Base service class
│   │   ├── product.ts    # Product service
│   │   └── ...
│   └── utils/             # Utility functions
│
├── messages/               # i18n translations
│   ├── en.json
│   ├── es.json
│   └── ...
│
├── public/                 # Static assets
│   ├── icons/
│   ├── images/
│   └── manifest.json
│
├── sql/                    # Database migrations
│   ├── 01_rbac_and_foundation_migration.sql
│   └── ...
│
├── types/                  # TypeScript types
│   ├── database.ts
│   ├── erp.ts
│   └── ...
│
├── .env.local             # Environment variables (not in git)
├── .env.local.example     # Example environment file
├── next.config.js         # Next.js configuration
├── package.json           # Dependencies
├── tsconfig.json          # TypeScript configuration
└── README.md              # Project README
```

## Running the Application

### Development Mode

```bash
# Start development server
npm run dev

# Server will start at http://localhost:3000
# Hot reload is enabled - changes will reflect automatically
```

### Production Build

```bash
# Build for production
npm run build

# Start production server
npm start

# Server will start at http://localhost:3000
```

### Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run integration tests
npm run test:integration

# Run specific test file
npm test -- product.test.ts
```

### Linting and Formatting

```bash
# Run ESLint
npm run lint

# Fix linting errors
npm run lint:fix

# Format code with Prettier
npm run format

# Type check
npm run type-check
```

## Development Workflow

### 1. Create a Feature Branch

```bash
# Update main branch
git checkout main
git pull origin main

# Create feature branch
git checkout -b feature/your-feature-name
```

### 2. Make Changes

- Write code following the [Code Style Guide](./code-style-guide.md)
- Add tests for new functionality
- Update documentation as needed

### 3. Test Your Changes

```bash
# Run tests
npm test

# Run linting
npm run lint

# Type check
npm run type-check

# Test in browser
npm run dev
```

### 4. Commit Changes

```bash
# Stage changes
git add .

# Commit with descriptive message
git commit -m "feat(inventory): add batch tracking support"

# Follow commit message conventions
# See: contribution-guidelines.md
```

### 5. Push and Create PR

```bash
# Push to your fork
git push origin feature/your-feature-name

# Create Pull Request on GitHub
# Fill out the PR template
```

## Common Tasks

### Adding a New Page

```typescript
// app/inventory/new-page/page.tsx
export default function NewPage() {
  return (
    <div>
      <h1>New Page</h1>
    </div>
  )
}
```

### Creating a New Component

```typescript
// components/inventory/NewComponent.tsx
interface NewComponentProps {
  title: string
  onAction: () => void
}

export function NewComponent({ title, onAction }: NewComponentProps) {
  return (
    <div>
      <h2>{title}</h2>
      <button onClick={onAction}>Action</button>
    </div>
  )
}
```

### Adding a New Service

```typescript
// lib/services/new-service.ts
import { BaseService } from './base'
import type { SupabaseClient } from '@supabase/supabase-js'

export class NewService extends BaseService<YourType> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'your_table_name')
  }

  async customMethod(param: string): Promise<YourType> {
    // Implementation
  }
}
```

### Creating an API Endpoint

```typescript
// app/api/v1/your-endpoint/route.ts
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    // Implementation
    return NextResponse.json({ data: 'result' })
  } catch (error) {
    return NextResponse.json(
      { error: 'Error message' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    // Implementation
    return NextResponse.json({ data: 'result' }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { error: 'Error message' },
      { status: 500 }
    )
  }
}
```

### Adding a Database Migration

```sql
-- sql/your_migration.sql

-- Create table
CREATE TABLE your_table (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_your_table_company ON your_table(company_id);

-- Enable RLS
ALTER TABLE your_table ENABLE ROW LEVEL SECURITY;

-- Create RLS policy
CREATE POLICY "Users can view records in their company"
ON your_table FOR SELECT
USING (company_id IN (
  SELECT company_id FROM user_companies WHERE user_id = auth.uid()
));
```

### Adding Translations

```json
// messages/en.json
{
  "inventory": {
    "products": {
      "title": "Products",
      "add": "Add Product",
      "edit": "Edit Product"
    }
  }
}

// messages/es.json
{
  "inventory": {
    "products": {
      "title": "Productos",
      "add": "Agregar Producto",
      "edit": "Editar Producto"
    }
  }
}
```

## Troubleshooting

### Port Already in Use

```bash
# Find process using port 3000
lsof -i :3000  # macOS/Linux
netstat -ano | findstr :3000  # Windows

# Kill the process
kill -9 <PID>  # macOS/Linux
taskkill /PID <PID> /F  # Windows

# Or use a different port
PORT=3001 npm run dev
```

### Module Not Found Errors

```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install

# Clear Next.js cache
rm -rf .next
npm run dev
```

### Supabase Connection Issues

```bash
# Verify environment variables
echo $NEXT_PUBLIC_SUPABASE_URL
echo $NEXT_PUBLIC_SUPABASE_ANON_KEY

# Test connection
curl https://your-project.supabase.co/rest/v1/

# Check Supabase status
# Visit: https://status.supabase.com
```

### TypeScript Errors

```bash
# Run type check
npm run type-check

# Restart TypeScript server in VS Code
# Cmd+Shift+P -> "TypeScript: Restart TS Server"

# Clear TypeScript cache
rm -rf .next tsconfig.tsbuildinfo
```

### Build Errors

```bash
# Clear all caches
rm -rf .next node_modules package-lock.json
npm install
npm run build

# Check for syntax errors
npm run lint
```

## Next Steps

Now that you have the development environment set up:

1. Read the [Architecture Overview](./architecture.md)
2. Review the [Code Style Guide](./code-style-guide.md)
3. Check out [Contribution Guidelines](./contribution-guidelines.md)
4. Look at existing code examples
5. Pick a "good first issue" from GitHub
6. Join the developer community

## Getting Help

- **Documentation**: Check this guide and other docs
- **GitHub Issues**: Search existing issues
- **Discussions**: Ask questions in GitHub Discussions
- **Slack**: Join #developers channel
- **Email**: developers@dukaon.com

## Useful Commands Reference

```bash
# Development
npm run dev              # Start dev server
npm run build           # Build for production
npm start               # Start production server

# Testing
npm test                # Run tests
npm run test:watch      # Run tests in watch mode
npm run test:coverage   # Run tests with coverage

# Code Quality
npm run lint            # Run ESLint
npm run lint:fix        # Fix linting errors
npm run format          # Format code
npm run type-check      # TypeScript type checking

# Database
npm run db:migrate      # Run migrations
npm run db:seed         # Seed database
npm run db:reset        # Reset database

# Utilities
npm run analyze         # Analyze bundle size
npm run clean           # Clean build artifacts
```

## Resources

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Material-UI Documentation](https://mui.com)
- [Supabase Documentation](https://supabase.com/docs)

Happy coding! 🚀
