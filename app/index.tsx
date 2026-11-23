import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAdminStore } from '../src/store/adminStore';
import { Colors } from '../src/theme/colors';
import { CompanyLogo } from '../src/components/CompanyLogo';

/**
 * Screen 0.1 - Initial Admin Splash Screen
 * Displays the Packer Solutions Company Logo, validates the 24-hour Admin Session,
 * and routes to /(tabs)/orders or /login.
 */
export default function SplashScreen() {
  const router = useRouter();
  const initializeAndValidateSession = useAdminStore(
    state => state.initializeAndValidateSession
  );
  const sessionStatusMessage = useAdminStore(
    state => state.sessionStatusMessage
  );

  const scaleAnim = useRef(new Animated.Value(0.86)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 40,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();

    let isMounted = true;
    const boot = async () => {
      const hasValidSession = await initializeAndValidateSession();
      setTimeout(() => {
        if (!isMounted) return;
        if (hasValidSession) {
          router.replace('/(tabs)/orders');
        } else {
          router.replace('/login');
        }
      }, 1100);
    };

    boot();
    return () => {
      isMounted = false;
    };
  }, [initializeAndValidateSession, opacityAnim, router, scaleAnim]);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.glowCircleTop} />
      <View style={styles.glowCircleBottom} />

      <Animated.View
        style={[
          styles.centerContent,
          { opacity: opacityAnim, transform: [{ scale: scaleAnim }] },
        ]}
      >
        <CompanyLogo size={118} elevated style={styles.logoSpacing} />

        <View style={styles.brandBadge}>
          <Text style={styles.brandBadgeText}>ADMIN CONTROL PORTAL</Text>
        </View>

        <Text style={styles.brandTitle}>PackerSolutions</Text>
        <Text style={styles.brandTagline}>Effortless Moves, Perfect Homes</Text>
        <Text style={styles.brandSubtitle}>
          Order Dispatch • Partner Onboarding • Wallet Ledger • Role RBAC
        </Text>
      </Animated.View>

      <View style={styles.footer}>
        <View style={styles.loaderBox}>
          <ActivityIndicator size="small" color={Colors.amberGold} />
          <Text style={styles.statusText}>{sessionStatusMessage}</Text>
        </View>
        <Text style={styles.versionText}>
          Enterprise Admin Build • v2.43.0 • Google Sheets Cloud Sync
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.navyDeep,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 56,
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  glowCircleTop: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(37, 99, 235, 0.18)',
  },
  glowCircleBottom: {
    position: 'absolute',
    bottom: -140,
    left: -90,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoSpacing: {
    marginBottom: 20,
  },
  brandBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 12,
  },
  brandBadgeText: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  brandTitle: {
    fontSize: 32,
    fontWeight: '900',
    color: Colors.white,
    letterSpacing: -0.6,
  },
  brandTagline: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.amberGold,
    marginTop: 4,
  },
  brandSubtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    gap: 14,
  },
  loaderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  versionText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
});
