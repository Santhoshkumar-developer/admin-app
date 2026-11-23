import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAdminStore } from '../src/store/adminStore';
import { Colors, Shadows } from '../src/theme/colors';
import { CompanyLogo } from '../src/components/CompanyLogo';

/**
 * Screen 0.2 - Role-Based Mobile Number Login Screen
 * Features:
 * - Clean 10-digit Mobile Number input & Sign In button
 * - Validates mobile number against registered Users with Roles (Super Admin, Dispatch Manager, Finance Admin, or Partner)
 * - Routes directly based on verified role
 */
export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const signInWithMobile = useAdminStore(state => state.signInWithMobile);

  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    setErrorMsg(null);
    const cleaned = mobile.replace(/\D/g, '');
    if (cleaned.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit registered mobile number.');
      return;
    }

    setLoading(true);
    try {
      const result = await signInWithMobile(cleaned);
      setLoading(false);

      if (result.accountType === 'partner' && result.partnerId) {
        router.replace(`/partners/${result.partnerId}`);
      } else if (result.role === 'Finance Admin') {
        router.replace('/(tabs)/wallet');
      } else {
        router.replace('/(tabs)/orders');
      }
    } catch (err: any) {
      setLoading(false);
      setErrorMsg(err?.message || 'Sign in failed. Please try again.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Brand Hero with Company Logo */}
        <View style={[styles.heroHeader, { paddingTop: topInset + 22 }]}>
          <View style={styles.heroTopRow}>
            <View style={styles.logoTitleCluster}>
              <CompanyLogo size={62} elevated />
              <View>
                <Text style={styles.heroTitle}>PackerSolutions</Text>
                <Text style={styles.heroTagline}>
                  Effortless Moves, Perfect Homes
                </Text>
              </View>
            </View>
            <View style={styles.sessionPolicyBadge}>
              <Ionicons
                name="shield-checkmark"
                size={13}
                color={Colors.emerald}
              />
              <Text style={styles.sessionPolicyText}>Role Auth</Text>
            </View>
          </View>

          <Text style={styles.heroSubtitle}>
            Sign in with your registered mobile number to access your role-based
            workspace
          </Text>
        </View>

        {/* Main Login Card: Only Phone Number Textbox & Sign In Button */}
        <View style={styles.authCard}>
          <View style={styles.cardHeaderBlock}>
            <Text style={styles.cardTitle}>Sign In</Text>
            <Text style={styles.cardSubtitle}>
              Enter your registered 10-digit mobile number for role-based
              access
            </Text>
          </View>

          <Text style={styles.inputLabel}>MOBILE NUMBER</Text>
          <View style={styles.phoneInputWrapper}>
            <View style={styles.countryCodeBox}>
              <Text style={styles.countryCodeText}>🇮🇳 +91</Text>
            </View>
            <TextInput
              style={styles.phoneInput}
              value={mobile}
              onChangeText={txt => {
                setErrorMsg(null);
                setMobile(txt.replace(/\D/g, ''));
              }}
              placeholder="Enter 10-digit mobile number"
              placeholderTextColor={Colors.textMuted}
              keyboardType="phone-pad"
              maxLength={10}
              accessibilityLabel="Registered Mobile Number"
            />
            {mobile.length === 10 && (
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={Colors.emerald}
                style={{ marginRight: 12 }}
              />
            )}
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons
                name="alert-circle"
                size={16}
                color={Colors.roseDark}
              />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleSignIn}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <>
                <Text style={styles.primaryButtonText}>Sign In</Text>
                <Ionicons
                  name="arrow-forward"
                  size={18}
                  color={Colors.white}
                />
              </>
            )}
          </TouchableOpacity>

          <View style={styles.sessionInfoFooter}>
            <MaterialCommunityIcons
              name="shield-account-outline"
              size={16}
              color={Colors.textSecondary}
            />
            <Text style={styles.sessionInfoText}>
              Role permissions are automatically applied based on your
              registered mobile number.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 36,
  },
  heroHeader: {
    backgroundColor: Colors.navyDeep,
    paddingBottom: 52,
    paddingHorizontal: 22,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  logoTitleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sessionPolicyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  sessionPolicyText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6EE7B7',
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: Colors.white,
    letterSpacing: -0.4,
  },
  heroTagline: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.amberGold,
    marginTop: 2,
  },
  heroSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 19,
  },
  authCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: 18,
    marginTop: -28,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.elevated,
  },
  cardHeaderBlock: {
    marginBottom: 18,
  },
  cardTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  cardSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 19,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  phoneInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  countryCodeBox: {
    paddingHorizontal: 14,
    paddingVertical: 15,
    backgroundColor: '#E2E8F0',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  countryCodeText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  phoneInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0.5,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.roseLight,
    padding: 12,
    borderRadius: 12,
    marginTop: 14,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.roseDark,
    flex: 1,
  },
  primaryButton: {
    marginTop: 18,
    backgroundColor: Colors.brandBlue,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.card,
  },
  primaryButtonText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  sessionInfoFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  sessionInfoText: {
    fontSize: 12,
    color: Colors.textSecondary,
    flex: 1,
    lineHeight: 17,
  },
});
