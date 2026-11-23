import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { LoadingDots } from '../../src/components/LoadingDots';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';

const REASON_CODES = [
  'Delay / App not used',
  'Order Settlement Deduction',
  'Partner Order Payout',
  'Security Deposit Adjustment',
];

/**
 * Create Wallet Ledger Transaction (Credit Payout / Debit Penalty) Screen
 */
export default function CreateTransactionScreen() {
  const router = useRouter();
  const { vendorId: paramVendorId, type: paramType } = useLocalSearchParams<{
    vendorId?: string;
    type?: 'Debited' | 'Credited';
  }>();

  const vendors = useAdminStore(state => state.vendors);
  const orders = useAdminStore(state => state.orders);
  const createWalletTransaction = useAdminStore(
    state => state.createWalletTransaction
  );

  const [vendorId, setVendorId] = useState(paramVendorId || 'VND001');
  const [txnType, setTxnType] = useState<'Debited' | 'Credited'>(
    paramType === 'Credited' ? 'Credited' : 'Debited'
  );
  const [reasonCode, setReasonCode] = useState(
    paramType === 'Credited'
      ? 'Partner Order Payout'
      : 'Delay / App not used'
  );
  const [bookingRef, setBookingRef] = useState('PNM089254990');
  const [amount, setAmount] = useState(
    paramType === 'Credited' ? '10940' : '500'
  );
  const [customTitle, setCustomTitle] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedVendor =
    vendors.find(v => v.vendor_id === vendorId) || vendors[0];
  const numericAmount = Math.abs(Number(amount) || 0);
  const currentBalance = selectedVendor?.wallet_balance ?? 0;
  const projectedBalance =
    currentBalance +
    (txnType === 'Debited' ? -numericAmount : numericAmount);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setErrorMsg(null);
    if (!numericAmount || numericAmount <= 0) {
      setErrorMsg('Please enter a valid transaction amount greater than ₹0.');
      return;
    }

    setIsSubmitting(true);
    try {
      await createWalletTransaction({
        vendor_id: selectedVendor?.vendor_id || vendorId,
        type: txnType,
        amount: numericAmount,
        reason_code: reasonCode,
        booking_ref: bookingRef.trim() || 'GENERAL',
        title: customTitle.trim() || undefined,
      });
      router.back();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to post ledger entry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppHeader
        title="Record Wallet Entry"
        subtitle="Syncs Closing Balance with Partner App"
        showBack
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.label}>SELECT PARTNER (VENDOR)</Text>
          <View style={styles.vendorList}>
            {vendors.map(v => {
              const active = vendorId === v.vendor_id;
              return (
                <TouchableOpacity
                  key={v.vendor_id}
                  style={[
                    styles.vendorOption,
                    active && styles.vendorOptionActive,
                  ]}
                  onPress={() => setVendorId(v.vendor_id)}
                >
                  <Text
                    style={[
                      styles.vendorName,
                      active && { color: Colors.brandBlueDark },
                    ]}
                  >
                    {v.name} ({v.vendor_id}) • Current Wallet: ₹
                    {v.wallet_balance}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>TRANSACTION TYPE</Text>
          <View style={styles.typeRow}>
            <TouchableOpacity
              style={[
                styles.typeBtn,
                txnType === 'Debited' && styles.typeBtnDebit,
              ]}
              onPress={() => {
                setTxnType('Debited');
                setReasonCode('Delay / App not used');
                setAmount('500');
              }}
            >
              <MaterialCommunityIcons
                name="arrow-down-bold-circle"
                size={18}
                color={txnType === 'Debited' ? Colors.white : Colors.roseDark}
              />
              <Text
                style={[
                  styles.typeBtnText,
                  txnType === 'Debited' && { color: Colors.white },
                ]}
              >
                Debited (Penalty / Deduction)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.typeBtn,
                txnType === 'Credited' && styles.typeBtnCredit,
              ]}
              onPress={() => {
                setTxnType('Credited');
                setReasonCode('Partner Order Payout');
                setAmount('10940');
              }}
            >
              <MaterialCommunityIcons
                name="arrow-up-bold-circle"
                size={18}
                color={
                  txnType === 'Credited' ? Colors.white : Colors.emeraldDark
                }
              />
              <Text
                style={[
                  styles.typeBtnText,
                  txnType === 'Credited' && { color: Colors.white },
                ]}
              >
                Credited (Payout / Deposit)
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>REASON CODE</Text>
          <View style={styles.chipsRow}>
            {REASON_CODES.map(rc => (
              <TouchableOpacity
                key={rc}
                style={[styles.chip, reasonCode === rc && styles.chipActive]}
                onPress={() => setReasonCode(rc)}
              >
                <Text
                  style={[
                    styles.chipText,
                    reasonCode === rc && styles.chipTextActive,
                  ]}
                >
                  {rc}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>AMOUNT (₹)</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={t => setAmount(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>LINKED BOOKING REF</Text>
              <TextInput
                style={styles.input}
                value={bookingRef}
                onChangeText={setBookingRef}
                placeholder="PNM089254990"
              />
            </View>
          </View>

          {/* Quick Order Reference Picker */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.bookingRefsScroll}
          >
            {orders.slice(0, 5).map(o => (
              <TouchableOpacity
                key={o.booking_id}
                style={styles.bookingRefPill}
                onPress={() => {
                  setBookingRef(o.booking_id);
                  if (txnType === 'Credited') {
                    setAmount(String(o.vendor_payout));
                  }
                }}
              >
                <Text style={styles.bookingRefPillText}>
                  {o.booking_id} (₹{o.vendor_payout})
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>CUSTOM LEDGER TITLE (OPTIONAL)</Text>
          <TextInput
            style={styles.input}
            value={customTitle}
            onChangeText={setCustomTitle}
            placeholder="Auto-generated if left blank"
            placeholderTextColor={Colors.textMuted}
          />

          {/* Projected Balance Preview */}
          <View style={styles.previewBox}>
            <Text style={styles.previewLabel}>
              PROJECTED CLOSING WALLET BALANCE
            </Text>
            <Text style={styles.previewValue}>
              ₹{currentBalance} → ₹{projectedBalance}
            </Text>
          </View>
        </View>

        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.submitBtn, isSubmitting && { opacity: 0.75 }]}
          onPress={handleSubmit}
          disabled={isSubmitting}
          activeOpacity={0.85}
        >
          {isSubmitting ? (
            <LoadingDots color={Colors.white} />
          ) : (
            <>
              <Ionicons
                name="checkmark-done-circle"
                size={20}
                color={Colors.white}
              />
              <Text style={styles.submitBtnText}>
                Post Ledger Entry & Update Partner Wallet
              </Text>
            </>
          )}
        </TouchableOpacity>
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
    padding: 16,
    paddingBottom: 38,
    gap: 14,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
    letterSpacing: 0.6,
    marginBottom: 6,
    marginTop: 8,
  },
  vendorList: {
    gap: 8,
    marginBottom: 10,
  },
  vendorOption: {
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    borderRadius: 10,
  },
  vendorOptionActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  vendorName: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  typeBtnDebit: {
    backgroundColor: Colors.rose,
    borderColor: Colors.rose,
  },
  typeBtnCredit: {
    backgroundColor: Colors.emerald,
    borderColor: Colors.emerald,
  },
  typeBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  chipActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.white,
    fontWeight: '800',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  bookingRefsScroll: {
    gap: 6,
    marginBottom: 10,
  },
  bookingRefPill: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  bookingRefPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  previewBox: {
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 16,
    padding: 14,
    marginTop: 8,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
  },
  previewLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.brandBlue,
    letterSpacing: 0.6,
  },
  previewValue: {
    fontSize: 17,
    fontWeight: '900',
    color: Colors.brandBlueDark,
    marginTop: 4,
  },
  errorBox: {
    backgroundColor: Colors.roseLight,
    padding: 12,
    borderRadius: 12,
  },
  errorText: {
    color: Colors.roseDark,
    fontSize: 12,
    fontWeight: '700',
  },
  submitBtn: {
    backgroundColor: Colors.brandBlue,
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.elevated,
  },
  submitBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
