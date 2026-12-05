import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const STORAGE_KEY_ONBOARDING_SEEN = '@packersolutions_has_seen_onboarding_v1';

export type StartupGateStatus =
  | { status: 'ok' }
  | { status: 'maintenance'; message?: string }
  | { status: 'force_update'; minVersion: string; updateUrl: string }
  | { status: 'offline'; message?: string };

interface RemoteAppConfig {
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  minSupportedVersion?: string;
  androidUpdateUrl?: string;
  iosUpdateUrl?: string;
  updateUrl?: string;
}

const DEFAULT_ANDROID_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.packersolutions.admin';
const DEFAULT_IOS_STORE_URL = 'https://apps.apple.com';

export async function getHasSeenOnboarding(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(STORAGE_KEY_ONBOARDING_SEEN);
    return val === 'true';
  } catch {
    return false;
  }
}

export async function markOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_ONBOARDING_SEEN, 'true');
  } catch {
    // Non-fatal: worst case onboarding is shown again next launch
  }
}

export async function resetOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY_ONBOARDING_SEEN);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Compares two semver strings (e.g. "2.43.0" vs "2.44.0").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): number {
  const partsA = a.split('.').map(n => parseInt(n, 10) || 0);
  const partsB = b.split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length, 3);
  for (let i = 0; i < len; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA < numB) return -1;
    if (numA > numB) return 1;
  }
  return 0;
}

function getDefaultStoreUrl(): string {
  return Platform.OS === 'ios'
    ? DEFAULT_IOS_STORE_URL
    : DEFAULT_ANDROID_STORE_URL;
}

/**
 * Checks remote app config (if EXPO_PUBLIC_APP_CONFIG_URL is set) for
 * maintenance mode, minimum supported version, and connectivity.
 */
export async function checkStartupGate(): Promise<StartupGateStatus> {
  const configUrl = process.env.EXPO_PUBLIC_APP_CONFIG_URL?.trim();
  if (!configUrl) {
    return { status: 'ok' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(configUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!res.ok) {
      if (res.status === 503) {
        return {
          status: 'maintenance',
          message:
            'Our servers are undergoing scheduled maintenance. Please check back shortly.',
        };
      }
      return { status: 'ok' };
    }

    const data = (await res.json()) as RemoteAppConfig;

    if (data.maintenanceMode) {
      return {
        status: 'maintenance',
        message:
          data.maintenanceMessage ||
          'We are currently performing scheduled maintenance to improve your experience.',
      };
    }

    const currentVersion = Constants.expoConfig?.version || '2.43.0';
    if (
      data.minSupportedVersion &&
      compareSemver(currentVersion, data.minSupportedVersion) < 0
    ) {
      const storeUrl =
        (Platform.OS === 'ios' ? data.iosUpdateUrl : data.androidUpdateUrl) ||
        data.updateUrl ||
        getDefaultStoreUrl();

      return {
        status: 'force_update',
        minVersion: data.minSupportedVersion,
        updateUrl: storeUrl,
      };
    }

    return { status: 'ok' };
  } catch (err: any) {
    const isNetworkOrTimeout =
      err?.name === 'AbortError' ||
      err instanceof TypeError ||
      /network|fetch|failed/i.test(String(err?.message || ''));

    if (isNetworkOrTimeout) {
      return {
        status: 'offline',
        message:
          'Unable to reach PackerSolutions servers. Please check your internet connection and try again.',
      };
    }
    return { status: 'ok' };
  } finally {
    clearTimeout(timer);
  }
}
