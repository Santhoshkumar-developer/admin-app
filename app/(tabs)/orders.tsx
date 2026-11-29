import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Modal,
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
import { OrderStatus } from '../../src/types/models';

type AdminOrderFilter = 'All' | OrderStatus;
type ServiceOption = 'Transport' | 'PackersAndMovers';
type PackingOption = 'Standard' | 'Premium';
type DistanceOption = 'LOCAL' | 'LONG';
type SortOption = 'DEFAULT' | 'AMOUNT_DESC' | 'AMOUNT_ASC' | 'DISTANCE_DESC';
type FilterTabKey = 'service' | 'packing' | 'distance' | 'partner' | 'sort';

/**
 * Tab 1 - Restructured Order Dispatch Board
 * Compact header + Search & Filter Icon (opens Filter Modal with Apply)
 * Minimal, scannable order cards
 */
export default function AdminOrdersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 32 : 44
  );

  const currentAdmin = useAdminStore(state => state.currentAdmin);
  const orders = useAdminStore(state => state.orders);
  const vendors = useAdminStore(state => state.vendors);
  const isSyncing = useAdminStore(state => state.isSyncing);
  const syncWithGoogleSheet = useAdminStore(state => state.syncWithGoogleSheet);
  const canManageOrders = useAdminStore(state => state.canManageOrders);

  // Applied Filters (Multi-select arrays; empty = All)
  const [activeTab, setActiveTab] = useState<AdminOrderFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilters, setServiceFilters] = useState<ServiceOption[]>([]);
  const [packingFilters, setPackingFilters] = useState<PackingOption[]>([]);
  const [vendorFilters, setVendorFilters] = useState<string[]>([]);
  const [distanceFilters, setDistanceFilters] = useState<DistanceOption[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('DEFAULT');

  // Filter Modal & Draft State (applied only on "Apply Filters")
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [activeFilterTab, setActiveFilterTab] =
    useState<FilterTabKey>('service');
  const [partnerSearch, setPartnerSearch] = useState('');
  const [draftServices, setDraftServices] = useState<ServiceOption[]>([]);
  const [draftPackings, setDraftPackings] = useState<PackingOption[]>([]);
  const [draftVendors, setDraftVendors] = useState<string[]>([]);
  const [draftDistances, setDraftDistances] = useState<DistanceOption[]>([]);
  const [draftSort, setDraftSort] = useState<SortOption>('DEFAULT');

  const tabs: AdminOrderFilter[] = [
    'All',
    'Available',
    'Unassigned',
    'Upcoming',
    'Completed',
    'Cancelled',
  ];

  const activeFilterCount = useMemo(() => {
    return (
      serviceFilters.length +
      packingFilters.length +
      vendorFilters.length +
      distanceFilters.length +
      (sortBy !== 'DEFAULT' ? 1 : 0)
    );
  }, [serviceFilters, packingFilters, vendorFilters, distanceFilters, sortBy]);

  const toggleSelection = <T extends string>(list: T[], value: T): T[] => {
    return list.includes(value)
      ? list.filter(item => item !== value)
      : [...list, value];
  };

  const openFilterModal = () => {
    setDraftServices([...serviceFilters]);
    setDraftPackings([...packingFilters]);
    setDraftVendors([...vendorFilters]);
    setDraftDistances([...distanceFilters]);
    setDraftSort(sortBy);
    setPartnerSearch('');
    setActiveFilterTab('service');
    setFilterModalVisible(true);
  };

  const applyFilters = () => {
    setServiceFilters(draftServices);
    setPackingFilters(draftPackings);
    setVendorFilters(draftVendors);
    setDistanceFilters(draftDistances);
    setSortBy(draftSort);
    setFilterModalVisible(false);
  };

  const resetDraftFilters = () => {
    setDraftServices([]);
    setDraftPackings([]);
    setDraftVendors([]);
    setDraftDistances([]);
    setDraftSort('DEFAULT');
    setPartnerSearch('');
  };

  const clearAllAppliedFilters = () => {
    setServiceFilters([]);
    setPackingFilters([]);
    setVendorFilters([]);
    setDistanceFilters([]);
    setSortBy('DEFAULT');
    setSearchQuery('');
    setActiveTab('All');
  };

  const partnerOptions = useMemo(() => {
    const allPartners = [
      { id: 'OPEN', label: 'Open / Unassigned', sub: 'Available for vendors' },
      ...vendors.map(v => ({
        id: v.vendor_id,
        label: v.trade_name || v.name,
        sub: v.vendor_id,
      })),
    ];
    const q = partnerSearch.trim().toLowerCase();
    if (!q) return allPartners;
    return allPartners.filter(
      p =>
        p.label.toLowerCase().includes(q) ||
        p.sub.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [vendors, partnerSearch]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = orders.filter(o => {
      const matchesTab = activeTab === 'All' || o.status === activeTab;

      const matchesService =
        serviceFilters.length === 0 ||
        serviceFilters.some(sf => {
          if (sf === 'Transport') return o.order_type === 'Transport';
          if (sf === 'PackersAndMovers') {
            return o.order_type === 'PackersAndMovers' || !o.order_type;
          }
          return false;
        });

      const packingLower = (o.packing_type || '').toLowerCase();
      const matchesPacking =
        packingFilters.length === 0 ||
        packingFilters.some(pf => {
          if (pf === 'Standard') return packingLower.includes('standard');
          if (pf === 'Premium') {
            return (
              packingLower.includes('premium') ||
              packingLower.includes('triple')
            );
          }
          return false;
        });

      const matchesVendor =
        vendorFilters.length === 0 ||
        vendorFilters.some(vf =>
          vf === 'OPEN'
            ? o.vendor_id === 'UNASSIGNED' || o.vendor_id === 'AVAILABLE'
            : o.vendor_id === vf
        );

      const matchesDistance =
        distanceFilters.length === 0 ||
        distanceFilters.some(df => {
          if (df === 'LOCAL') return o.distance_km < 50;
          if (df === 'LONG') return o.distance_km >= 50;
          return false;
        });

      const matchesSearch =
        !q ||
        o.booking_id.toLowerCase().includes(q) ||
        (o.order_id && o.order_id.toLowerCase().includes(q)) ||
        (o.customer_name && o.customer_name.toLowerCase().includes(q)) ||
        (o.customer_mobile && o.customer_mobile.toLowerCase().includes(q)) ||
        o.pickup_address.toLowerCase().includes(q) ||
        o.drop_address.toLowerCase().includes(q);

      return (
        matchesTab &&
        matchesService &&
        matchesPacking &&
        matchesVendor &&
        matchesDistance &&
        matchesSearch
      );
    });

    if (sortBy === 'AMOUNT_DESC') {
      return [...list].sort(
        (a, b) =>
          (b.transport_charges || b.vendor_payout || 0) -
          (a.transport_charges || a.vendor_payout || 0)
      );
    }
    if (sortBy === 'AMOUNT_ASC') {
      return [...list].sort(
        (a, b) =>
          (a.transport_charges || a.vendor_payout || 0) -
          (b.transport_charges || b.vendor_payout || 0)
      );
    }
    if (sortBy === 'DISTANCE_DESC') {
      return [...list].sort((a, b) => (b.distance_km || 0) - (a.distance_km || 0));
    }
    return list;
  }, [
    orders,
    activeTab,
    serviceFilters,
    packingFilters,
    vendorFilters,
    distanceFilters,
    searchQuery,
    sortBy,
  ]);

  const upcomingCount = orders.filter(o => o.status === 'Upcoming').length;
  const openCount = orders.filter(
    o => o.status === 'Unassigned' || o.status === 'Available'
  ).length;
  const completedCount = orders.filter(o => o.status === 'Completed').length;

  const getVendorLabel = (vendorId: string) => {
    if (vendorId === 'UNASSIGNED' || vendorId === 'AVAILABLE') {
      return 'Open for Vendors';
    }
    const found = vendors.find(v => v.vendor_id === vendorId);
    return found ? found.trade_name || found.name : vendorId;
  };

  const getStatusBadgeStyle = (status: OrderStatus) => {
    switch (status) {
      case 'Completed':
        return {
          bg: Colors.emeraldLight,
          border: Colors.emerald,
          text: Colors.emeraldDark,
        };
      case 'Upcoming':
        return {
          bg: Colors.brandBlueLight,
          border: Colors.brandBlue,
          text: Colors.brandBlueDark,
        };
      case 'Unassigned':
        return {
          bg: Colors.roseLight,
          border: Colors.rose,
          text: Colors.roseDark,
        };
      case 'Cancelled':
        return {
          bg: Colors.roseLight,
          border: Colors.roseDark,
          text: Colors.roseDark,
        };
      case 'Available':
      default:
        return {
          bg: Colors.amberLight,
          border: Colors.amberGold,
          text: Colors.amberDark,
        };
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Compact Navy Hero Header */}
      <View style={[styles.heroHeader, { paddingTop: topInset + 10 }]}>
        <View style={styles.topHeaderRow}>
          <View style={styles.brandRow}>
            <CompanyLogo size={40} elevated />
            <View>
              <Text style={styles.greetingSub}>
                {currentAdmin.name} · {currentAdmin.role}
              </Text>
              <Text style={styles.headerTitle}>Order Dispatch Board</Text>
            </View>
          </View>

          {canManageOrders() && (
            <TouchableOpacity
              style={styles.createOrderBtn}
              onPress={() => router.push('/orders/create')}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={18} color={Colors.navyDeep} />
              <Text style={styles.createOrderBtnText}>New</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Compact KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiItem}>
            <Text style={styles.kpiValue}>{orders.length}</Text>
            <Text style={styles.kpiLabel}>Total</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiValue, { color: '#FBBF24' }]}>
              {openCount}
            </Text>
            <Text style={styles.kpiLabel}>Open</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiValue, { color: '#60A5FA' }]}>
              {upcomingCount}
            </Text>
            <Text style={styles.kpiLabel}>Upcoming</Text>
          </View>
          <View style={styles.kpiDivider} />
          <View style={styles.kpiItem}>
            <Text style={[styles.kpiValue, { color: '#34D399' }]}>
              {completedCount}
            </Text>
            <Text style={styles.kpiLabel}>Completed</Text>
          </View>
        </View>

        {/* Search Bar + Filter Icon Button */}
        <View style={styles.searchFilterRow}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={17} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search ID, customer, mobile, location..."
              placeholderTextColor="#94A3B8"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={17} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={[
              styles.filterIconBtn,
              activeFilterCount > 0 && styles.filterIconBtnActive,
            ]}
            onPress={openFilterModal}
            activeOpacity={0.85}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={activeFilterCount > 0 ? '#FFFFFF' : '#E2E8F0'}
            />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Single Slim Status Tabs Row */}
      <View style={styles.statusBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusTabsScroll}
        >
          {tabs.map(tab => {
            const isActive = activeTab === tab;
            const count =
              tab === 'All'
                ? orders.length
                : orders.filter(o => o.status === tab).length;
            return (
              <TouchableOpacity
                key={tab}
                style={[
                  styles.statusChip,
                  isActive && styles.statusChipActive,
                ]}
                onPress={() => setActiveTab(tab)}
              >
                <Text
                  style={[
                    styles.statusChipLabel,
                    isActive && styles.statusChipLabelActive,
                  ]}
                >
                  {tab} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {activeFilterCount > 0 && (
          <View style={styles.activeFilterStrip}>
            <Text style={styles.activeFilterText}>
              {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''}{' '}
              applied · {filteredOrders.length} result
              {filteredOrders.length === 1 ? '' : 's'}
            </Text>
            <TouchableOpacity onPress={clearAllAppliedFilters}>
              <Text style={styles.clearFilterLink}>Clear All</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Minimal Order List */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={syncWithGoogleSheet}
            tintColor={Colors.brandBlue}
          />
        }
      >
        {filteredOrders.length === 0 ? (
          <View style={styles.emptyCard}>
            <MaterialCommunityIcons
              name="clipboard-text-search-outline"
              size={40}
              color={Colors.brandBlue}
            />
            <Text style={styles.emptyTitle}>No Matching Orders</Text>
            <Text style={styles.emptySub}>
              Adjust your filters or create a new order.
            </Text>
            {(activeFilterCount > 0 || searchQuery.length > 0) && (
              <TouchableOpacity
                style={styles.emptyResetBtn}
                onPress={clearAllAppliedFilters}
              >
                <Text style={styles.emptyResetBtnText}>Reset Filters</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredOrders.map(order => {
            const badge = getStatusBadgeStyle(order.status);
            const isTransport = order.order_type === 'Transport';
            const displayAmount =
              order.transport_charges ||
              order.vendor_payout ||
              order.quoted_amount ||
              0;

            return (
              <TouchableOpacity
                key={order.booking_id}
                style={styles.orderCard}
                onPress={() => router.push(`/orders/${order.booking_id}`)}
                activeOpacity={0.85}
              >
                {/* Row 1: Booking ID + Service Tag | Status Badge */}
                <View style={styles.cardTopRow}>
                  <View style={styles.idServiceRow}>
                    <Text style={styles.bookingIdText}>{order.booking_id}</Text>
                    <View
                      style={[
                        styles.servicePill,
                        isTransport
                          ? styles.servicePillTransport
                          : styles.servicePillPackers,
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={isTransport ? 'truck-fast' : 'package-variant'}
                        size={11}
                        color={isTransport ? Colors.brandBlueDark : Colors.indigoAccent}
                      />
                      <Text
                        style={[
                          styles.servicePillText,
                          {
                            color: isTransport
                              ? Colors.brandBlueDark
                              : Colors.indigoAccent,
                          },
                        ]}
                      >
                        {isTransport ? 'Transport' : 'Packers'}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: badge.bg,
                        borderColor: badge.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.statusBadgeText, { color: badge.text }]}
                    >
                      {order.status}
                    </Text>
                  </View>
                </View>

                {/* Row 2: Customer & Date */}
                <View style={styles.customerDateRow}>
                  <Text style={styles.customerName} numberOfLines={1}>
                    {order.customer_name || 'Customer'}
                    {order.customer_mobile ? ` · ${order.customer_mobile}` : ''}
                  </Text>
                  <Text style={styles.dateText} numberOfLines={1}>
                    {order.shifting_date || order.trip_datetime}
                  </Text>
                </View>

                {/* Row 3: Minimal Route (Pickup -> Drop) */}
                <View style={styles.routeBox}>
                  <View style={styles.routeLine}>
                    <View style={styles.pickupDot} />
                    <Text style={styles.routeText} numberOfLines={1}>
                      {order.pickup_address || 'Pickup TBD'}
                    </Text>
                  </View>
                  <View style={styles.routeLine}>
                    <View style={styles.dropDot} />
                    <Text style={styles.routeText} numberOfLines={1}>
                      {order.drop_address || 'Drop TBD'}
                    </Text>
                  </View>
                </View>

                {/* Row 4: Compact Footer (Meta | Amount) */}
                <View style={styles.cardFooter}>
                  <Text style={styles.footerMeta} numberOfLines={1}>
                    {order.distance_km ? `${order.distance_km} km` : '0 km'}
                    {order.total_volume_cft
                      ? ` · ${order.total_volume_cft} CFT`
                      : ''}
                    {` · ${getVendorLabel(order.vendor_id)}`}
                  </Text>

                  <View style={styles.amountCluster}>
                    <Text style={styles.amountText}>
                      ₹{displayAmount.toLocaleString('en-IN')}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={15}
                      color={Colors.textMuted}
                    />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* ============================================================ */}
      {/* FILTER SCREEN (VERTICAL TAB MODAL)                           */}
      {/* ============================================================ */}
      <Modal
        visible={filterModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
            ]}
          >
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filter Orders</Text>
              <View style={styles.modalHeaderActions}>
                <TouchableOpacity onPress={resetDraftFilters}>
                  <Text style={styles.resetLink}>Reset All</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={() => setFilterModalVisible(false)}
                >
                  <Ionicons name="close" size={20} color={Colors.navyDeep} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Vertical Tab Split Body */}
            <View style={styles.verticalTabContainer}>
              {/* Left Vertical Tab Rail */}
              <View style={styles.verticalTabRail}>
                {(
                  [
                    {
                      key: 'service',
                      label: 'Service',
                      count: draftServices.length,
                    },
                    {
                      key: 'packing',
                      label: 'Packing',
                      count: draftPackings.length,
                    },
                    {
                      key: 'distance',
                      label: 'Distance',
                      count: draftDistances.length,
                    },
                    {
                      key: 'partner',
                      label: 'Partner',
                      count: draftVendors.length,
                    },
                    {
                      key: 'sort',
                      label: 'Sort By',
                      count: draftSort !== 'DEFAULT' ? 1 : 0,
                    },
                  ] as { key: FilterTabKey; label: string; count: number }[]
                ).map(tabItem => {
                  const isSelected = activeFilterTab === tabItem.key;
                  return (
                    <TouchableOpacity
                      key={tabItem.key}
                      style={[
                        styles.verticalTabItem,
                        isSelected && styles.verticalTabItemActive,
                      ]}
                      onPress={() => setActiveFilterTab(tabItem.key)}
                      activeOpacity={0.75}
                    >
                      {isSelected && <View style={styles.verticalTabIndicator} />}
                      <Text
                        style={[
                          styles.verticalTabLabel,
                          isSelected && styles.verticalTabLabelActive,
                        ]}
                        numberOfLines={1}
                      >
                        {tabItem.label}
                      </Text>
                      {tabItem.count > 0 && (
                        <View style={styles.verticalTabBadge}>
                          <Text style={styles.verticalTabBadgeText}>
                            {tabItem.count}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Right Filter Options Pane */}
              <View style={styles.verticalTabContent}>
                {activeFilterTab === 'service' && (
                  <ScrollView
                    contentContainerStyle={styles.optionListContent}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.paneHeaderRow}>
                      <Text style={styles.paneHeaderTitle}>Service Type</Text>
                      {draftServices.length > 0 && (
                        <TouchableOpacity onPress={() => setDraftServices([])}>
                          <Text style={styles.paneClearLink}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {(
                      [
                        { id: 'Transport', label: 'Transportation' },
                        { id: 'PackersAndMovers', label: 'Packers & Movers' },
                      ] as { id: ServiceOption; label: string }[]
                    ).map(opt => {
                      const checked = draftServices.includes(opt.id);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[
                            styles.checkboxRow,
                            checked && styles.checkboxRowActive,
                          ]}
                          onPress={() =>
                            setDraftServices(prev =>
                              toggleSelection(prev, opt.id)
                            )
                          }
                          activeOpacity={0.75}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              checked && styles.checkboxBoxChecked,
                            ]}
                          >
                            {checked && (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color="#FFFFFF"
                              />
                            )}
                          </View>
                          <Text
                            style={[
                              styles.checkboxLabel,
                              checked && styles.checkboxLabelActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                {activeFilterTab === 'packing' && (
                  <ScrollView
                    contentContainerStyle={styles.optionListContent}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.paneHeaderRow}>
                      <Text style={styles.paneHeaderTitle}>Packing Type</Text>
                      {draftPackings.length > 0 && (
                        <TouchableOpacity onPress={() => setDraftPackings([])}>
                          <Text style={styles.paneClearLink}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {(
                      [
                        { id: 'Standard', label: 'Standard' },
                        { id: 'Premium', label: 'Premium' },
                      ] as { id: PackingOption; label: string }[]
                    ).map(opt => {
                      const checked = draftPackings.includes(opt.id);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[
                            styles.checkboxRow,
                            checked && styles.checkboxRowActive,
                          ]}
                          onPress={() =>
                            setDraftPackings(prev =>
                              toggleSelection(prev, opt.id)
                            )
                          }
                          activeOpacity={0.75}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              checked && styles.checkboxBoxChecked,
                            ]}
                          >
                            {checked && (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color="#FFFFFF"
                              />
                            )}
                          </View>
                          <Text
                            style={[
                              styles.checkboxLabel,
                              checked && styles.checkboxLabelActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                {activeFilterTab === 'distance' && (
                  <ScrollView
                    contentContainerStyle={styles.optionListContent}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.paneHeaderRow}>
                      <Text style={styles.paneHeaderTitle}>Distance</Text>
                      {draftDistances.length > 0 && (
                        <TouchableOpacity onPress={() => setDraftDistances([])}>
                          <Text style={styles.paneClearLink}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {(
                      [
                        { id: 'LOCAL', label: 'Local (< 50 km)' },
                        { id: 'LONG', label: 'Long Distance (50+ km)' },
                      ] as { id: DistanceOption; label: string }[]
                    ).map(opt => {
                      const checked = draftDistances.includes(opt.id);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[
                            styles.checkboxRow,
                            checked && styles.checkboxRowActive,
                          ]}
                          onPress={() =>
                            setDraftDistances(prev =>
                              toggleSelection(prev, opt.id)
                            )
                          }
                          activeOpacity={0.75}
                        >
                          <View
                            style={[
                              styles.checkboxBox,
                              checked && styles.checkboxBoxChecked,
                            ]}
                          >
                            {checked && (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color="#FFFFFF"
                              />
                            )}
                          </View>
                          <Text
                            style={[
                              styles.checkboxLabel,
                              checked && styles.checkboxLabelActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}

                {activeFilterTab === 'partner' && (
                  <View style={styles.partnerTabWrap}>
                    <View style={styles.paneHeaderRow}>
                      <Text style={styles.paneHeaderTitle}>
                        Partner / Vendor
                      </Text>
                      {draftVendors.length > 0 && (
                        <TouchableOpacity onPress={() => setDraftVendors([])}>
                          <Text style={styles.paneClearLink}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {/* Partner Search Box */}
                    <View style={styles.partnerSearchBox}>
                      <Ionicons
                        name="search"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <TextInput
                        style={styles.partnerSearchInput}
                        value={partnerSearch}
                        onChangeText={setPartnerSearch}
                        placeholder="Search partner name or ID..."
                        placeholderTextColor={Colors.textMuted}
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

                    {/* Partner Checkbox List */}
                    <ScrollView
                      contentContainerStyle={styles.partnerListContent}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                    >
                      {partnerOptions.length === 0 ? (
                        <Text style={styles.partnerEmptyText}>
                          No partners match "{partnerSearch}"
                        </Text>
                      ) : (
                        partnerOptions.map(opt => {
                          const checked = draftVendors.includes(opt.id);
                          return (
                            <TouchableOpacity
                              key={opt.id}
                              style={[
                                styles.checkboxRow,
                                checked && styles.checkboxRowActive,
                              ]}
                              onPress={() =>
                                setDraftVendors(prev =>
                                  toggleSelection(prev, opt.id)
                                )
                              }
                              activeOpacity={0.75}
                            >
                              <View
                                style={[
                                  styles.checkboxBox,
                                  checked && styles.checkboxBoxChecked,
                                ]}
                              >
                                {checked && (
                                  <Ionicons
                                    name="checkmark"
                                    size={14}
                                    color="#FFFFFF"
                                  />
                                )}
                              </View>
                              <View style={styles.partnerOptionTextWrap}>
                                <Text
                                  style={[
                                    styles.checkboxLabel,
                                    checked && styles.checkboxLabelActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {opt.label}
                                </Text>
                                {opt.sub ? (
                                  <Text
                                    style={styles.partnerOptionSub}
                                    numberOfLines={1}
                                  >
                                    {opt.sub}
                                  </Text>
                                ) : null}
                              </View>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </ScrollView>
                  </View>
                )}

                {activeFilterTab === 'sort' && (
                  <ScrollView
                    contentContainerStyle={styles.optionListContent}
                    showsVerticalScrollIndicator={false}
                  >
                    <View style={styles.paneHeaderRow}>
                      <Text style={styles.paneHeaderTitle}>Sort By</Text>
                      {draftSort !== 'DEFAULT' && (
                        <TouchableOpacity
                          onPress={() => setDraftSort('DEFAULT')}
                        >
                          <Text style={styles.paneClearLink}>Clear</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {(
                      [
                        { id: 'DEFAULT', label: 'Newest First' },
                        { id: 'AMOUNT_DESC', label: 'Amount: High → Low' },
                        { id: 'AMOUNT_ASC', label: 'Amount: Low → High' },
                        { id: 'DISTANCE_DESC', label: 'Distance: High → Low' },
                      ] as { id: SortOption; label: string }[]
                    ).map(opt => {
                      const active = draftSort === opt.id;
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[
                            styles.checkboxRow,
                            active && styles.checkboxRowActive,
                          ]}
                          onPress={() => setDraftSort(opt.id)}
                          activeOpacity={0.75}
                        >
                          <View
                            style={[
                              styles.radioOuter,
                              active && styles.radioOuterActive,
                            ]}
                          >
                            {active && <View style={styles.radioInner} />}
                          </View>
                          <Text
                            style={[
                              styles.checkboxLabel,
                              active && styles.checkboxLabelActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            </View>

            {/* Modal Footer: Apply Button */}
            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelModalBtn}
                onPress={() => setFilterModalVisible(false)}
              >
                <Text style={styles.cancelModalBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyModalBtn}
                onPress={applyFilters}
                activeOpacity={0.85}
              >
                <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                <Text style={styles.applyModalBtnText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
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
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  greetingSub: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  createOrderBtn: {
    backgroundColor: Colors.amberGold,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  createOrderBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.navyElevated,
    borderRadius: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  kpiItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  kpiLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 1,
  },
  kpiDivider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  searchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.navyElevated,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
  },
  filterIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.navyElevated,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterIconBtnActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.brandOrange,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  statusBar: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statusTabsScroll: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: Colors.surfaceMuted,
  },
  statusChipActive: {
    backgroundColor: Colors.navyDeep,
  },
  statusChipLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  statusChipLabelActive: {
    color: '#FFFFFF',
  },
  activeFilterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  activeFilterText: {
    fontSize: 12,
    color: Colors.brandBlueDark,
    fontWeight: '600',
  },
  clearFilterLink: {
    fontSize: 12,
    color: Colors.roseDark,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 28,
    gap: 10,
  },
  orderCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.subtle,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  idServiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bookingIdText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  servicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  servicePillTransport: {
    backgroundColor: Colors.brandBlueLight,
  },
  servicePillPackers: {
    backgroundColor: Colors.indigoLight,
  },
  servicePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  customerDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  customerName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  routeBox: {
    backgroundColor: Colors.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 4,
    marginBottom: 8,
  },
  routeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pickupDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.emerald,
  },
  dropDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.rose,
  },
  routeText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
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
    color: Colors.textMuted,
  },
  amountCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  amountText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  emptyResetBtn: {
    marginTop: 14,
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  emptyResetBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  // Filter Modal Styles (Vertical Tabs)
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    height: '76%',
    minHeight: 460,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  resetLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.roseDark,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verticalTabContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  verticalTabRail: {
    width: 118,
    backgroundColor: Colors.surfaceMuted,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  verticalTabItem: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  verticalTabItemActive: {
    backgroundColor: Colors.surface,
  },
  verticalTabIndicator: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: Colors.brandBlue,
  },
  verticalTabLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  verticalTabLabelActive: {
    color: Colors.brandBlueDark,
    fontWeight: '800',
  },
  verticalTabBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.brandBlue,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    marginLeft: 4,
  },
  verticalTabBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  verticalTabContent: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  optionListContent: {
    padding: 14,
    gap: 10,
  },
  paneHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  paneHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  paneClearLink: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.roseDark,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  checkboxRowActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.textMuted,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  checkboxLabelActive: {
    color: Colors.brandBlueDark,
    fontWeight: '700',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.textMuted,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: Colors.brandBlue,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.brandBlue,
  },
  partnerTabWrap: {
    flex: 1,
    padding: 14,
  },
  partnerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 38,
    marginTop: 6,
    marginBottom: 10,
  },
  partnerSearchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  partnerListContent: {
    gap: 8,
    paddingBottom: 12,
  },
  partnerOptionTextWrap: {
    flex: 1,
  },
  partnerOptionSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  partnerEmptyText: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 24,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  cancelModalBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelModalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  applyModalBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.brandBlue,
  },
  applyModalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
