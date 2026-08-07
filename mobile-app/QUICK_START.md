# Quick Start Guide - ERP Mobile App

Get up and running with the ERP Mobile App in 5 minutes.

## Prerequisites

- Node.js 18+ installed
- npm or yarn installed
- Expo CLI installed globally

## Installation

```bash
# 1. Navigate to mobile app directory
cd mobile-app

# 2. Install dependencies
npm install

# 3. Start development server
npm start
```

## Run on Device

### Option 1: Physical Device (Easiest)

1. Install **Expo Go** app on your phone:
   - [Android - Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent)
   - [iOS - App Store](https://apps.apple.com/app/expo-go/id982107779)

2. Scan the QR code shown in terminal

### Option 2: Android Emulator

```bash
npm run android
```

### Option 3: iOS Simulator (macOS only)

```bash
npm run ios
```

## First Time Setup

When you first launch the app:

1. ✅ Database will initialize automatically
2. ✅ Sync service will start
3. ✅ You'll see the splash screen
4. ✅ Main screen will load

## Project Structure

```
mobile-app/
├── src/
│   ├── database/       # SQLite database
│   ├── services/       # API & Sync services
│   ├── screens/        # App screens (coming soon)
│   └── components/     # Reusable components (coming soon)
├── App.tsx             # Main entry point
└── package.json        # Dependencies
```

## Key Features

### Offline-First
- All data stored locally in SQLite
- Works without internet connection
- Automatic sync when online

### Database
- 11 tables for complete offline functionality
- Products, customers, orders, visits, photos
- Sync queue for pending operations

### Sync Service
- Automatic background sync
- Retry logic for failed syncs
- Master data download

## Common Commands

```bash
# Start development server
npm start

# Run on Android
npm run android

# Run on iOS
npm run ios

# Run tests
npm test

# Run linter
npm run lint

# Clear cache
npm start -- --clear
```

## Troubleshooting

### App won't start?

```bash
# Clear cache and reinstall
rm -rf node_modules
npm install
npm start -- --clear
```

### Database errors?

Check console for specific error messages. Database initializes automatically on first launch.

### Can't connect to API?

Update API URL in `src/services/apiClient.ts`:
```typescript
this.baseURL = 'http://your-api-url.com';
```

## Next Steps

1. ✅ App is running
2. ✅ Database initialized
3. ✅ Ready for feature development

Proceed to Task 14.2 to implement sales order entry.

## Need Help?

- Check `README.md` for detailed documentation
- Review `SETUP_GUIDE.md` for complete setup instructions
- Check console logs for errors
- Contact development team

## Development Workflow

1. Make changes in `src/` directory
2. App hot-reloads automatically
3. Check console for errors
4. Test on device/emulator

## Building for Production

```bash
# Android APK
expo build:android

# iOS IPA
expo build:ios
```

---

**Status**: ✅ Task 14.1 Complete - Mobile app project set up successfully!

**Next**: Task 14.2 - Implement sales order entry
