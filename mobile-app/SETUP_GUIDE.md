# Mobile App Setup Guide

This guide will help you set up the ERP Mobile App development environment.

## Prerequisites

Before you begin, ensure you have the following installed:

### Required Software

1. **Node.js** (v18 or higher)
   - Download from: https://nodejs.org/
   - Verify installation: `node --version`

2. **npm** or **yarn**
   - Comes with Node.js
   - Verify: `npm --version`

3. **Expo CLI**
   ```bash
   npm install -g expo-cli
   ```

4. **Git**
   - Download from: https://git-scm.com/

### For Android Development

1. **Android Studio**
   - Download from: https://developer.android.com/studio
   - Install Android SDK (API 33 or higher)
   - Set up Android emulator or connect physical device

2. **Environment Variables**
   ```bash
   # Add to ~/.bashrc or ~/.zshrc
   export ANDROID_HOME=$HOME/Android/Sdk
   export PATH=$PATH:$ANDROID_HOME/emulator
   export PATH=$PATH:$ANDROID_HOME/tools
   export PATH=$PATH:$ANDROID_HOME/tools/bin
   export PATH=$PATH:$ANDROID_HOME/platform-tools
   ```

### For iOS Development (macOS only)

1. **Xcode** (v14 or higher)
   - Download from Mac App Store
   - Install Command Line Tools: `xcode-select --install`

2. **CocoaPods**
   ```bash
   sudo gem install cocoapods
   ```

## Installation Steps

### 1. Clone the Repository

```bash
git clone <repository-url>
cd mobile-app
```

### 2. Install Dependencies

```bash
npm install
```

This will install all required packages including:
- React Native and Expo
- Navigation libraries
- Database (SQLite)
- UI components (React Native Paper)
- And more...

### 3. Configure Environment

Create a `.env` file in the mobile-app directory:

```bash
# API Configuration
API_BASE_URL=http://localhost:3000

# App Configuration
APP_NAME=ERP Mobile
APP_VERSION=1.0.0

# Feature Flags
ENABLE_OFFLINE_MODE=true
ENABLE_GPS_TRACKING=true
ENABLE_PHOTO_CAPTURE=true
```

### 4. Start Development Server

```bash
npm start
```

This will start the Expo development server and show a QR code.

### 5. Run on Device/Emulator

#### Option A: Physical Device

1. Install **Expo Go** app from:
   - Android: Google Play Store
   - iOS: Apple App Store

2. Scan the QR code from the terminal

#### Option B: Android Emulator

```bash
npm run android
```

#### Option C: iOS Simulator (macOS only)

```bash
npm run ios
```

## Verification

After successful setup, you should see:

1. ✅ App launches without errors
2. ✅ Database initializes successfully
3. ✅ Splash screen appears
4. ✅ Main screen loads

Check the console for:
```
Database initialized successfully
Master data sync status: ...
```

## Common Issues and Solutions

### Issue: "Command not found: expo"

**Solution:**
```bash
npm install -g expo-cli
```

### Issue: "Android SDK not found"

**Solution:**
1. Install Android Studio
2. Set ANDROID_HOME environment variable
3. Restart terminal

### Issue: "Unable to resolve module"

**Solution:**
```bash
# Clear cache and reinstall
rm -rf node_modules
npm install
npm start -- --clear
```

### Issue: "Database initialization failed"

**Solution:**
1. Check if expo-sqlite is installed
2. Clear app data and restart
3. Check console for specific error

### Issue: "Network request failed"

**Solution:**
1. Check API_BASE_URL in .env
2. Ensure backend server is running
3. Check network connectivity

## Development Workflow

### 1. Making Changes

- Edit files in `src/` directory
- Changes will hot-reload automatically
- Check console for errors

### 2. Testing

```bash
# Run unit tests
npm test

# Run linter
npm run lint
```

### 3. Debugging

- Use React Native Debugger
- Enable Debug JS Remotely in Expo menu
- Use console.log() for quick debugging

### 4. Building for Production

```bash
# Build Android APK
expo build:android

# Build iOS IPA
expo build:ios
```

## Database Management

### View Database

```bash
# Install SQLite browser
# macOS
brew install --cask db-browser-for-sqlite

# Windows
# Download from: https://sqlitebrowser.org/
```

### Reset Database

```typescript
// In app code
import { database } from './src/database/database';
await database.clearAllData();
```

## API Integration

### Configure Backend URL

Set `expo.extra.apiBaseUrl` in `app.json` (or per EAS build profile) to the web console's
origin, e.g. `"https://erp.example.com"`. In development an empty value falls back to
`http://localhost:3000`. A release build with no (or a non-HTTPS) value shows a
configuration error at startup instead of calling a placeholder host.

### Sign-in

Sellers sign in with their registered mobile number and an SMS OTP (there is no
email/password). The app calls `POST /api/auth/otp/send` and `POST /api/auth/otp/verify`,
stores the access/refresh tokens in expo-secure-store, and refreshes through
`POST /api/auth/refresh` when a request returns 401.

```typescript
import { apiClient } from './src/services/apiClient';

await apiClient.requestOtp('+919876543210');
const user = await apiClient.verifyOtp('+919876543210', '123456');
```

## Performance Optimization

### Enable Hermes Engine

In `app.json`:
```json
{
  "expo": {
    "jsEngine": "hermes"
  }
}
```

### Optimize Images

```bash
# Install image optimization tool
npm install -g sharp-cli

# Optimize images
sharp -i assets/images/*.png -o assets/images/optimized/
```

## Security Best Practices

1. **Never commit sensitive data**
   - Add `.env` to `.gitignore`
   - Use environment variables

2. **Secure API communication**
   - Always use HTTPS in production
   - Implement token refresh

3. **Protect local data**
   - Encrypt sensitive data
   - Clear data on logout

## Next Steps

After successful setup:

1. ✅ Familiarize yourself with project structure
2. ✅ Review database schema
3. ✅ Test offline functionality
4. ✅ Explore sync mechanism
5. ✅ Start implementing features (Task 14.2+)

## Resources

- [Expo Documentation](https://docs.expo.dev/)
- [React Native Documentation](https://reactnative.dev/)
- [React Navigation](https://reactnavigation.org/)
- [React Native Paper](https://callstack.github.io/react-native-paper/)
- [SQLite Documentation](https://www.sqlite.org/docs.html)

## Support

For issues or questions:
- Check the troubleshooting section above
- Review console logs for errors
- Contact the development team

## License

Proprietary - All rights reserved
