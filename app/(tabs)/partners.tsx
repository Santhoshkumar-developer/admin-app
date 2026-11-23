import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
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
import { OnboardingStatus } from '../../src/types/models';

/**
 * Tab 2 - Partner Onboarding, Verification, KYC Profiles & Login Access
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
  const canManagePartners = useAdminStore(state => state.canManagePartners);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // KPI Calculations
  const pendingCount = vendors.filter(
    v => (v.onboarding_status || 'Pending Verification') === 'Pending Verification'
  ).length;
  const approvedCount = vendors.filter(
    v => (v.onboarding_status || (v.active ? 'Approved' : 'Pending Verification')) === 'Approved'
  ).length;
  const correctionCount = vendors.filter(
    v => v.onboarding_status === 'Correction Requested'
  ).length;
  const rejectedCount = vendors.filter(
    v => v.onboarding_status === 'Rejected'
  ).length;

  const filteredVendors = vendors.filter(v => {
    const vStatus: OnboardingStatus =
      v.onboarding_status || (v.active ? 'Approved' : 'Pending Verification');

    const matchesStatus =
      statusFilter === 'ALL' ||
      vStatus === statusFilter ||
      (statusFilter === 'Active' && v.active);

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.name.toLowerCase().includes(q) ||
      (v.trade_name && v.trade_name.toLowerCase().includes(q)) ||
      (v.legal_name && v.legal_name.toLowerCase().includes(q)) ||
      (v.owner_name && v.owner_name.toLowerCase().includes(q)) ||
      v.mobile.includes(q) ||
      v.vendor_id.toLowerCase().includes(q) ||
      (v.operating_locations &&
        v.operating_locations.some(loc => loc.toLowerCase().includes(q)));

    return matchesStatus && matchesSearch;
  });

  const getStatusBadge = (status: OnboardingStatus) => {
    switch (status) {
      case 'Approved':
        return {
          bg: '#ECFDF5',
          text: Colors.emeraldDark,
          border: '#A7F3D0',
          label: 'Approved & Active',
        };
      case 'Pending Verification':
        return {
          bg: '#FFFBEB',
          text: '#B45309',
          border: '#FDE68A',
          label: 'Pending Verification',
        };
      case 'Correction Requested':
        return {
          bg: '#FFF7ED',
          text: '#C2410C',
          border: '#FED7AA',
          label: 'Correction Requested',
        };
      case 'Rejected':
        return {
          bg: '#FEF2F2',
          text: Colors.roseDark,
          border: '#FECACA',
          label: 'Rejected',
        };
      default:
        return {
          bg: '#F1F5F9',
          text: Colors.navyDeep,
          border: Colors.border,
          label: status,
        };
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[styles.heroHeader, { paddingTop: topInset + 14 }]}>
        <View style={styles.topHeaderRow}>
          <View style={styles.brandRow}>
            <CompanyLogo size={46} elevated />
            <View>
              <Text style={styles.greetingSub}>
                5-STAGE ONBOARDING & VERIFICATION
              </Text>
              <Text style={styles.headerTitle}>Partner Onboarding</Text>
            </View>
          </View>

          {canManagePartners() && (
            <TouchableOpacity
              style={styles.onboardBtn}
              onPress={() => router.push('/partners/onboard')}
              activeOpacity={0.85}
            >
              <Ionicons name="person-add" size={15} color={Colors.navyDeep} />
              <Text style={styles.onboardBtnText}>Onboard</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* KPI Row */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiItem}>
            <Text style={styles.kpiVal}>{vendors.length}</Text>
            <Text style={styles.kpiLabel}>Total Fleet</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiVal, { color: '#FBBF24' }]}>
              {pendingCount}
            </Text>
            <Text style={styles.kpiLabel}>Pending Check</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiVal, { color: '#34D399' }]}>
              {approvedCount}
            </Text>
            <Text style={styles.kpiLabel}>Approved</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiVal, { color: '#F87171' }]}>
              {correctionCount + rejectedCount}
            </Text>
            <Text style={styles.kpiLabel}>Action Req.</Text>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search company, owner, city, mobile, VND ID..."
            placeholderTextColor="#94A3B8"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Tabs by Onboarding Status */}
      <View style={styles.filterStrip}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {[
            { id: 'ALL', label: `All (${vendors.length})` },
            { id: 'Pending Verification', label: `Pending Check (${pendingCount})` },
            { id: 'Approved', label: `Approved (${approvedCount})` },
            {
              id: 'Correction Requested',
              label: `Corrections (${correctionCount})`,
            },
            { id: 'Rejected', label: `Rejected (${rejectedCount})` },
          ].map(tab => {
            const active = statusFilter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.statusChip, active && styles.statusChipActive]}
                onPress={() => setStatusFilter(tab.id)}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    active && styles.statusChipTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {filteredVendors.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={40} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No partners match this filter</Text>
            <Text style={styles.emptySub}>
              Try clearing your search query or selecting "All" to view the full
              partner roster.
            </Text>
          </View>
        ) : (
          filteredVendors.map(v => {
            const assignedOrdersCount = orders.filter(
              o => o.vendor_id === v.vendor_id
            ).length;

            const vStatus: OnboardingStatus =
              v.onboarding_status || (v.active ? 'Approved' : 'Pending Verification');
            const badge = getStatusBadge(vStatus);

            const verifiedDocsCount = (v.documents || []).filter(
              d => d.status === 'Verified'
            ).length;
            const totalDocsCount = (v.documents || []).length;

            return (
              <TouchableOpacity
                key={v.vendor_id}
                style={styles.partnerCard}
                onPress={() => router.push(`/partners/${v.vendor_id}`)}
                activeOpacity={0.88}
              >
                {/* Partner Top Header */}
                <View style={styles.cardTopRow}>
                  <View style={styles.avatarRow}>
                    <View style={styles.avatarBox}>
                      <MaterialCommunityIcons
                        name="truck-cargo-container"
                        size={22}
                        color={Colors.brandBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text style={styles.partnerName}>
                          {v.trade_name || v.name}
                        </Text>
                        <View style={styles.vendorIdBadge}>
                          <Text style={styles.vendorIdText}>{v.vendor_id}</Text>
                        </View>
                      </View>
                      <Text style={styles.ownerText}>
                        Owner: {v.owner_name || v.name} • {v.business_type || 'Sole Proprietorship'}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.onboardingBadge,
                      {
                        backgroundColor: badge.bg,
                        borderColor: badge.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.onboardingBadgeText,
                        { color: badge.text },
                      ]}
                    >
                      {badge.label}
                    </Text>
                  </View>
                </View>

                {/* Operating Locations Chips */}
                <View style={styles.locationsRow}>
                  <Ionicons
                    name="location-sharp"
                    size={13}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.locationsLabel}>Hubs:</Text>
                  <Text style={styles.locationsText} numberOfLines={1}>
                    {(v.operating_locations || ['Coimbatore']).join(', ')}
                  </Text>
                </View>

                {/* Document Verification & Fleet Strip */}
                <View style={styles.docCapabilityStrip}>
                  <View style={styles.stripItem}>
                    <MaterialCommunityIcons
                      name="file-document-check"
                      size={15}
                      color={
                        totalDocsCount > 0 && verifiedDocsCount === totalDocsCount
                          ? Colors.emeraldDark
                          : Colors.amberGold
                      }
                    />
                    <Text style={styles.stripText}>
                      {totalDocsCount > 0
                        ? `${verifiedDocsCount}/${totalDocsCount} Docs Verified`
                        : 'No Docs Uploaded'}
                    </Text>
                  </View>

                  <View style={styles.stripDivider} />

                  <View style={styles.stripItem}>
                    <MaterialCommunityIcons
                      name="truck"
                      size={15}
                      color={Colors.navyDeep}
                    />
                    <Text style={styles.stripText} numberOfLines={1}>
                      {(v.vehicle_types || ['Tata Ace'])[0]}
                    </Text>
                  </View>

                  <View style={styles.stripDivider} />

                  <View style={styles.stripItem}>
                    <Ionicons
                      name="person"
                      size={13}
                      color={Colors.navyDeep}
                    />
                    <Text style={styles.stripText}>
                      {v.crew_capacity || 4} Crew
                    </Text>
                  </View>
                </View>

                {/* Login & Activation Summary Row */}
                <View style={styles.credentialsGrid}>
                  <View style={styles.credCell}>
                    <Text style={styles.credLabel}>LOGIN MOBILE</Text>
                    <Text style={styles.credVal}>+91 {v.mobile}</Text>
                  </View>
                  <View style={styles.credCell}>
                    <Text style={styles.credLabel}>AUTO-OTP</Text>
                    <Text
                      style={[styles.credVal, { color: Colors.brandBlue }]}
                    >
                      {v.last_otp || '4829'}
                    </Text>
                  </View>
                  <View style={styles.credCell}>
                    <Text style={styles.credLabel}>LOGIN ACCESS</Text>
                    <Text
                      style={[
                        styles.credVal,
                        {
                          color: v.active
                            ? Colors.emeraldDark
                            : Colors.roseDark,
                        },
                      ]}
                    >
                      {v.active ? 'Active' : 'Locked'}
                    </Text>
                  </View>
                </View>

                {/* Action Footer */}
                <View style={styles.actionFooter}>
                  <Text style={styles.assignedOrdersText}>
                    Assigned: {assignedOrdersCount} Orders
                  </Text>
                  <View style={styles.reviewBtn}>
                    <Text style={styles.reviewBtnText}>
                      {vStatus === 'Approved'
                        ? 'View Profile'
                        : 'Review & Verify (Admin)'}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={14}
                      color={
                        vStatus === 'Approved'
                          ? Colors.navyDeep
                          : Colors.brandBlue
                      }
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.offWhite,
  },
  heroHeader: {
    backgroundColor: Colors.navyDeep,
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  topHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  greetingSub: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.amberGold,
    letterSpacing: 0.6,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  onboardBtn: {
    backgroundColor: Colors.amberGold,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  onboardBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  kpiItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  kpiLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  kpiDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    padding: 0,
  },
  filterStrip: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filterScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: Colors.offWhite,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statusChipActive: {
    backgroundColor: Colors.navyDeep,
    borderColor: Colors.navyDeep,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.navyDeep,
  },
  statusChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.navyDeep,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  partnerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatarBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  partnerName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  vendorIdBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  vendorIdText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  ownerText: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  onboardingBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  onboardingBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  locationsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 10,
  },
  locationsLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  locationsText: {
    fontSize: 11,
    color: Colors.navyDeep,
    fontWeight: '600',
    flex: 1,
  },
  docCapabilityStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  stripItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  stripText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  stripDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 6,
  },
  credentialsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.offWhite,
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  credCell: {
    flex: 1,
  },
  credLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.textMuted,
  },
  credVal: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.navyDeep,
    marginTop: 1,
  },
  actionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  assignedOrdersText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
});
