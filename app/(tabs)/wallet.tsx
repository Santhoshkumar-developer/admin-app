import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import { CompanyLogo } from '../../src/components/CompanyLogo';
import { LoadingDots } from '../../src/components/LoadingDots';

function formatCurrency(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  return `${sign}₹${abs}`;
}

/**
 * Tab 3 - Admin Wallet, Partner Ledger & Security Deposit Management
 */
export default function AdminWalletScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const vendors = useAdminStore(state => state.vendors);
  const transactions = useAdminStore(state => state.transactions);
  const isSyncing = useAdminStore(state => state.isSyncing);
  const canManageWallet = useAdminStore(state => state.canManageWallet);
  const updatePartnerDeposit = useAdminStore(
    state => state.updatePartnerDeposit
  );

  const [selectedVendorId, setSelectedVendorId] = useState<string>('VND001');
  const [partnerModalVisible, setPartnerModalVisible] = useState(false);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [txnFilterType, setTxnFilterType] = useState<
    'ALL' | 'Debited' | 'Credited'
  >('ALL');

  const activeVendor =
    vendors.find(v => v.vendor_id === selectedVendorId) || vendors[0];

  const [depositPaidDraft, setDepositPaidDraft] = useState(
    String(activeVendor?.security_deposit_paid ?? 0)
  );
  const [depositSavedBanner, setDepositSavedBanner] = useState(false);

  useEffect(() => {
    if (activeVendor) {
      setDepositPaidDraft(String(activeVendor.security_deposit_paid ?? 0));
    }
  }, [activeVendor?.vendor_id, activeVendor?.security_deposit_paid]);

  const handleSelectVendor = (vId: string) => {
    setSelectedVendorId(vId);
    const found = vendors.find(v => v.vendor_id === vId);
    if (found) {
      setDepositPaidDraft(String(found.security_deposit_paid));
    }
    setPartnerModalVisible(false);
    setPartnerSearch('');
  };

  const filteredVendors = vendors.filter(v => {
    const q = partnerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      v.vendor_id.toLowerCase().includes(q) ||
      (v.trade_name && v.trade_name.toLowerCase().includes(q))
    );
  });

  const [isUpdatingDeposit, setIsUpdatingDeposit] = useState(false);

  const handleUpdateDeposit = async () => {
    if (isUpdatingDeposit || !activeVendor) return;
    setIsUpdatingDeposit(true);
    try {
      await updatePartnerDeposit(
        activeVendor.vendor_id,
        activeVendor.security_deposit_required,
        Number(depositPaidDraft) || 0
      );
      setDepositSavedBanner(true);
      setTimeout(() => setDepositSavedBanner(false), 2500);
    } finally {
      setIsUpdatingDeposit(false);
    }
  };

  if (!activeVendor) {
    return (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <View style={[styles.heroHeader, { paddingTop: topInset + 14 }]}>
          <View style={styles.topHeaderRow}>
            <View style={styles.brandRow}>
              <CompanyLogo size={46} elevated />
              <View>
                <Text style={styles.greetingSub}>
                  FINANCE & SETTLEMENT CONTROL
                </Text>
                <Text style={styles.headerTitle}>Wallet & Penalty Ledger</Text>
              </View>
            </View>
          </View>
        </View>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 28,
          }}
        >
          {isSyncing ? (
            <>
              <LoadingDots color={Colors.brandBlue} size={8} />
              <Text
                style={{
                  marginTop: 12,
                  color: Colors.textSecondary,
                  fontSize: 13,
                  fontWeight: '600',
                }}
              >
                Loading wallet information...
              </Text>
            </>
          ) : (
            <View
              style={{
                alignItems: 'center',
                backgroundColor: Colors.surface,
                borderRadius: 20,
                paddingVertical: 32,
                paddingHorizontal: 24,
                width: '100%',
                borderWidth: 1,
                borderColor: Colors.border,
              }}
            >
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  backgroundColor: Colors.surfaceMuted,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 14,
                }}
              >
                <Ionicons
                  name="wallet-outline"
                  size={28}
                  color={Colors.textMuted}
                />
              </View>
              <Text
                style={{
                  color: Colors.textPrimary,
                  fontSize: 16,
                  fontWeight: '800',
                  textAlign: 'center',
                }}
              >
                Not Available
              </Text>
              <Text
                style={{
                  marginTop: 6,
                  color: Colors.textSecondary,
                  fontSize: 13,
                  textAlign: 'center',
                  lineHeight: 19,
                }}
              >
                Wallet information is not available yet. Onboard a partner or
                sync data to view wallet balances and penalty ledger.
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  const depositRequired = Number(activeVendor.security_deposit_required) || 0;
  const depositPaid = Number(activeVendor.security_deposit_paid) || 0;
  const depositShortfall = Math.max(0, depositRequired - depositPaid);
  const depositProgressPct = Math.min(
    100,
    Math.round((depositPaid / Math.max(1, depositRequired)) * 100)
  );

  const filteredTxns = transactions.filter(t => {
    const matchesVendor =
      selectedVendorId === 'ALL' || t.vendor_id === activeVendor.vendor_id;
    const matchesType = txnFilterType === 'ALL' || t.type === txnFilterType;
    return matchesVendor && matchesType;
  });

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[styles.heroHeader, { paddingTop: topInset + 14 }]}>
        <View style={styles.topHeaderRow}>
          <View style={styles.brandRow}>
            <CompanyLogo size={46} elevated />
            <View>
              <Text style={styles.greetingSub}>
                FINANCE & SETTLEMENT CONTROL
              </Text>
              <Text style={styles.headerTitle}>Wallet & Penalty Ledger</Text>
            </View>
          </View>

          {canManageWallet() && (
            <TouchableOpacity
              style={styles.addTxnBtn}
              onPress={() =>
                router.push(
                  `/wallet/create-transaction?vendorId=${activeVendor.vendor_id}`
                )
              }
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle" size={17} color={Colors.navyDeep} />
              <Text style={styles.addTxnBtnText}>New Entry</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Partner Dropdown Selector */}
        <TouchableOpacity
          style={styles.partnerDropdownBtn}
          onPress={() => setPartnerModalVisible(true)}
          activeOpacity={0.85}
        >
          <View style={styles.partnerDropdownLeft}>
            <View style={styles.partnerDropdownIconWrap}>
              <Ionicons
                name="people"
                size={16}
                color={Colors.amberGold}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.partnerDropdownLabel}>SELECTED PARTNER</Text>
              <Text style={styles.partnerDropdownValue} numberOfLines={1}>
                {activeVendor.name} ({activeVendor.vendor_id})
              </Text>
            </View>
          </View>
          <View style={styles.partnerDropdownRight}>
            <Text
              style={[
                styles.partnerDropdownBal,
                activeVendor.wallet_balance < 0
                  ? { color: '#FCA5A5' }
                  : { color: '#6EE7B7' },
              ]}
            >
              {formatCurrency(activeVendor.wallet_balance)}
            </Text>
            <Ionicons
              name="chevron-down"
              size={18}
              color={Colors.amberGold}
            />
          </View>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Partner Wallet Balance Hero Card (matching vendor-app Screen 2 + Admin controls) */}
        <View style={styles.balanceHeroCard}>
          <View style={styles.balanceTopRow}>
            <View>
              <Text style={styles.balanceLabel}>
                {activeVendor.name} ({activeVendor.trade_name}) • Wallet Balance
              </Text>
              <Text
                style={[
                  styles.balanceAmount,
                  activeVendor.wallet_balance < 0 && styles.negativeBalanceText,
                ]}
              >
                {formatCurrency(activeVendor.wallet_balance)}
              </Text>
            </View>

            <View
              style={[
                styles.statusChip,
                activeVendor.wallet_balance >= 0 && styles.positiveChip,
              ]}
            >
              <MaterialCommunityIcons
                name={
                  activeVendor.wallet_balance < 0
                    ? 'alert-decagram'
                    : 'check-decagram'
                }
                size={14}
                color={
                  activeVendor.wallet_balance < 0 ? '#FCA5A5' : '#6EE7B7'
                }
              />
              <Text
                style={[
                  styles.statusChipText,
                  activeVendor.wallet_balance >= 0 && { color: '#6EE7B7' },
                ]}
              >
                {activeVendor.wallet_balance < 0 ? 'Dues Pending' : 'In Credit'}
              </Text>
            </View>
          </View>

          <Text style={styles.balanceHelperText}>
            Admin credit payouts and debit penalties automatically recalculate
            closing_balance and update the Partner App in real time.
          </Text>

          {canManageWallet() && (
            <View style={styles.quickFinanceButtonsRow}>
              <TouchableOpacity
                style={styles.creditBtn}
                onPress={() =>
                  router.push(
                    `/wallet/create-transaction?vendorId=${activeVendor.vendor_id}&type=Credited`
                  )
                }
              >
                <Ionicons
                  name="arrow-up-circle"
                  size={17}
                  color={Colors.white}
                />
                <Text style={styles.creditBtnText}>Credit Payout</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.debitBtn}
                onPress={() =>
                  router.push(
                    `/wallet/create-transaction?vendorId=${activeVendor.vendor_id}&type=Debited`
                  )
                }
              >
                <Ionicons
                  name="remove-circle"
                  size={17}
                  color={Colors.white}
                />
                <Text style={styles.debitBtnText}>Debit Penalty</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Security Deposit Manager Card */}
        <View style={styles.depositCard}>
          <View style={styles.depositHeaderRow}>
            <View style={styles.depositIconBox}>
              <MaterialCommunityIcons
                name="shield-lock-outline"
                size={22}
                color={Colors.brandBlue}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.depositCardTitle}>
                Security Deposit Control
              </Text>
              <Text style={styles.depositNoteText}>
                Security Deposit ₹{activeVendor.security_deposit_required} need
                to be maintained
              </Text>
            </View>
          </View>

          <View style={styles.progressContainer}>
            <View style={styles.progressLabelsRow}>
              <Text style={styles.alreadyPaidLabel}>
                Already Paid:{' '}
                <Text style={styles.alreadyPaidValue}>
                  ₹{activeVendor.security_deposit_paid}
                </Text>
              </Text>
              <Text style={styles.targetLabel}>
                Shortfall: ₹{depositShortfall} ({depositProgressPct}%)
              </Text>
            </View>
            <View style={styles.progressBarTrack}>
              <View
                style={[
                  styles.progressBarFill,
                  { width: `${depositProgressPct}%` },
                ]}
              />
            </View>
          </View>

          {canManageWallet() && (
            <View style={styles.depositEditRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.depositInputCap}>
                  UPDATE PAID DEPOSIT (₹)
                </Text>
                <TextInput
                  style={styles.depositInput}
                  value={depositPaidDraft}
                  onChangeText={t =>
                    setDepositPaidDraft(t.replace(/[^0-9]/g, ''))
                  }
                  keyboardType="numeric"
                />
              </View>
              <TouchableOpacity
                style={[styles.updateDepositBtn, isUpdatingDeposit && { opacity: 0.75 }]}
                onPress={handleUpdateDeposit}
                disabled={isUpdatingDeposit}
              >
                {isUpdatingDeposit ? (
                  <LoadingDots color="#FFFFFF" size={6} />
                ) : (
                  <Text style={styles.updateDepositBtnText}>
                    {depositSavedBanner ? 'Updated!' : 'Update Deposit'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Transaction Ledger Filter & List */}
        <View style={styles.ledgerHeaderRow}>
          <Text style={styles.ledgerTitle}>
            TRANSACTION LEDGER ({filteredTxns.length})
          </Text>
          <View style={styles.typeFilterRow}>
            {(['ALL', 'Debited', 'Credited'] as const).map(tp => (
              <TouchableOpacity
                key={tp}
                style={[
                  styles.typeFilterPill,
                  txnFilterType === tp && styles.typeFilterPillActive,
                ]}
                onPress={() => setTxnFilterType(tp)}
              >
                <Text
                  style={[
                    styles.typeFilterText,
                    txnFilterType === tp && styles.typeFilterTextActive,
                  ]}
                >
                  {tp}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {filteredTxns.length === 0 ? (
          <View
            style={{
              backgroundColor: Colors.surface,
              borderRadius: 16,
              paddingVertical: 28,
              paddingHorizontal: 20,
              alignItems: 'center',
              borderWidth: 1,
              borderColor: Colors.border,
            }}
          >
            <Ionicons
              name="receipt-outline"
              size={24}
              color={Colors.textMuted}
            />
            <Text
              style={{
                marginTop: 8,
                color: Colors.textPrimary,
                fontSize: 14,
                fontWeight: '700',
              }}
            >
              Not Available
            </Text>
            <Text
              style={{
                marginTop: 4,
                color: Colors.textSecondary,
                fontSize: 12,
                textAlign: 'center',
              }}
            >
              No ledger transactions found for this partner.
            </Text>
          </View>
        ) : (
          filteredTxns.map(txn => (
          <View key={txn.txn_id} style={styles.txnCard}>
            <View style={styles.txnLeft}>
              <View style={styles.txnBadgeRow}>
                <View style={styles.txnIdPill}>
                  <Text style={styles.txnIdText}>{txn.txn_id}</Text>
                </View>
                <View style={styles.reasonPill}>
                  <Text style={styles.reasonText}>{txn.reason_code}</Text>
                </View>
              </View>
              <Text style={styles.txnTitle}>{txn.title}</Text>
              <Text style={styles.txnMeta}>
                {txn.created_at} • Booking: {txn.booking_ref} • Closing balance:{' '}
                {formatCurrency(txn.closing_balance)}
              </Text>
            </View>

            <View style={styles.txnRight}>
              <Text
                style={[
                  styles.txnAmount,
                  txn.type === 'Credited'
                    ? { color: Colors.emeraldDark }
                    : { color: Colors.roseDark },
                ]}
              >
                {txn.amount < 0
                  ? `- ₹${Math.abs(txn.amount)}`
                  : `+ ₹${txn.amount}`}
              </Text>
              <Text
                style={[
                  styles.txnTypeLabel,
                  txn.type === 'Credited'
                    ? { color: Colors.emerald }
                    : { color: Colors.rose },
                ]}
              >
                {txn.type}
              </Text>
            </View>
          </View>
        )))}
      </ScrollView>

      {/* Partner Selection Popup Modal */}
      <Modal
        visible={partnerModalVisible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => {
          setPartnerModalVisible(false);
          setPartnerSearch('');
        }}
      >
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              setPartnerModalVisible(false);
              setPartnerSearch('');
            }}
          >
          <Pressable
            style={styles.modalCard}
            onPress={e => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Select Partner</Text>
                <Text style={styles.modalSubtitle}>
                  {vendors.length} partners available
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setPartnerModalVisible(false);
                  setPartnerSearch('');
                }}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={18} color={Colors.navyDeep} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchBox}>
              <Ionicons
                name="search"
                size={16}
                color={Colors.textMuted}
              />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search by name, trade name, or ID..."
                placeholderTextColor={Colors.textMuted}
                value={partnerSearch}
                onChangeText={setPartnerSearch}
              />
              {partnerSearch.length > 0 && (
                <TouchableOpacity onPress={() => setPartnerSearch('')}>
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {filteredVendors.length === 0 ? (
                <View style={styles.modalEmptyState}>
                  <Text style={styles.modalEmptyText}>
                    No partners match "{partnerSearch}"
                  </Text>
                </View>
              ) : (
                filteredVendors.map(v => {
                  const selected = selectedVendorId === v.vendor_id;
                  return (
                    <TouchableOpacity
                      key={v.vendor_id}
                      style={[
                        styles.modalOptionRow,
                        selected && styles.modalOptionRowSelected,
                      ]}
                      onPress={() => handleSelectVendor(v.vendor_id)}
                      activeOpacity={0.75}
                    >
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <View style={styles.modalOptionNameRow}>
                          <Text
                            style={[
                              styles.modalOptionName,
                              selected && styles.modalOptionNameSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {v.name}
                          </Text>
                          <View
                            style={[
                              styles.modalVendorIdPill,
                              selected && styles.modalVendorIdPillSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.modalVendorIdText,
                                selected && styles.modalVendorIdTextSelected,
                              ]}
                            >
                              {v.vendor_id}
                            </Text>
                          </View>
                        </View>
                        {!!v.trade_name && (
                          <Text
                            style={styles.modalOptionTrade}
                            numberOfLines={1}
                          >
                            {v.trade_name}
                          </Text>
                        )}
                      </View>

                      <View style={styles.modalOptionRight}>
                        <Text
                          style={[
                            styles.modalOptionBal,
                            v.wallet_balance < 0
                              ? { color: Colors.roseDark }
                              : { color: Colors.emeraldDark },
                          ]}
                        >
                          {formatCurrency(v.wallet_balance)}
                        </Text>
                        {selected && (
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color={Colors.brandBlue}
                          />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  heroHeader: {
    backgroundColor: Colors.navyDeep,
    paddingBottom: 18,
    paddingHorizontal: 18,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  greetingSub: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.amberGold,
    letterSpacing: 0.6,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: Colors.white,
    marginTop: 2,
  },
  addTxnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
  },
  addTxnBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  partnerDropdownBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.navyElevated,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 10,
  },
  partnerDropdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  partnerDropdownIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerDropdownLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  partnerDropdownValue: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.white,
    marginTop: 2,
  },
  partnerDropdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  partnerDropdownBal: {
    fontSize: 13,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    maxHeight: '78%',
    ...Shadows.elevated,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  modalSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    marginBottom: 12,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  modalList: {
    maxHeight: 380,
  },
  modalEmptyState: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  modalEmptyText: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  modalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    backgroundColor: Colors.surface,
    marginBottom: 8,
  },
  modalOptionRowSelected: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  modalOptionNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalOptionName: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  modalOptionNameSelected: {
    color: Colors.brandBlueDark,
  },
  modalVendorIdPill: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  modalVendorIdPillSelected: {
    backgroundColor: Colors.white,
  },
  modalVendorIdText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  modalVendorIdTextSelected: {
    color: Colors.brandBlueDark,
  },
  modalOptionTrade: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  modalOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalOptionBal: {
    fontSize: 13,
    fontWeight: '900',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  balanceHeroCard: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
    ...Shadows.elevated,
  },
  balanceTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  balanceAmount: {
    fontSize: 32,
    fontWeight: '900',
    color: Colors.white,
    marginTop: 6,
  },
  negativeBalanceText: {
    color: '#F87171',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(244, 63, 94, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.4)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  positiveChip: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FCA5A5',
  },
  balanceHelperText: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 10,
    lineHeight: 18,
  },
  quickFinanceButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  creditBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.emerald,
    paddingVertical: 12,
    borderRadius: 12,
  },
  creditBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  debitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.rose,
    paddingVertical: 12,
    borderRadius: 12,
  },
  debitBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  depositCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 18,
    ...Shadows.card,
  },
  depositHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  depositIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depositCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  depositNoteText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  progressContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  progressLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  alreadyPaidLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  alreadyPaidValue: {
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  targetLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  progressBarTrack: {
    height: 9,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.brandBlue,
    borderRadius: 999,
  },
  depositEditRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  depositInputCap: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  depositInput: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  updateDepositBtn: {
    backgroundColor: Colors.brandBlue,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  updateDepositBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  ledgerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  ledgerTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  typeFilterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typeFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  typeFilterPillActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  typeFilterText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  typeFilterTextActive: {
    color: Colors.white,
  },
  txnCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadows.card,
  },
  txnLeft: {
    flex: 1,
    paddingRight: 10,
  },
  txnBadgeRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 6,
  },
  txnIdPill: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  txnIdText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  reasonPill: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  reasonText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  txnTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  txnMeta: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  txnRight: {
    alignItems: 'flex-end',
  },
  txnAmount: {
    fontSize: 15,
    fontWeight: '900',
  },
  txnTypeLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
});
