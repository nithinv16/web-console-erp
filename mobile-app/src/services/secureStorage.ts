/**
 * Secure key/value storage for credentials (bearer token, cached user profile).
 *
 * Uses expo-secure-store (iOS Keychain / Android Keystore-backed). AsyncStorage is plain
 * unencrypted storage readable from device backups and by anything with file access, so it
 * must not hold the bearer token.
 *
 * If expo-secure-store is not installed/linked yet (e.g. before `npm install` in a dev
 * checkout), falls back to AsyncStorage with a warning so the app still runs.
 * Values written by older builds to AsyncStorage are migrated on first read.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

type SecureStoreModule = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

let secureStore: SecureStoreModule | null = null;
try {
  // Optional native module: a plain require so the app still runs where it is absent.
  // eslint-disable-next-line
  secureStore = require('expo-secure-store') as SecureStoreModule;
  if (typeof secureStore?.getItemAsync !== 'function') secureStore = null;
} catch {
  secureStore = null;
}
if (!secureStore) {
  console.warn(
    '[secureStorage] expo-secure-store is unavailable; falling back to AsyncStorage. ' +
      'Install expo-secure-store before shipping a build.'
  );
}

export const isSecureStorageAvailable = (): boolean => secureStore !== null;

export async function getSecureItem(key: string): Promise<string | null> {
  if (!secureStore) return AsyncStorage.getItem(key);

  const value = await secureStore.getItemAsync(key);
  if (value !== null) return value;

  // One-time migration of values stored in AsyncStorage by older builds.
  const legacy = await AsyncStorage.getItem(key);
  if (legacy !== null) {
    await secureStore.setItemAsync(key, legacy);
    await AsyncStorage.removeItem(key);
  }
  return legacy;
}

export async function setSecureItem(key: string, value: string): Promise<void> {
  if (!secureStore) {
    await AsyncStorage.setItem(key, value);
    return;
  }
  await secureStore.setItemAsync(key, value);
  // Make sure no plaintext copy from an older build survives.
  await AsyncStorage.removeItem(key);
}

export async function removeSecureItem(key: string): Promise<void> {
  if (secureStore) await secureStore.deleteItemAsync(key);
  await AsyncStorage.removeItem(key);
}
