import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Modal,
  FlatList,
  Alert,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../../src/components/AppHeader';
import { useAdminStore } from '../../../src/store/adminStore';
import { Colors, Shadows } from '../../../src/theme/colors';
import { OrderStatus } from '../../../src/types/models';
import { formatFileSize, summarizeCoverage } from '../../../src/utils/pdfUpload';

const STATUS_CHOICES: OrderStatus[] = [
  'Available',
  'Unassigned',
  'Upcoming',
  'Completed',
  'Cancelled',
];

const CANCEL_REASONS = [
  'Customer Requested',
  'Duplicate Booking',
  'Price Issue',
  'No Vendor Available',
];

function parseLocationMeta(meta?: string) {
  if (!meta) return { floor: '0', lift: 'Yes', parking: '0 Meters' };
  const parts = meta.split('|').map(p => p.trim());
  const floor = parts[0]?.replace(/^Floor\s*/i, '') || '0';
  const liftStr = (parts[1] || '').toLowerCase();
  const lift =
    liftStr.includes('absent') || liftStr.includes('no') ? 'No' : 'Yes';
  const parking = parts[2] || '0 Meters';
  return { floor, lift, parking };
}

function getInitials(name?: string): string {
  if (!name) return 'C';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Vendor Order Details Screen
 * Polished logistics UI with Hero Summary, Visual Route Timeline,
 * Customer Card, Inventory, Schedule & Fare Breakdown, and Dispatch Controls.
 */
export default function AdminOrderDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const getOrderById = useAdminStore(state => state.getOrderById);
  const vendors = useAdminStore(state => state.vendors);
  const admins = useAdminStore(state => state.admins);
  const canManageOrders = useAdminStore(state => state.canManageOrders);
  const updateOrder = useAdminStore(state => state.updateOrder);
  const updateOrderStatus = useAdminStore(state => state.updateOrderStatus);
  const assignOrderVendor = useAdminStore(state => state.assignOrderVendor);

  const bookingId = Array.isArray(id) ? id[0] : id || '';
  const order = getOrderById(bookingId);

  const [copied, setCopied] = useState(false);
  const [supervisorDraft, setSupervisorDraft] = useState(
    order?.supervisor_name || ''
  );
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [cancelReason, setCancelReason] = useState(
    order?.cancellation_reason || ''
  );
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<OrderStatus | null>(null);
  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [supervisorSearch, setSupervisorSearch] = useState('');
  const [supervisorModalOpen, setSupervisorModalOpen] = useState(false);

  if (!order) {
    return (
      <View style={styles.screen}>
        <AppHeader title="Order Not Found" showBack />
        <View style={styles.notFoundBox}>
          <Ionicons
            name="document-text-outline"
            size={46}
            color={Colors.textMuted}
          />
          <Text style={styles.notFoundTitle}>Order Not Found</Text>
          <Text style={styles.notFoundSub}>
            Booking ID "{bookingId}" could not be found.
          </Text>
        </View>
      </View>
    );
  }

  const showToast = (msg: string) => {
    setActionBanner(msg);
    setTimeout(() => setActionBanner(null), 3500);
  };

  const handleCopyBookingId = async () => {
    try {
      await Clipboard.setStringAsync(order.booking_id);
    } catch {
      // Ignore clipboard errors on unsupported environments
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAssignPartner = async (vId: string) => {
    await assignOrderVendor(
      order.booking_id,
      vId,
      supervisorDraft.trim() ? supervisorDraft.trim() : null
    );
    const vName =
      vId === 'AVAILABLE'
        ? 'Open Vendor Queue'
        : vendors.find(v => v.vendor_id === vId)?.trade_name ||
          vendors.find(v => v.vendor_id === vId)?.name ||
          vId;
    showToast(`Order assigned to ${vName}`);
  };

  const handleSelectSupervisor = async (supervisorName: string | null) => {
    setSupervisorDraft(supervisorName || '');
    await assignOrderVendor(
      order.booking_id,
      order.vendor_id,
      supervisorName
    );
    showToast(
      supervisorName
        ? `Supervisor assigned: ${supervisorName}`
        : 'Supervisor unassigned'
    );
  };

  const handleStatusChange = async (nextStatus: OrderStatus) => {
    if (updatingStatus) return;
    if (nextStatus === 'Cancelled') {
      setCancelError(null);
      setShowCancelBox(true);
      return;
    }
    setShowCancelBox(false);
    setCancelError(null);
    setUpdatingStatus(nextStatus);
    try {
      await updateOrderStatus(order.booking_id, nextStatus);
      showToast(`Order status updated to ${nextStatus}`);
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (updatingStatus) return;
    if (!cancelReason.trim()) {
      setCancelError('Please enter or select a cancellation reason.');
      return;
    }
    setCancelError(null);
    setUpdatingStatus('Cancelled');
    try {
      await updateOrder(order.booking_id, {
        status: 'Cancelled',
        cancellation_reason: cancelReason.trim(),
      });
      setShowCancelBox(false);
      showToast('Order marked as Cancelled.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const supervisorAdmins = admins.filter(
    a => a.active && a.role === 'Supervisor'
  );
  const matchingSupervisors = supervisorAdmins.filter(a => {
    const q = supervisorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.admin_id.toLowerCase().includes(q) ||
      (a.mobile && a.mobile.toLowerCase().includes(q)) ||
      (a.email && a.email.toLowerCase().includes(q))
    );
  });

  const matchingVendors = vendors.filter(v => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return true;
    const covCities = [
      ...(v.operating_locations || []),
      ...(v.service_coverage?.intra_city_cities || []),
      ...(v.service_coverage?.inter_city_pickup_cities || []),
      ...(v.service_coverage?.inter_city_delivery_cities || []),
    ];
    return (
      v.name.toLowerCase().includes(q) ||
      (v.trade_name && v.trade_name.toLowerCase().includes(q)) ||
      v.vendor_id.toLowerCase().includes(q) ||
      (v.mobile && v.mobile.toLowerCase().includes(q)) ||
      covCities.some(c => c.toLowerCase().includes(q))
    );
  });

  const isTransport = order.order_type === 'Transport';
  const serviceName = isTransport ? 'Transportation' : 'Packers and Movers';
  const pickupMeta = parseLocationMeta(order.pickup_meta);
  const dropMeta = parseLocationMeta(order.drop_meta);
  const assignedVendor = vendors.find(v => v.vendor_id === order.vendor_id);

  const distanceKm = order.distance_km || 0;
  const ratePerKm = order.rate_per_km || 0;
  const transportCharges =
    order.transport_charges ||
    (distanceKm > 0 && ratePerKm > 0
      ? Math.round(distanceKm * ratePerKm)
      : isTransport
        ? order.vendor_payout || order.quoted_amount || 0
        : 0);

  const packingCharges = order.packing_charges || 0;
  const materialCharges = order.material_charges || 0;
  const addonCharges = order.addon_charges || 0;
  const itemizedPackersTotal =
    packingCharges + materialCharges + addonCharges + (order.transport_charges || 0);
  const packersTotalCharges =
    order.total_vendor_charges ||
    (itemizedPackersTotal > 0 ? itemizedPackersTotal : 0) ||
    order.vendor_payout ||
    order.quoted_amount ||
    0;
  const heroPrimaryAmount = isTransport ? transportCharges : packersTotalCharges;

  const packingTypeLabel = order.packing_type || 'Standard';
  const inventoryList = order.materials_to_take || [];
  const addonServices = order.addon_services || [];
  const hasLoadingContacts = Boolean(
    order.loading_contact?.name ||
      order.loading_contact?.mobile ||
      order.unloading_contact?.name ||
      order.unloading_contact?.mobile
  );

  const getStatusStyle = (status: OrderStatus) => {
    switch (status) {
      case 'Completed':
        return {
          bg: 'rgba(16, 185, 129, 0.2)',
          border: Colors.emerald,
          text: '#34D399',
        };
      case 'Upcoming':
        return {
          bg: 'rgba(59, 130, 246, 0.2)',
          border: '#60A5FA',
          text: '#93C5FD',
        };
      case 'Unassigned':
        return {
          bg: 'rgba(244, 63, 94, 0.2)',
          border: Colors.rose,
          text: '#FDA4AF',
        };
      case 'Cancelled':
        return {
          bg: 'rgba(244, 63, 94, 0.22)',
          border: Colors.rose,
          text: '#FDA4AF',
        };
      case 'Available':
      default:
        return {
          bg: 'rgba(245, 158, 11, 0.22)',
          border: Colors.amberGold,
          text: '#FCD34D',
        };
    }
  };

  const statusStyle = getStatusStyle(order.status);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <AppHeader
        title="Vendor Order"
        subtitle={serviceName}
        showBack
        rightElement={
          canManageOrders() ? (
            <TouchableOpacity
              style={styles.headerEditBtn}
              onPress={() =>
                router.push(
                  `/orders/create?editId=${encodeURIComponent(
                    order.booking_id
                  )}`
                )
              }
            >
              <Ionicons name="create-outline" size={15} color="#FFFFFF" />
              <Text style={styles.headerEditText}>Edit</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {actionBanner && (
          <View style={styles.toastBanner}>
            <Ionicons
              name="checkmark-circle"
              size={18}
              color={Colors.emeraldDark}
            />
            <Text style={styles.toastText}>{actionBanner}</Text>
          </View>
        )}

        {/* ============================================================ */}
        {/* EXECUTIVE NAVY HERO SUMMARY CARD                             */}
        {/* ============================================================ */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.heroLeft}>
              <View
                style={[
                  styles.heroIconBadge,
                  isTransport
                    ? styles.heroIconTransport
                    : styles.heroIconPackers,
                ]}
              >
                <MaterialCommunityIcons
                  name={isTransport ? 'truck-fast' : 'package-variant-closed'}
                  size={22}
                  color="#FFFFFF"
                />
              </View>
              <View style={{ flex: 1 }}>
                <TouchableOpacity
                  style={styles.copyIdRow}
                  onPress={handleCopyBookingId}
                  activeOpacity={0.75}
                >
                  <Text style={styles.heroBookingId}>{order.booking_id}</Text>
                  <View style={styles.copyPill}>
                    <Ionicons
                      name={copied ? 'checkmark' : 'copy-outline'}
                      size={11}
                      color={copied ? '#34D399' : '#CBD5E1'}
                    />
                    <Text
                      style={[
                        styles.copyPillText,
                        copied && { color: '#34D399' },
                      ]}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </Text>
                  </View>
                </TouchableOpacity>
                <Text style={styles.heroServiceName}>{serviceName}</Text>
              </View>
            </View>

            <View
              style={[
                styles.heroStatusPill,
                {
                  backgroundColor: statusStyle.bg,
                  borderColor: statusStyle.border,
                },
              ]}
            >
              <Text
                style={[styles.heroStatusText, { color: statusStyle.text }]}
              >
                {order.status}
              </Text>
            </View>
          </View>

          {/* 3-Column KPI Metrics inside Hero */}
          <View style={styles.heroMetricsRow}>
            <View style={styles.heroMetricItem}>
              <Text style={styles.heroMetricLabel}>
                {isTransport ? 'TOTAL FARE' : 'TOTAL CHARGES'}
              </Text>
              <Text style={[styles.heroMetricValue, { color: '#34D399' }]}>
                ₹{heroPrimaryAmount.toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.heroMetricDivider} />
            <View style={styles.heroMetricItem}>
              <Text style={styles.heroMetricLabel}>VOLUME</Text>
              <Text style={styles.heroMetricValue}>
                {order.total_volume_cft || 0} CFT
              </Text>
            </View>
            <View style={styles.heroMetricDivider} />
            <View style={styles.heroMetricItem}>
              <Text style={styles.heroMetricLabel}>DISTANCE</Text>
              <Text style={styles.heroMetricValue}>{distanceKm} km</Text>
            </View>
          </View>
        </View>

        {/* ============================================================ */}
        {/* 1. CUSTOMER CARD                                             */}
        {/* ============================================================ */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIconCircle}>
              <Ionicons name="person" size={14} color={Colors.brandBlue} />
            </View>
            <Text style={styles.cardHeaderTitle}>Customer Information</Text>
          </View>

          <View style={styles.customerProfileRow}>
            <View style={styles.customerAvatar}>
              <Text style={styles.customerAvatarText}>
                {getInitials(order.customer_name)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.customerNameText}>
                {order.customer_name || 'Customer'}
              </Text>
              <View style={styles.customerSubRow}>
                <Ionicons
                  name="call-outline"
                  size={13}
                  color={Colors.brandBlue}
                />
                <Text style={styles.customerPhoneText}>
                  {order.customer_mobile || 'Not provided'}
                </Text>
              </View>
            </View>
            {!!order.customer_id && (
              <View style={styles.idBadge}>
                <Text style={styles.idBadgeText}>{order.customer_id}</Text>
              </View>
            )}
          </View>
        </View>

        {/* ============================================================ */}
        {/* 2. VISUAL ROUTE TIMELINE (PICKUP -> DROP)                    */}
        {/* ============================================================ */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIconCircle}>
              <Ionicons name="navigate" size={14} color={Colors.brandBlue} />
            </View>
            <Text style={styles.cardHeaderTitle}>Pickup & Drop Route</Text>
          </View>

          <View style={styles.timelineWrap}>
            {/* Pickup Node */}
            <View style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={styles.pickupNodeOuter}>
                  <View style={styles.pickupNodeInner} />
                </View>
                <View style={styles.timelineLine} />
              </View>

              <View style={styles.timelineContent}>
                <Text style={styles.locationTag}>PICKUP LOCATION</Text>
                <Text style={styles.locationAddress}>
                  {order.pickup_address || 'Not provided'}
                </Text>
                <View style={styles.metaPillRow}>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons
                      name="elevator-passenger-outline"
                      size={12}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.metaPillText}>
                      Lift: {pickupMeta.lift}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons
                      name="stairs"
                      size={12}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.metaPillText}>
                      Floor: {pickupMeta.floor}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <Ionicons
                      name="car-outline"
                      size={12}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.metaPillText}>
                      {pickupMeta.parking}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Drop Node */}
            <View style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={styles.dropNodeOuter}>
                  <View style={styles.dropNodeInner} />
                </View>
              </View>

              <View style={[styles.timelineContent, { paddingBottom: 0 }]}>
                <Text style={styles.locationTag}>DROP LOCATION</Text>
                <Text style={styles.locationAddress}>
                  {order.drop_address || 'Not provided'}
                </Text>
                <View style={styles.metaPillRow}>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons
                      name="elevator-passenger-outline"
                      size={12}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.metaPillText}>
                      Lift: {dropMeta.lift}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons
                      name="stairs"
                      size={12}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.metaPillText}>
                      Floor: {dropMeta.floor}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <Ionicons
                      name="car-outline"
                      size={12}
                      color={Colors.textSecondary}
                    />
                    <Text style={styles.metaPillText}>{dropMeta.parking}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* ============================================================ */}
        {/* 3A. LOADING & UNLOADING CONTACTS (TRANSPORTATION)            */}
        {/* ============================================================ */}
        {isTransport && hasLoadingContacts && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardIconCircle}>
                <Ionicons name="people" size={14} color={Colors.brandBlue} />
              </View>
              <Text style={styles.cardHeaderTitle}>
                Loading & Unloading Contacts
              </Text>
            </View>

            {(order.loading_contact?.name || order.loading_contact?.mobile) && (
              <View
                style={[
                  styles.infoRow,
                  !(
                    order.unloading_contact?.name ||
                    order.unloading_contact?.mobile
                  ) && { borderBottomWidth: 0 },
                ]}
              >
                <Text style={styles.infoLabel}>Loading Contact</Text>
                <Text style={styles.infoValue}>
                  {[order.loading_contact?.name, order.loading_contact?.mobile]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            )}

            {(order.unloading_contact?.name ||
              order.unloading_contact?.mobile) && (
              <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.infoLabel}>Unloading Contact</Text>
                <Text style={styles.infoValue}>
                  {[
                    order.unloading_contact?.name,
                    order.unloading_contact?.mobile,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ============================================================ */}
        {/* 3B. INVENTORY PDF & ITEMS (PACKERS & MOVERS OR IF PRESENT)   */}
        {/* ============================================================ */}
        {(!isTransport ||
          inventoryList.length > 0 ||
          Boolean(order.inventory_pdf_url) ||
          Boolean(order.survey_file_name)) && (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.cardHeader}>
                <View style={styles.cardIconCircle}>
                  <MaterialCommunityIcons
                    name="file-pdf-box"
                    size={15}
                    color={Colors.brandBlue}
                  />
                </View>
                <Text style={styles.cardHeaderTitle}>Inventory List</Text>
              </View>
              {(order.total_volume_cft || 0) > 0 && (
                <View style={styles.cftPill}>
                  <Text style={styles.cftPillText}>
                    {order.total_volume_cft} CFT
                  </Text>
                </View>
              )}
            </View>

            {(Boolean(order.inventory_pdf_url) || Boolean(order.survey_file_name)) && (
              <View style={styles.inventoryPdfCard}>
                <View style={styles.inventoryPdfIconBox}>
                  <MaterialCommunityIcons
                    name="file-pdf-box"
                    size={24}
                    color="#DC2626"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inventoryPdfName} numberOfLines={2}>
                    {order.survey_file_name || 'Inventory_List.pdf'}
                  </Text>
                  <Text style={styles.inventoryPdfMeta}>
                    {order.inventory_pdf_size
                      ? `${formatFileSize(order.inventory_pdf_size)} · `
                      : ''}
                    {order.inventory_pdf_url
                      ? 'Stored in Google Drive'
                      : 'Drive link unavailable'}
                  </Text>
                </View>
                {Boolean(order.inventory_pdf_url) && (
                  <TouchableOpacity
                    style={styles.viewPdfBtn}
                    onPress={async () => {
                      try {
                        await Linking.openURL(order.inventory_pdf_url!);
                      } catch {
                        Alert.alert(
                          'Cannot Open PDF',
                          'Unable to open the Google Drive PDF link.'
                        );
                      }
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name="eye-outline"
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.viewPdfBtnText}>View PDF</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {inventoryList.length === 0 &&
            !order.inventory_pdf_url &&
            !order.survey_file_name ? (
              <Text style={styles.emptyNote}>
                No inventory PDF or items listed.
              </Text>
            ) : (
              inventoryList.map((item, idx) => (
                <View
                  key={`${item.item_id || item.material}-${idx}`}
                  style={[
                    styles.infoRow,
                    idx === inventoryList.length - 1 && {
                      borderBottomWidth: 0,
                    },
                  ]}
                >
                  <Text style={styles.infoValueLeft}>{item.material}</Text>
                  <View style={styles.qtyChip}>
                    <Text style={styles.qtyBadgeText}>{item.quantity}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* ============================================================ */}
        {/* 4. SCHEDULE, VEHICLE/PACKING & FARE BREAKDOWN                */}
        {/* ============================================================ */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardIconCircle}>
              <Ionicons name="calendar" size={14} color={Colors.brandBlue} />
            </View>
            <Text style={styles.cardHeaderTitle}>
              {isTransport
                ? 'Schedule, Vehicle & Fare'
                : 'Schedule, Packing & Charges'}
            </Text>
          </View>

          {!isTransport && !!order.package_name && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Package</Text>
              <Text style={styles.infoValue}>{order.package_name}</Text>
            </View>
          )}

          {!isTransport &&
            !!order.service_category &&
            order.service_category !== 'Default' && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Service Category</Text>
                <Text style={styles.infoValue}>{order.service_category}</Text>
              </View>
            )}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>
              {isTransport
                ? 'Transportation Date & Time'
                : 'Shifting Date & Time'}
            </Text>
            <Text style={styles.infoValue}>
              {order.trip_datetime || order.shifting_date || 'TBD'}
            </Text>
          </View>

          {!!order.delivery_date && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Delivery Date</Text>
              <Text style={styles.infoValue}>{order.delivery_date}</Text>
            </View>
          )}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>
              {isTransport ? 'Vehicle Selected' : 'Packing Type'}
            </Text>
            <View style={styles.packingBadge}>
              <Text style={styles.packingBadgeText}>
                {isTransport
                  ? order.vehicle_type || '14 Ft Truck'
                  : packingTypeLabel}
              </Text>
            </View>
          </View>

          {isTransport && !!order.vehicle_number && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Vehicle Number</Text>
              <Text style={styles.infoValue}>{order.vehicle_number}</Text>
            </View>
          )}

          {!isTransport && !!order.vehicle_type && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Vehicle Type</Text>
              <Text style={styles.infoValue}>{order.vehicle_type}</Text>
            </View>
          )}

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Distance</Text>
            <Text style={styles.infoValue}>{distanceKm} km</Text>
          </View>

          {isTransport && ratePerKm > 0 && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Rate per Km</Text>
              <Text style={styles.infoValue}>₹{ratePerKm}/km</Text>
            </View>
          )}

          {addonServices.length > 0 && (
            <View style={{ paddingVertical: 10 }}>
              <Text style={styles.subFieldLabel}>ADDONS</Text>
              <View style={styles.chipWrap}>
                {addonServices.map((addon, idx) => (
                  <View key={`${addon}-${idx}`} style={styles.packingBadge}>
                    <Text style={styles.packingBadgeText}>{addon}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {!isTransport && packingCharges > 0 && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Packing Charges</Text>
              <Text style={styles.infoValue}>
                ₹{packingCharges.toLocaleString('en-IN')}
              </Text>
            </View>
          )}

          {!isTransport && materialCharges > 0 && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Material Charges</Text>
              <Text style={styles.infoValue}>
                ₹{materialCharges.toLocaleString('en-IN')}
              </Text>
            </View>
          )}

          {addonCharges > 0 && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Add-on Charges</Text>
              <Text style={styles.infoValue}>
                ₹{addonCharges.toLocaleString('en-IN')}
              </Text>
            </View>
          )}

          <View style={styles.totalChargeBox}>
            <View>
              <Text style={styles.totalChargeLabel}>
                {isTransport ? 'Total Fare' : 'Amount to Collect'}
              </Text>
              {isTransport && distanceKm > 0 && ratePerKm > 0 && (
                <Text style={styles.totalChargeFormula}>
                  {distanceKm} km × ₹{ratePerKm}/km
                </Text>
              )}
            </View>
            <Text style={styles.totalChargeAmount}>
              ₹{heroPrimaryAmount.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>

        {/* ============================================================ */}
        {/* 5. DISPATCH & VENDOR ASSIGNMENT                              */}
        {/* ============================================================ */}
        {canManageOrders() && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardIconCircle}>
                <Ionicons
                  name="shield-checkmark"
                  size={14}
                  color={Colors.brandBlue}
                />
              </View>
              <Text style={styles.cardHeaderTitle}>
                Dispatch & Vendor Assignment
              </Text>
            </View>

            <View style={styles.rowBetween}>
              <Text style={styles.subFieldLabel}>ORDER STATUS</Text>
              {updatingStatus && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                  <ActivityIndicator size="small" color={Colors.brandBlue} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: Colors.brandBlue }}>
                    Updating...
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.chipWrap}>
              {STATUS_CHOICES.map(st => {
                const active =
                  st === 'Cancelled'
                    ? order.status === 'Cancelled' || showCancelBox
                    : order.status === st && !showCancelBox;
                const isCancelChip = st === 'Cancelled';
                const isThisLoading = updatingStatus === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[
                      styles.chip,
                      active &&
                        (isCancelChip
                          ? styles.chipCancelActive
                          : styles.chipActive),
                      updatingStatus !== null && !isThisLoading && { opacity: 0.6 },
                    ]}
                    onPress={() => handleStatusChange(st)}
                    disabled={updatingStatus !== null}
                  >
                    {isThisLoading ? (
                      <ActivityIndicator
                        size="small"
                        color={active ? '#FFFFFF' : Colors.brandBlue}
                      />
                    ) : (
                      <Text
                        style={[
                          styles.chipText,
                          active &&
                            (isCancelChip
                              ? styles.chipCancelTextActive
                              : styles.chipTextActive),
                        ]}
                      >
                        {st}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Saved Cancellation Reason */}
            {order.status === 'Cancelled' &&
              !!order.cancellation_reason &&
              !showCancelBox && (
                <View style={styles.cancelledBanner}>
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={Colors.roseDark}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cancelledBannerTitle}>
                      Cancellation Reason
                    </Text>
                    <Text style={styles.cancelledBannerText}>
                      {order.cancellation_reason}
                    </Text>
                  </View>
                </View>
              )}

            {/* Inline Cancellation Form */}
            {showCancelBox && (
              <View style={styles.cancelFormBox}>
                <Text style={styles.cancelFormTitle}>
                  Cancel Order — Reason Required
                </Text>
                <View style={styles.chipWrap}>
                  {CANCEL_REASONS.map(reason => {
                    const selected = cancelReason === reason;
                    return (
                      <TouchableOpacity
                        key={reason}
                        style={[
                          styles.chip,
                          selected && styles.chipCancelActive,
                        ]}
                        onPress={() => {
                          setCancelReason(reason);
                          setCancelError(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selected && styles.chipCancelTextActive,
                          ]}
                        >
                          {reason}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TextInput
                  style={[styles.supervisorInput, { marginTop: 10 }]}
                  value={cancelReason}
                  onChangeText={t => {
                    setCancelReason(t);
                    setCancelError(null);
                  }}
                  placeholder="Enter cancellation reason..."
                  placeholderTextColor={Colors.textMuted}
                />

                {cancelError && (
                  <Text style={styles.cancelErrorText}>{cancelError}</Text>
                )}

                <View style={styles.cancelActionsRow}>
                  <TouchableOpacity
                    style={styles.cancelDismissBtn}
                    onPress={() => {
                      setShowCancelBox(false);
                      setCancelError(null);
                    }}
                  >
                    <Text style={styles.cancelDismissText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.confirmCancelBtn,
                      updatingStatus === 'Cancelled' && { opacity: 0.75 },
                    ]}
                    onPress={handleConfirmCancel}
                    disabled={updatingStatus !== null}
                  >
                    {updatingStatus === 'Cancelled' ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="close-circle" size={15} color="#FFFFFF" />
                    )}
                    <Text style={styles.confirmCancelText}>
                      {updatingStatus === 'Cancelled'
                        ? 'Cancelling...'
                        : 'Confirm Cancel Order'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <Text style={styles.subFieldLabel}>ASSIGNED VENDOR</Text>
            <View style={styles.assignedVendorCard}>
              <View style={styles.vendorAvatar}>
                <Ionicons
                  name={assignedVendor ? 'business' : 'globe-outline'}
                  size={16}
                  color={Colors.brandBlue}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.assignedVendorText} numberOfLines={1}>
                  {assignedVendor
                    ? assignedVendor.trade_name || assignedVendor.name
                    : 'Open for Vendors'}
                </Text>
                <Text style={styles.assignedVendorSub}>
                  {assignedVendor
                    ? `${assignedVendor.vendor_id}${
                        assignedVendor.mobile
                          ? ` · ${assignedVendor.mobile}`
                          : ''
                      }`
                    : 'Visible in Vendor Available Queue'}
                </Text>
              </View>
              {assignedVendor && (
                <TouchableOpacity
                  style={styles.unassignPill}
                  onPress={() => handleAssignPartner('AVAILABLE')}
                >
                  <Text style={styles.unassignLink}>Unassign</Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={[styles.subFieldLabel, { marginTop: 12 }]}>
              SUPERVISOR
            </Text>
            <TouchableOpacity
              style={styles.vendorSearchTrigger}
              onPress={() => setSupervisorModalOpen(true)}
              activeOpacity={0.75}
            >
              <Ionicons
                name="person-outline"
                size={16}
                color={Colors.brandBlue}
              />
              <Text
                style={[
                  styles.vendorSearchTriggerText,
                  !supervisorDraft && { color: Colors.textMuted },
                ]}
                numberOfLines={1}
              >
                {supervisorDraft || 'Select Supervisor (optional)...'}
              </Text>
              {supervisorDraft ? (
                <TouchableOpacity
                  onPress={() => handleSelectSupervisor(null)}
                  hitSlop={8}
                >
                  <Ionicons
                    name="close-circle"
                    size={17}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              ) : (
                <Ionicons
                  name="chevron-down"
                  size={16}
                  color={Colors.textMuted}
                />
              )}
            </TouchableOpacity>

            {/* Search & Select Vendor (Modal Trigger) */}
            <TouchableOpacity
              style={styles.vendorSearchTrigger}
              onPress={() => setVendorModalOpen(true)}
              activeOpacity={0.75}
            >
              <Ionicons
                name="search-outline"
                size={16}
                color={Colors.brandBlue}
              />
              <Text style={styles.vendorSearchTriggerText}>
                {assignedVendor
                  ? 'Change / Search Vendor...'
                  : 'Search and select vendor...'}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={Colors.textMuted}
              />
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Vendor Search & Select Modal */}
      <Modal
        visible={vendorModalOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => {
          setVendorSearch('');
          setVendorModalOpen(false);
        }}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.modalIconBadge}>
                  <Ionicons
                    name="business"
                    size={18}
                    color={Colors.brandBlue}
                  />
                </View>
                <View>
                  <Text style={styles.modalTitle}>Assign Vendor</Text>
                  <Text style={styles.modalSubtitle}>
                    Search by vendor name, ID, mobile, or city
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setVendorSearch('');
                  setVendorModalOpen(false);
                }}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchBox}>
              <Ionicons
                name="search-outline"
                size={16}
                color={Colors.textMuted}
              />
              <TextInput
                style={styles.modalSearchInput}
                value={vendorSearch}
                onChangeText={setVendorSearch}
                placeholder="Search vendor..."
                placeholderTextColor={Colors.textMuted}
                autoCorrect={false}
              />
              {vendorSearch.length > 0 && (
                <TouchableOpacity onPress={() => setVendorSearch('')}>
                  <Ionicons
                    name="close-circle"
                    size={17}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              )}
            </View>

            <FlatList
              data={matchingVendors}
              keyExtractor={item => item.vendor_id}
              keyboardShouldPersistTaps="handled"
              style={styles.modalList}
              contentContainerStyle={styles.modalListContent}
              ListEmptyComponent={
                <Text style={styles.emptyVendorText}>
                  No vendors match "{vendorSearch}".
                </Text>
              }
              renderItem={({ item: v }) => {
                const isSelected = order.vendor_id === v.vendor_id;
                const cov = summarizeCoverage(
                  v.service_coverage,
                  v.operating_locations
                );
                return (
                  <TouchableOpacity
                    style={[
                      styles.vendorOptionRow,
                      isSelected && styles.vendorOptionRowActive,
                    ]}
                    onPress={() => {
                      handleAssignPartner(v.vendor_id);
                      setVendorSearch('');
                      setVendorModalOpen(false);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Text style={styles.vendorOptionName}>
                          {v.trade_name || v.name}
                        </Text>
                        <View
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor: v.active
                              ? Colors.emeraldLight
                              : Colors.roseLight,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 9,
                              fontWeight: '800',
                              color: v.active
                                ? Colors.emeraldDark
                                : Colors.roseDark,
                            }}
                          >
                            {v.active ? 'Active' : 'Locked'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.vendorOptionMeta}>
                        {v.vendor_id}
                        {v.mobile ? ` · ${v.mobile}` : ''}
                      </Text>
                      <Text
                        style={[
                          styles.vendorOptionMeta,
                          { color: Colors.brandBlue, marginTop: 2 },
                        ]}
                        numberOfLines={1}
                      >
                        {cov.shortLine}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={Colors.brandBlue}
                      />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Supervisor Search & Select Modal */}
      <Modal
        visible={supervisorModalOpen}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => {
          setSupervisorSearch('');
          setSupervisorModalOpen(false);
        }}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.modalIconBadge}>
                  <Ionicons
                    name="person"
                    size={18}
                    color={Colors.brandBlue}
                  />
                </View>
                <View>
                  <Text style={styles.modalTitle}>Select Supervisor</Text>
                  <Text style={styles.modalSubtitle}>
                    Admins with role Supervisor ({supervisorAdmins.length})
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setSupervisorSearch('');
                  setSupervisorModalOpen(false);
                }}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchBox}>
              <Ionicons
                name="search-outline"
                size={16}
                color={Colors.textMuted}
              />
              <TextInput
                style={styles.modalSearchInput}
                value={supervisorSearch}
                onChangeText={setSupervisorSearch}
                placeholder="Search supervisor by name, ID, mobile..."
                placeholderTextColor={Colors.textMuted}
                autoCorrect={false}
              />
              {supervisorSearch.length > 0 && (
                <TouchableOpacity onPress={() => setSupervisorSearch('')}>
                  <Ionicons
                    name="close-circle"
                    size={17}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>
              )}
            </View>

            <FlatList
              data={matchingSupervisors}
              keyExtractor={item => item.admin_id}
              keyboardShouldPersistTaps="handled"
              style={styles.modalList}
              contentContainerStyle={styles.modalListContent}
              ListEmptyComponent={
                <Text style={styles.emptyVendorText}>
                  {supervisorAdmins.length === 0
                    ? 'No active admins with role "Supervisor" found. Add one in Account → Admin Users.'
                    : `No supervisors match "${supervisorSearch}".`}
                </Text>
              }
              renderItem={({ item: adm }) => {
                const isSelected =
                  supervisorDraft.trim().toLowerCase() ===
                  adm.name.trim().toLowerCase();
                return (
                  <TouchableOpacity
                    style={[
                      styles.vendorOptionRow,
                      isSelected && styles.vendorOptionRowActive,
                    ]}
                    onPress={() => {
                      handleSelectSupervisor(adm.name);
                      setSupervisorSearch('');
                      setSupervisorModalOpen(false);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.vendorOptionName}>{adm.name}</Text>
                      <Text style={styles.vendorOptionMeta}>
                        {adm.admin_id}
                        {adm.mobile ? ` · ${adm.mobile}` : ''}
                        {adm.email ? ` · ${adm.email}` : ''}
                      </Text>
                    </View>
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={19}
                        color={Colors.brandBlue}
                      />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.brandBlue,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  headerEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  notFoundBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  notFoundTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 10,
  },
  notFoundSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.emeraldLight,
    borderWidth: 1,
    borderColor: Colors.emerald,
    borderRadius: 12,
    padding: 12,
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.emeraldDark,
  },
  // Executive Navy Hero Card
  heroCard: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 18,
    padding: 16,
    ...Shadows.elevated,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  heroIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIconTransport: {
    backgroundColor: Colors.brandBlue,
  },
  heroIconPackers: {
    backgroundColor: Colors.indigoAccent,
  },
  copyIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroBookingId: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  copyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.navyElevated,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  copyPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  heroServiceName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 3,
  },
  heroStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  heroStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.navyElevated,
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 14,
  },
  heroMetricItem: {
    flex: 1,
    alignItems: 'center',
  },
  heroMetricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  heroMetricValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 3,
  },
  heroMetricDivider: {
    width: 1,
    height: 26,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
  },
  // Cards
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },
  cardIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  // Customer Card
  customerProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  customerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.brandBlueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerAvatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  customerNameText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  customerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  customerPhoneText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  idBadge: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  idBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  // Visual Route Timeline
  timelineWrap: {
    paddingLeft: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timelineRail: {
    alignItems: 'center',
    width: 18,
  },
  pickupNodeOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.emeraldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  pickupNodeInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.emerald,
  },
  dropNodeOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.roseLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  dropNodeInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.rose,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: Colors.border,
    marginVertical: 4,
    minHeight: 38,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 16,
  },
  locationTag: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  locationAddress: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginTop: 3,
    lineHeight: 20,
  },
  metaPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  // Info Rows & Inventory
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    gap: 12,
  },
  infoLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'right',
    flexShrink: 1,
  },
  infoValueLeft: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
  },
  cftPill: {
    backgroundColor: Colors.navyDeep,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 12,
  },
  cftPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  inventoryPdfCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  inventoryPdfIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inventoryPdfName: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  inventoryPdfMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  viewPdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.brandBlue,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  viewPdfBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  qtyChip: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
  },
  qtyBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  emptyNote: {
    fontSize: 13,
    color: Colors.textMuted,
    paddingVertical: 6,
  },
  packingBadge: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  packingBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  totalChargeBox: {
    marginTop: 12,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    borderLeftWidth: 4,
    borderLeftColor: Colors.brandBlue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalChargeLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  totalChargeFormula: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.brandBlueDark,
    marginTop: 2,
  },
  totalChargeAmount: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  // Dispatch & Vendor Assignment
  subFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 7,
  },
  assignedVendorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  vendorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignedVendorText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  assignedVendorSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  unassignPill: {
    backgroundColor: Colors.roseLight,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  unassignLink: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.roseDark,
  },
  supervisorInput: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.brandBlueDark,
    fontWeight: '700',
  },
  chipCancelActive: {
    backgroundColor: Colors.roseLight,
    borderColor: Colors.roseDark,
  },
  chipCancelTextActive: {
    color: Colors.roseDark,
    fontWeight: '700',
  },
  cancelledBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.roseLight,
    borderWidth: 1,
    borderColor: Colors.rose,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  cancelledBannerTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.roseDark,
    textTransform: 'uppercase',
  },
  cancelledBannerText: {
    fontSize: 13,
    color: Colors.navyDeep,
    fontWeight: '600',
    marginTop: 2,
  },
  cancelFormBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.rose,
  },
  cancelFormTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.roseDark,
    marginBottom: 8,
  },
  cancelErrorText: {
    fontSize: 12,
    color: Colors.roseDark,
    fontWeight: '600',
    marginBottom: 8,
  },
  cancelActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelDismissBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelDismissText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  confirmCancelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.roseDark,
  },
  confirmCancelText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  vendorSearchTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  vendorSearchTriggerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '85%',
    paddingTop: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  modalSubtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 18,
    marginTop: 12,
    marginBottom: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  modalList: {
    maxHeight: 420,
  },
  modalListContent: {
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  vendorOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  vendorOptionRowActive: {
    backgroundColor: Colors.brandBlueLight,
  },
  vendorOptionName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  vendorOptionMeta: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  emptyVendorText: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
