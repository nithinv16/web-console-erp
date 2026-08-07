# Developer Documentation

Welcome to the DukaaOn ERP System developer documentation. This comprehensive guide will help you understand the architecture, contribute to the codebase, and deploy the application.

## Table of Contents

1. [Architecture Overview](./architecture.md)
2. [Getting Started](./getting-started.md)
3. [Code Style Guide](./code-style-guide.md)
4. [Database Schema](./database-schema.md)
5. [Contribution Guidelines](./contribution-guidelines.md)
6. [Deployment Guide](./deployment-guide.md)
7. [API Development](./api-development.md)
8. [Testing Guide](./testing-guide.md)
9. [Security Best Practices](./security-practices.md)
10. [Performance Optimization](./performance-optimization.md)

## Quick Links

- [Project Repository](https://github.com/your-org/dukaon-erp)
- [Issue Tracker](https://github.com/your-org/dukaon-erp/issues)
- [API Documentation](../API_DOCUMENTATION.md)
- [User Manual](../user-manual/README.md)
- [Admin Manual](../admin-manual/README.md)

## Technology Stack

### Frontend
- **Framework**: Next.js 14 (App Router)
- **UI Library**: Material-UI (MUI) v5
- **Language**: TypeScript 5.2
- **State Management**: React Context API
- **Form Handling**: React Hook Form
- **Data Visualization**: Recharts
- **Internationalization**: next-intl

### Backend
- **Database**: PostgreSQL 15 (via Supabase)
- **Authentication**: Supabase Auth
- **Storage**: Supabase Storage
- **Real-time**: Supabase Realtime

### Development Tools
- **Package Manager**: npm
- **Linting**: ESLint
- **Testing**: Jest, React Testing Library, Cypress
- **Version Control**: Git

## Project Structure

```
dukaon-erp/
├── app/                    # Next.js app directory (routes)
│   ├── api/               # API routes
│   ├── [locale]/          # Internationalized routes
│   └── ...                # Feature modules
├── components/            # React components
│   ├── common/           # Shared components
│   └── ...               # Feature-specific components
├── contexts/             # React contexts
├── hooks/                # Custom React hooks
├── lib/                  # Core libraries
│   ├── api/             # API client
│   ├── middleware/      # Middleware functions
│   ├── services/        # Business logic services
│   └── utils/           # Utility functions
├── messages/            # i18n translation files
├── public/              # Static assets
├── sql/                 # Database migrations
├── types/               # TypeScript type definitions
├── docs/                # Documentation
└── tests/               # Test files
```

## Getting Help

- **Documentation Issues**: Open an issue with the `documentation` label
- **Bug Reports**: Use the bug report template
- **Feature Requests**: Use the feature request template
- **Questions**: Use GitHub Discussions

## Contributing

We welcome contributions! Please read our [Contribution Guidelines](./contribution-guidelines.md) before submitting pull requests.

## License

This project is proprietary software. All rights reserved.

## Support

For support inquiries, contact: support@dukaon.com
