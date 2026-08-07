# ERP Mobile App

Mobile application for field sales representatives and delivery personnel with offline-first architecture.

## Features

- **Offline-First Architecture**: Work seamlessly without internet connection
- **Local SQLite Database**: All data stored locally for instant access
- **Automatic Sync**: Syncs with server when connection is available
- **GPS Tracking**: Check-in/check-out with location tracking
- **Photo Capture**: Capture customer, shop, and product photos
- **Order Management**: Create and manage orders offline
- **Customer-Specific Pricing**: Apply customer-specific prices and schemes

## Technology Stack

- **Framework**: React Native with Expo
- **Database**: SQLite (expo-sqlite)
- **State Management**: Zustand
- **UI Library**: React Native Paper
- **Navigation**: React Navigation
- **Forms**: React Hook Form + Zod
- **HTTP Client**: Axios

## Project Structure

```
mobile-app/
├── src/
│   ├── database/
│   │   ├── schema.ts          # Database schema definitions
│   │   └── database.ts        # Database manager
│   ├── services/
│   │   ├── apiClient.ts       # API client for server communication
│   │   └── syncService.ts     # Offline sync service
│   ├── screens/               # App screens (to be added)
│   ├── components/            # Reusable components (to be added)
│   ├── navigation/            # Navigation configuration (to be added)
│   └── stores/                # State management (to be added)
├── assets/                    # Images, fonts, etc.
├── App.tsx                    # Main app component
├── app.json                   # Expo configuration
├── package.json               # Dependencies
└── tsconfig.json              # TypeScript configuration
```

## Database Schema

The app uses SQLite with the following main tables:

- **products**: Product catalog with pricing tiers
- **customers**: Customer information with GPS coordinates
- **orders**: Sales orders with sync status
- **order_items**: Order line items
- **visits**: Customer visit logs with GPS tracking
- **photos**: Photos captured during visits/orders
- **sync_queue**: Queue for pending server syncs
- **price_lists**: Customer-specific price lists
- **schemes**: Promotional schemes and discounts

## Offline-First Architecture

### How It Works

1. **Master Data Download**: On first launch, download products, customers, price lists, and schemes
2. **Local Operations**: All CRUD operations work on local SQLite database
3. **Sync Queue**: Changes are added to sync queue automatically
4. **Background Sync**: When online, sync queue items are uploaded to server
5. **Conflict Resolution**: Server responses update local data

### Sync Process

```typescript
// Add to sync queue
await syncService.addToSyncQueue('order', orderId, 'create', orderData);

// Sync all pending items
const result = await syncService.syncAll();

// Download latest master data
await syncService.downloadMasterData();
```

## Setup Instructions

### Prerequisites

- Node.js 18+ and npm
- Expo CLI: `npm install -g expo-cli`
- For Android: Android Studio with Android SDK
- For iOS: Xcode (macOS only)

### Installation

1. Install dependencies:
```bash
cd mobile-app
npm install
```

2. Start development server:
```bash
npm start
```

3. Run on device/emulator:
```bash
# Android
npm run android

# iOS (macOS only)
npm run ios
```

### Configuration

1. Update API base URL in `src/services/apiClient.ts`:
```typescript
this.baseURL = 'https://your-api-domain.com';
```

2. Configure app name and bundle ID in `app.json`

## Development

### Adding New Screens

1. Create screen component in `src/screens/`
2. Add navigation route in `src/navigation/`
3. Update navigation types

### Adding New Database Tables

1. Update schema in `src/database/schema.ts`
2. Add migration SQL to `CREATE_TABLES_SQL`
3. Update TypeScript interfaces

### Testing

```bash
# Run tests
npm test

# Run linter
npm run lint
```

## API Endpoints

The mobile app communicates with the following backend endpoints:

- `POST /api/auth/login` - User authentication
- `GET /api/mobile/products` - Download product catalog
- `GET /api/mobile/customers` - Download customer list
- `GET /api/mobile/price-lists` - Download price lists
- `GET /api/mobile/schemes` - Download schemes
- `POST /api/mobile/orders` - Upload new orders
- `POST /api/mobile/visits` - Upload visit logs
- `POST /api/mobile/photos` - Upload photos

## Security

- All API requests include JWT authentication token
- Sensitive data encrypted at rest
- HTTPS required for all server communication
- Session timeout after 30 minutes of inactivity

## Performance

- Database queries optimized with indexes
- Images compressed before upload
- Lazy loading for large lists
- Background sync to avoid blocking UI

## Troubleshooting

### Database Issues

```typescript
// Clear all data and reset
await database.clearAllData();

// Check database stats
const stats = await database.getStats();
console.log(stats);
```

### Sync Issues

```typescript
// Check sync status
const status = await syncService.getSyncStatus();
console.log(status);

// Force sync
await syncService.syncAll();
```

## Next Steps

The following features will be implemented in subsequent tasks:

- [ ] Sales order entry UI (Task 14.2)
- [ ] GPS check-in/check-out (Task 14.3)
- [ ] Photo capture functionality (Task 14.4)
- [ ] Delivery app features (Task 14.6-14.8)
- [ ] Sales representative dashboard (Task 14.9)
- [ ] Manager dashboard (Task 14.10)

## License

Proprietary - All rights reserved

## Support

For issues or questions, contact the development team.
