# Developer Quick Reference

Quick reference guide for common development tasks and commands.

## Essential Commands

### Development

```bash
npm run dev              # Start development server (http://localhost:3000)
npm run build           # Build for production
npm start               # Start production server
```

### Testing

```bash
npm test                # Run all tests
npm run test:watch      # Run tests in watch mode
npm run test:coverage   # Run tests with coverage report
npm run test:integration # Run integration tests
```

### Code Quality

```bash
npm run lint            # Check for linting errors
npm run lint:fix        # Fix auto-fixable linting errors
npm run format          # Format code with Prettier
npm run type-check      # Run TypeScript type checking
npm run validate        # Run all checks (lint + type-check + test)
```

### Database

```bash
npm run db:migrate      # Run database migrations
npm run db:seed         # Seed database with initial data
npm run db:reset        # Reset database (caution!)
```

## Project Structure Quick Map

```
app/                    → Pages and API routes
components/             → React components
lib/services/          → Business logic
lib/utils/             → Utility functions
types/                 → TypeScript types
sql/                   → Database migrations
docs/                  → Documentation
```

## Common File Patterns

### Create a Page

```typescript
// app/module/page-name/page.tsx
export default function PageName() {
  return <div>Content</div>
}
```

### Create a Component

```typescript
// components/module/ComponentName.tsx
interface ComponentNameProps {
  title: string
}

export function ComponentName({ title }: ComponentNameProps) {
  return <div>{title}</div>
}
```

### Create a Service

```typescript
// lib/services/service-name.ts
import { BaseService } from './base'

export class ServiceName extends BaseService<Type> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'table_name')
  }
}
```

### Create an API Route

```typescript
// app/api/v1/endpoint/route.ts
export async function GET(request: NextRequest) {
  return NextResponse.json({ data: 'result' })
}
```

## Git Workflow

```bash
# Start new feature
git checkout main
git pull origin main
git checkout -b feature/feature-name

# Make changes and commit
git add .
git commit -m "feat(module): description"

# Push and create PR
git push origin feature/feature-name
```

## Commit Message Format

```
<type>(<scope>): <subject>

Types: feat, fix, docs, style, refactor, test, chore
Scope: module name (inventory, sales, etc.)
Subject: brief description

Example: feat(inventory): add batch tracking support
```

## Environment Variables

```bash
# Required
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_APP_URL=

# Optional
SENTRY_DSN=
SMTP_HOST=
RAZORPAY_KEY_ID=
```

## Common Imports

```typescript
// React
import { useState, useEffect } from 'react'

// Next.js
import { useRouter } from 'next/navigation'
import Link from 'next/link'

// Material-UI
import { Box, Button, TextField } from '@mui/material'

// Services
import { ProductService } from '@/lib/services/product'

// Contexts
import { useAuth } from '@/contexts/AuthContext'

// Types
import type { Product } from '@/types/erp'
```

## Debugging

```bash
# Check logs
npm run dev  # Watch console output

# Debug in VS Code
# Add breakpoint → Press F5

# Check database
# Open Supabase Dashboard → SQL Editor

# Test API
curl http://localhost:3000/api/v1/products
```

## Troubleshooting

```bash
# Port in use
lsof -i :3000  # Find process
kill -9 <PID>  # Kill process

# Module errors
rm -rf node_modules .next
npm install

# Type errors
rm tsconfig.tsbuildinfo
npm run type-check

# Build errors
npm run clean
npm run build
```

## Testing Patterns

```typescript
// Unit test
describe('ServiceName', () => {
  it('should do something', async () => {
    const result = await service.method()
    expect(result).toBeDefined()
  })
})

// Component test
describe('ComponentName', () => {
  it('should render', () => {
    render(<ComponentName title="Test" />)
    expect(screen.getByText('Test')).toBeInTheDocument()
  })
})
```

## Database Queries

```typescript
// Select
const { data, error } = await supabase
  .from('table')
  .select('*')
  .eq('id', id)

// Insert
const { data, error } = await supabase
  .from('table')
  .insert({ name: 'value' })

// Update
const { data, error } = await supabase
  .from('table')
  .update({ name: 'new value' })
  .eq('id', id)

// Delete
const { data, error } = await supabase
  .from('table')
  .delete()
  .eq('id', id)
```

## Useful Shortcuts

### VS Code

- `Cmd/Ctrl + P` - Quick file open
- `Cmd/Ctrl + Shift + P` - Command palette
- `Cmd/Ctrl + B` - Toggle sidebar
- `Cmd/Ctrl + /` - Toggle comment
- `Alt + Up/Down` - Move line up/down
- `Cmd/Ctrl + D` - Select next occurrence

### Terminal

- `Ctrl + C` - Stop process
- `Ctrl + L` - Clear terminal
- `Ctrl + R` - Search history
- `Tab` - Auto-complete

## Performance Tips

```typescript
// Use dynamic imports
const Component = dynamic(() => import('./Component'))

// Memoize expensive calculations
const value = useMemo(() => expensiveCalc(), [deps])

// Memoize callbacks
const callback = useCallback(() => {}, [deps])

// Use pagination
const { data } = await supabase
  .from('table')
  .select('*')
  .range(0, 19)  // First 20 items
```

## Security Checklist

- [ ] Environment variables not in code
- [ ] API keys in .env.local
- [ ] RLS policies enabled
- [ ] Input validation
- [ ] Error messages don't leak info
- [ ] HTTPS in production
- [ ] Dependencies updated

## Resources

- [Full Documentation](./README.md)
- [Architecture](./architecture.md)
- [Code Style](./code-style-guide.md)
- [Contribution Guide](./contribution-guidelines.md)
- [Deployment](./deployment-guide.md)

## Getting Help

- **Docs**: Check documentation first
- **Issues**: Search GitHub issues
- **Discussions**: Ask in GitHub Discussions
- **Slack**: #developers channel
- **Email**: developers@dukaon.com

---

**Tip**: Bookmark this page for quick access to common commands and patterns!
