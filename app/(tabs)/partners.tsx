import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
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
import { AgreementStatus, OnboardingStatus } from '../../src/types/models';
import {
  deriveAgreementStatus,
  getDefaultServiceCoverage,
  summarizeCoverage,
} from '../../src/utils/pdfUpload';

type PartnerFilterId =
  | 'ALL'
  | 'Pending Verification'
  | 'Approved'
  | 'Correction Requested'
  | 'Rejected'
  | 'INTRA_CITY'
  | 'INTER_CITY'
  | 'LOGIN_ACTIVE'
  | 'LOGIN_LOCKED'
  | 'NO_AGREEMENT';

/**
 * Tab 2 - Packers & Movers Partner Roster, Coverage, Agreements & Login Access
 * Styled with the layered rounded-sheet + 2-column card UX while preserving existing Colors.
 */
export default function PartnersManagementScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const vendors = useAdminStore(state => state.vendors);
  const orders = useAdminStore(state => state.orders);
  const isSyncing = useAdminStore(state => state.isSyncing);
  const syncWithGoogleSheet = useAdminStore(state => state.syncWithGoogleSheet);
  const canManagePartners = useAdminStore(state => state.canManagePartners);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PartnerFilterId>('ALL');

  const handleRefresh = () => {
    if (!isSyncing) {
      syncWithGoogleSheet();
    }
  };

  // KPI Calculations
  const pendingCount = vendors.filter(
    v =>
      (v.onboarding_status || (v.active ? 'Approved' : 'Pending Verification')) ===
      'Pending Verification'
  ).length;
  const loginActiveCount = vendors.filter(v => v.active).length;
  const noAgreementCount = vendors.filter(
    v => deriveAgreementStatus(v) === 'Not Uploaded'
  ).length;

  const filteredVendors = vendors.filter(v => {
    const vStatus: OnboardingStatus =
      v.onboarding_status || (v.active ? 'Approved' : 'Pending Verification');
    const cov =
      v.service_coverage || getDefaultServiceCoverage(v.operating_locations);
    const agStatus = deriveAgreementStatus(v);

    let matchesFilter = true;
    switch (statusFilter) {
      case 'ALL':
        matchesFilter = true;
        break;
      case 'INTRA_CITY':
        matchesFilter = cov.intra_city_enabled && cov.intra_city_cities.length > 0;
        break;
      case 'INTER_CITY':
        matchesFilter =
          cov.inter_city_enabled && cov.inter_city_pickup_cities.length > 0;
        break;
      case 'LOGIN_ACTIVE':
        matchesFilter = Boolean(v.active);
        break;
      case 'LOGIN_LOCKED':
        matchesFilter = !v.active;
        break;
      case 'NO_AGREEMENT':
        matchesFilter = agStatus === 'Not Uploaded';
        break;
      default:
        matchesFilter = vStatus === statusFilter;
        break;
    }

    const q = searchQuery.trim().toLowerCase();
    const allCoverageCities = [
      ...(v.operating_locations || []),
      ...cov.intra_city_cities,
      ...cov.inter_city_pickup_cities,
      ...cov.inter_city_delivery_cities,
      ...(cov.inter_city_pan_india_delivery ? ['pan-india', 'pan india'] : []),
    ];

    const matchesSearch =
      !q ||
      v.name.toLowerCase().includes(q) ||
      (v.trade_name && v.trade_name.toLowerCase().includes(q)) ||
      (v.legal_name && v.legal_name.toLowerCase().includes(q)) ||
      (v.owner_name && v.owner_name.toLowerCase().includes(q)) ||
      (v.gst_number && v.gst_number.toLowerCase().includes(q)) ||
      v.mobile.includes(q) ||
      v.vendor_id.toLowerCase().includes(q) ||
      allCoverageCities.some(loc => loc.toLowerCase().includes(q));

    return matchesFilter && matchesSearch;
  });

  const getStatusBadge = (status: OnboardingStatus) => {
    switch (status) {
      case 'Approved':
        return {
          bg: Colors.emeraldLight,
          text: Colors.emeraldDark,
          label: 'Approved',
        };
      case 'Pending Verification':
        return {
          bg: Colors.amberLight,
          text: Colors.amberDark,
          label: 'Pending',
        };
      case 'Correction Requested':
        return {
          bg: Colors.brandOrangeLight,
          text: Colors.brandOrange,
          label: 'Corrections',
        };
      case 'Rejected':
        return {
          bg: Colors.roseLight,
          text: Colors.roseDark,
          label: 'Rejected',
        };
      default:
        return {
          bg: Colors.surfaceMuted,
          text: Colors.navyDeep,
          label: status,
        };
    }
  };

  const getAgreementColor = (ag: AgreementStatus) => {
    switch (ag) {
      case 'Verified':
        return Colors.emeraldDark;
      case 'Pending Review':
        return Colors.amberDark;
      case 'Correction Needed':
        return Colors.roseDark;
      default:
        return Colors.textMuted;
    }
  };

  const filterChips: { id: PartnerFilterId; label: string }[] = [
    { id: 'ALL', label: `All (${vendors.length})` },
    { id: 'Pending Verification', label: `Pending (${pendingCount})` },
    { id: 'INTRA_CITY', label: 'Intra-City' },
    { id: 'INTER_CITY', label: 'Inter-City' },
    { id: 'LOGIN_ACTIVE', label: `Login Active (${loginActiveCount})` },
    { id: 'LOGIN_LOCKED', label: 'Login Locked' },
    { id: 'NO_AGREEMENT', label: `No Agreement (${noAgreementCount})` },
    { id: 'Approved', label: 'Approved' },
    { id: 'Correction Requested', label: 'Corrections' },
  ];

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* TOP NAVY HEADER (Reference UI Top Bar Layout with Existing Colors) */}
      <View style={[styles.heroHeader, { paddingTop: topInset + 10 }]}>
        <View style={styles.topHeaderRow}>
          <CompanyLogo size={38} elevated />

          <Text style={styles.headerCenterTitle}>Partners</Text>

          {canManagePartners() ? (
            <TouchableOpacity
              style={styles.onboardPillBtn}
              onPress={() => router.push('/partners/onboard')}
              activeOpacity={0.85}
            >
              <Text style={styles.onboardPillText}>Onboard</Text>
              <View style={styles.onboardPillCircle}>
                <Ionicons name="add" size={14} color={Colors.navyDeep} />
              </View>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </View>

        {/* Compact KPI Row */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiItem}>
            <Text style={styles.kpiVal}>{vendors.length}</Text>
            <Text style={styles.kpiLabel}>Partners</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiVal, { color: Colors.amberGold }]}>
              {pendingCount}
            </Text>
            <Text style={styles.kpiLabel}>Pending</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiVal, { color: Colors.emerald }]}>
              {loginActiveCount}
            </Text>
            <Text style={styles.kpiLabel}>App Active</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiVal, { color: Colors.rose }]}>
              {noAgreementCount}
            </Text>
            <Text style={styles.kpiLabel}>No PDF</Text>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={17} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search vendor, mobile, city, pickup/delivery, GST..."
            placeholderTextColor={Colors.textMuted}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ROUNDED WHITE SHEET (Reference UI Available Orders Sheet Pattern) */}
      <View style={styles.sheetContainer}>
        <View style={styles.sheetHandle} />

        <View style={styles.sheetTitleRow}>
          <Text style={styles.sheetTitle}>
            Registered Packers & Movers ({filteredVendors.length})
          </Text>
          <TouchableOpacity
            style={styles.refreshPillBtn}
            onPress={handleRefresh}
            disabled={isSyncing}
            activeOpacity={0.8}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={Colors.brandBlue} />
            ) : (
              <Ionicons name="refresh" size={14} color={Colors.brandBlue} />
            )}
            <Text style={styles.refreshPillText}>
              {isSyncing ? 'Syncing...' : 'Refresh'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Horizontal Filter Pills */}
        <View style={styles.filterStrip}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScroll}
          >
            {filterChips.map(chip => {
              const active = statusFilter === chip.id;
              return (
                <TouchableOpacity
                  key={chip.id}
                  style={[
                    styles.filterPill,
                    active && styles.filterPillActive,
                  ]}
                  onPress={() => setStatusFilter(chip.id)}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      active && styles.filterPillTextActive,
                    ]}
                  >
                    {chip.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isSyncing}
              onRefresh={handleRefresh}
              tintColor={Colors.brandBlue}
              colors={[Colors.brandBlue]}
            />
          }
        >
          {filteredVendors.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="people-outline"
                size={38}
                color={Colors.textMuted}
              />
              <Text style={styles.emptyTitle}>No matching partners found</Text>
              <Text style={styles.emptySub}>
                Clear your search or choose "All" to view all onboarded Packers
                & Movers partners.
              </Text>
            </View>
          ) : (
            filteredVendors.map((v, idx) => {
              const assignedOrdersCount = orders.filter(
                o => o.vendor_id === v.vendor_id
              ).length;
              const vStatus: OnboardingStatus =
                v.onboarding_status ||
                (v.active ? 'Approved' : 'Pending Verification');
              const badge = getStatusBadge(vStatus);
              const cov =
                v.service_coverage ||
                getDefaultServiceCoverage(v.operating_locations);
              const covSummary = summarizeCoverage(cov, v.operating_locations);
              const agStatus = deriveAgreementStatus(v);
              const isHighlighted =
                idx === 0 || vStatus === 'Pending Verification';

              return (
                <TouchableOpacity
                  key={v.vendor_id}
                  style={[
                    styles.partnerCard,
                    isHighlighted && styles.partnerCardHighlighted,
                  ]}
                  onPress={() => router.push(`/partners/${v.vendor_id}`)}
                  activeOpacity={0.86}
                >
                  {/* Top Row: Warm Orange Partner ID + Status Pill */}
                  <View style={styles.cardTopRow}>
                    <Text style={styles.partnerIdHeader} numberOfLines={1}>
                      Partner #{v.vendor_id} • {v.trade_name || v.name}
                    </Text>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: badge.bg },
                      ]}
                    >
                      <Text
                        style={[styles.statusPillText, { color: badge.text }]}
                      >
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  {/* 2-Column Body (Mirrors Reference UI Seller | Customer Layout) */}
                  <View style={styles.dualColBody}>
                    {/* Left Column: Coverage */}
                    <View style={styles.dualColCell}>
                      <Text style={styles.colMicroLabel}>Coverage</Text>
                      <View style={styles.colContentRow}>
                        <View
                          style={[
                            styles.colIconCircle,
                            { backgroundColor: Colors.brandBlueLight },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name="map-marker-distance"
                            size={16}
                            color={Colors.brandBlue}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.colPrimaryVal} numberOfLines={1}>
                            {cov.intra_city_enabled && cov.inter_city_enabled
                              ? 'Intra + Inter-City'
                              : cov.inter_city_enabled
                                ? 'Inter-City'
                                : 'Intra-City'}
                          </Text>
                          <Text style={styles.colSecondarySub} numberOfLines={2}>
                            {cov.inter_city_enabled
                              ? `${covSummary.interPickupText} → ${covSummary.interDeliveryText}`
                              : covSummary.intraText}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Right Column: App Login & PDF Agreement */}
                    <View style={styles.dualColCell}>
                      <Text style={styles.colMicroLabel}>
                        App Access & PDF
                      </Text>
                      <View style={styles.colContentRow}>
                        <View
                          style={[
                            styles.colIconCircle,
                            {
                              backgroundColor: v.active
                                ? Colors.emeraldLight
                                : Colors.roseLight,
                            },
                          ]}
                        >
                          <Ionicons
                            name={v.active ? 'lock-open' : 'lock-closed'}
                            size={14}
                            color={
                              v.active ? Colors.emeraldDark : Colors.roseDark
                            }
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.colPrimaryVal,
                              {
                                color: v.active
                                  ? Colors.emeraldDark
                                  : Colors.roseDark,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {v.active ? 'Login Active' : 'Login Locked'}
                          </Text>
                          <Text
                            style={[
                              styles.colSecondarySub,
                              { color: getAgreementColor(agStatus) },
                            ]}
                            numberOfLines={1}
                          >
                            PDF: {agStatus}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.dashedDivider} />

                  {/* Clean Compact Footer */}
                  <View style={styles.cardFooter}>
                    <Text style={styles.footerMeta} numberOfLines={1}>
                      +91 {v.mobile} • {v.crew_capacity || 4} Crew •{' '}
                      {assignedOrdersCount} Orders
                    </Text>
                    <View style={styles.manageLink}>
                      <Text style={styles.manageLinkText}>Manage</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color={Colors.brandBlue}
                      />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.navyDeep,
  },
  heroHeader: {
    backgroundColor: Colors.navyDeep,
    paddingHorizontal: 16,
    paddingBottom: 22,
  },
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerCenterTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: Colors.white,
    letterSpacing: -0.2,
  },
  onboardPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.amberGold,
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 4,
  },
  onboardPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  onboardPillCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  kpiItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.white,
  },
  kpiLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 1,
  },
  kpiDivider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: Colors.white,
    fontSize: 13,
    padding: 0,
  },
  sheetContainer: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -10,
    paddingTop: 10,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    flex: 1,
  },
  refreshPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  refreshPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlue,
  },
  filterStrip: {
    paddingBottom: 10,
  },
  filterScroll: {
    paddingHorizontal: 16,
    gap: 7,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterPillActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  filterPillTextActive: {
    color: Colors.white,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  emptyCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 14,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  partnerCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  partnerCardHighlighted: {
    borderColor: Colors.brandBlue,
    borderWidth: 1.5,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  partnerIdHeader: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: Colors.brandOrange,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  dualColBody: {
    flexDirection: 'row',
    gap: 10,
  },
  dualColCell: {
    flex: 1,
  },
  colMicroLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    marginBottom: 5,
  },
  colContentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  colIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  colPrimaryVal: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  colSecondarySub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 14,
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: Colors.border,
    marginVertical: 10,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerMeta: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  manageLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  manageLinkText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
  },
});
