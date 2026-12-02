import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { CustomerFormModal } from '../../src/components/CustomerFormModal';
import { LoadingDots } from '../../src/components/LoadingDots';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  CustomerMaster,
  InventoryItem,
  MaterialToTake,
  OrderType,
} from '../../src/types/models';

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;
type PackingTier = 'Standard' | 'Premium';
type InventoryFilterMode = 'all' | 'selected';

interface SelectedInventoryEntry {
  item_id: string;
  name: string;
  volume_cft: number;
  quantity: number;
}

const STEP_META: { step: WizardStep; short: string; title: string }[] = [
  { step: 1, short: 'Customer', title: 'Customer Lookup' },
  { step: 2, short: 'Service', title: 'Service Selection' },
  { step: 3, short: 'Location', title: 'Pickup & Drop Locations' },
  { step: 4, short: 'Inventory', title: 'Inventory Items' },
  { step: 5, short: 'Schedule', title: 'Schedule, Packing & Charges' },
  { step: 6, short: 'Review', title: 'Booking Review' },
];

const TIME_SLOTS = [
  '08:00 AM',
  '09:00 AM',
  '11:00 AM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
];

const PARKING_DISTANCE_PRESETS = ['0 Meters', '20 Meters', '50 Meters', '100 Meters'];

const VEHICLE_TYPE_OPTIONS = [
  'Tata Ace / 1 Ton',
  'Pickup / 1.5 Ton',
  '14 Ft Truck',
  '17 Ft Truck',
  '19 Ft Truck',
  '24 Ft Container',
  '32 Ft Container',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const HOURS_12 = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
];
const MINUTE_STEPS = ['00', '15', '30', '45'];

function parseDdMmYyyy(dateStr: string): Date {
  const parts = dateStr.split('-').map(n => parseInt(n, 10));
  if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
    return new Date(parts[2], parts[1] - 1, parts[0]);
  }
  return new Date();
}

function formatDdMmYyyy(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function parseTime12(timeStr: string): {
  hour: string;
  minute: string;
  period: 'AM' | 'PM';
} {
  const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (match) {
    return {
      hour: match[1].padStart(2, '0'),
      minute: match[2].padStart(2, '0'),
      period: match[3].toUpperCase() === 'PM' ? 'PM' : 'AM',
    };
  }
  return { hour: '09', minute: '00', period: 'AM' };
}

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function formatDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function getInitials(name?: string): string {
  if (!name || !name.trim()) return 'C';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function parseExistingInventory(
  materials: MaterialToTake[] | undefined,
  inventoryCatalog: InventoryItem[]
): SelectedInventoryEntry[] {
  if (!materials || materials.length === 0) return [];
  return materials.map((m, idx) => {
    const matched = inventoryCatalog.find(
      inv =>
        (m.item_id && inv.item_id === m.item_id) ||
        inv.name.toLowerCase() === m.material.toLowerCase()
    );
    const parsedQty = parseInt(String(m.quantity).replace(/[^\d]/g, ''), 10);
    return {
      item_id: matched?.item_id || m.item_id || `ITEM-${idx + 1}`,
      name: matched?.name || m.material,
      volume_cft: matched?.volume_cft ?? 10,
      quantity: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1,
    };
  });
}

/**
 * 6-Step Order Creation & Edit Wizard
 * Screen 1: Customer lookup by mobile number (+ Customer Master Creation Modal)
 * Screen 2: Service selection (Transportation / Packers and Movers)
 * Screen 3: Location selection (Pickup & Drop route & access logistics)
 * Screen 4: Inventory items addition with search, quantity, live Total CFT & View Inventory Modal
 * Screen 5: Shifting Date & Time, Packing Type / Vehicle, Transport Charges (km * rate)
 * Screen 6: Booking Review with per-section Edit & Submit (published as Available to vendors)
 */
export default function CreateEditOrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { editId } = useLocalSearchParams<{ editId?: string }>();

  const getOrderById = useAdminStore(state => state.getOrderById);
  const customers = useAdminStore(state => state.customers);
  const inventory = useAdminStore(state => state.inventory);
  const vehicles = useAdminStore(state => state.vehicles);
  const createOrder = useAdminStore(state => state.createOrder);
  const updateOrder = useAdminStore(state => state.updateOrder);

  const isEditMode = Boolean(editId);
  const existingOrder = editId ? getOrderById(String(editId)) : undefined;

  // Wizard Navigation
  const [step, setStep] = useState<WizardStep>(isEditMode ? 6 : 1);
  const [returnToReview, setReturnToReview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // -------------------------------------------------------------
  // SCREEN 1: Customer Lookup + Shared Customer Master Modal
  // -------------------------------------------------------------
  const [mobileQuery, setMobileQuery] = useState(
    existingOrder?.customer_mobile
      ? normalizeDigits(existingOrder.customer_mobile).slice(-10)
      : ''
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    existingOrder?.customer_id || ''
  );
  const [customerName, setCustomerName] = useState(
    existingOrder?.customer_name || ''
  );
  const [customerMobile, setCustomerMobile] = useState(
    existingOrder?.customer_mobile || ''
  );
  const [customerModalVisible, setCustomerModalVisible] = useState(false);
  const [customerModalInitialMobile, setCustomerModalInitialMobile] = useState('');

  // -------------------------------------------------------------
  // SCREEN 2: Service Selection
  // -------------------------------------------------------------
  const [orderType, setOrderType] = useState<OrderType | null>(
    existingOrder?.order_type || null
  );

  // -------------------------------------------------------------
  // SCREEN 3: Location Selection
  // -------------------------------------------------------------
  const parseMeta = (meta?: string) => {
    if (!meta) return { floor: '', lift: true, distance: '' };
    const parts = meta.split('|').map(p => p.trim());
    const floor = parts[0]?.replace(/^Floor\s*/i, '') || '';
    const liftStr = (parts[1] || '').toLowerCase();
    const lift = !liftStr.includes('absent') && !liftStr.includes('no');
    const distance = parts[2] || '';
    return { floor, lift, distance };
  };

  const initialPickupMeta = parseMeta(existingOrder?.pickup_meta);
  const initialDropMeta = parseMeta(existingOrder?.drop_meta);

  const [pickupLocation, setPickupLocation] = useState(
    existingOrder?.pickup_address || ''
  );
  const [pickupLiftAvailable, setPickupLiftAvailable] = useState<boolean>(
    initialPickupMeta.lift
  );
  const [pickupFloorNo, setPickupFloorNo] = useState(initialPickupMeta.floor);
  const [pickupParkingDistance, setPickupParkingDistance] = useState(
    initialPickupMeta.distance
  );

  const [dropLocation, setDropLocation] = useState(
    existingOrder?.drop_address || ''
  );
  const [dropLiftAvailable, setDropLiftAvailable] = useState<boolean>(
    initialDropMeta.lift
  );
  const [dropFloorNo, setDropFloorNo] = useState(initialDropMeta.floor);
  const [dropParkingDistance, setDropParkingDistance] = useState(
    initialDropMeta.distance
  );

  // -------------------------------------------------------------
  // SCREEN 4: Inventory Items + View Inventory Modal Popup
  // -------------------------------------------------------------
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFilterMode, setInventoryFilterMode] =
    useState<InventoryFilterMode>('all');
  const [viewInventoryModalVisible, setViewInventoryModalVisible] =
    useState(false);
  const [selectedItems, setSelectedItems] = useState<SelectedInventoryEntry[]>(
    () => parseExistingInventory(existingOrder?.materials_to_take, inventory)
  );

  // -------------------------------------------------------------
  // SCREEN 5: Schedule, Packing Type & Transportation Charges
  // -------------------------------------------------------------
  const [shiftingDate, setShiftingDate] = useState(
    existingOrder?.shifting_date || formatDateOffset(1)
  );
  const [shiftingTime, setShiftingTime] = useState(() => {
    if (existingOrder?.trip_datetime) {
      const match = existingOrder.trip_datetime.match(
        /\b\d{1,2}:\d{2}\s?(?:AM|PM|am|pm)\b/
      );
      if (match) return match[0].toUpperCase();
    }
    return '09:00 AM';
  });

  // Date & Time Picker Modals
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = parseDdMmYyyy(existingOrder?.shifting_date || formatDateOffset(1));
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [draftHour, setDraftHour] = useState('09');
  const [draftMinute, setDraftMinute] = useState('00');
  const [draftPeriod, setDraftPeriod] = useState<'AM' | 'PM'>('AM');

  const openDatePicker = () => {
    const d = parseDdMmYyyy(shiftingDate);
    setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    setDatePickerVisible(true);
  };

  const openTimePicker = () => {
    const parsed = parseTime12(shiftingTime);
    setDraftHour(parsed.hour);
    setDraftMinute(parsed.minute);
    setDraftPeriod(parsed.period);
    setTimePickerVisible(true);
  };

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [calendarMonth]);

  const [packingType, setPackingType] = useState<PackingTier>(() => {
    const existing = (existingOrder?.packing_type || '').toLowerCase();
    return existing.includes('premium') || existing.includes('triple')
      ? 'Premium'
      : 'Standard';
  });
  const [vehicleType, setVehicleType] = useState(
    existingOrder?.vehicle_type || '14 Ft Truck'
  );
  const [vehicleDropdownOpen, setVehicleDropdownOpen] = useState(false);
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [manualCft, setManualCft] = useState(
    existingOrder?.total_volume_cft ? String(existingOrder.total_volume_cft) : ''
  );
  const [distanceKm, setDistanceKm] = useState(
    existingOrder?.distance_km ? String(existingOrder.distance_km) : ''
  );
  const [ratePerKm, setRatePerKm] = useState(
    existingOrder?.rate_per_km ? String(existingOrder.rate_per_km) : '18'
  );

  // -------------------------------------------------------------
  // Derived Values
  // -------------------------------------------------------------
  const activeCustomers = useMemo(
    () => customers.filter(c => c.active && !c.is_deleted),
    [customers]
  );

  const selectedCustomerRecord = useMemo(
    () =>
      activeCustomers.find(c => c.customer_id === selectedCustomerId) || null,
    [activeCustomers, selectedCustomerId]
  );

  const normalizedQuery = normalizeDigits(mobileQuery);

  const matchingCustomers = useMemo(() => {
    if (!normalizedQuery) return [];
    return activeCustomers.filter(c =>
      normalizeDigits(c.mobile).includes(normalizedQuery)
    );
  }, [activeCustomers, normalizedQuery]);

  const recentDirectoryCustomers = useMemo(
    () => activeCustomers.slice(0, 6),
    [activeCustomers]
  );

  const activeInventory = useMemo(
    () => inventory.filter(i => i.active && !i.is_deleted),
    [inventory]
  );

  const selectedIdsSet = useMemo(
    () => new Set(selectedItems.map(i => i.item_id)),
    [selectedItems]
  );

  const filteredInventory = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return activeInventory.filter(item => {
      if (
        inventoryFilterMode === 'selected' &&
        !selectedIdsSet.has(item.item_id)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.item_id.toLowerCase().includes(q)
      );
    });
  }, [activeInventory, inventorySearch, inventoryFilterMode, selectedIdsSet]);

  const totalCft = useMemo(
    () =>
      selectedItems.reduce(
        (sum, item) => sum + item.volume_cft * item.quantity,
        0
      ),
    [selectedItems]
  );

  const totalItemUnits = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems]
  );

  const parsedDistance = Number(distanceKm) || 0;
  const parsedRate = Number(ratePerKm) || 0;
  const transportCharges = Math.round(parsedDistance * parsedRate);

  const isTransportFlow = orderType === 'Transport';
  const effectiveCft = isTransportFlow ? Number(manualCft) || 0 : totalCft;

  const visibleSteps = useMemo(
    () =>
      isTransportFlow
        ? STEP_META.filter(s => s.step !== 4).map(s =>
            s.step === 5
              ? { ...s, short: 'Vehicle & Fare', title: 'CFT, Vehicle & Total Fare' }
              : s
          )
        : STEP_META,
    [isTransportFlow]
  );

  const currentStepIndex = Math.max(
    0,
    visibleSteps.findIndex(s => s.step === step)
  );
  const currentStepInfo = visibleSteps[currentStepIndex] || STEP_META[step - 1];

  const routeReadyCount =
    (pickupLocation.trim() ? 1 : 0) + (dropLocation.trim() ? 1 : 0);

  // -------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------
  const goToStep = (target: WizardStep, fromReview = false) => {
    setErrorMsg(null);
    setReturnToReview(fromReview);
    setStep(target);
  };

  const openCustomerCreationModal = (prefillMobile = '') => {
    setErrorMsg(null);
    setCustomerModalInitialMobile(prefillMobile);
    setCustomerModalVisible(true);
  };

  const handleSelectCustomer = (cust: CustomerMaster) => {
    setErrorMsg(null);
    setSelectedCustomerId(cust.customer_id);
    setCustomerName(cust.name);
    setCustomerMobile(
      cust.mobile.startsWith('+') ? cust.mobile : `+91 ${cust.mobile}`
    );
    if (!pickupLocation.trim() && cust.address) {
      setPickupLocation(
        `${cust.address}${cust.city ? `, ${cust.city}` : ''}${
          cust.pincode ? ` - ${cust.pincode}` : ''
        }`
      );
    }
    if (returnToReview) {
      setReturnToReview(false);
      setStep(6);
    } else {
      setStep(2);
    }
  };

  const handleSwapLocations = () => {
    const tmpLoc = pickupLocation;
    const tmpLift = pickupLiftAvailable;
    const tmpFloor = pickupFloorNo;
    const tmpDist = pickupParkingDistance;

    setPickupLocation(dropLocation);
    setPickupLiftAvailable(dropLiftAvailable);
    setPickupFloorNo(dropFloorNo);
    setPickupParkingDistance(dropParkingDistance);

    setDropLocation(tmpLoc);
    setDropLiftAvailable(tmpLift);
    setDropFloorNo(tmpFloor);
    setDropParkingDistance(tmpDist);
  };

  const handleSelectService = (type: OrderType) => {
    setErrorMsg(null);
    setOrderType(type);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(6);
    } else {
      setStep(3);
    }
  };

  const getItemQty = (itemId: string): number => {
    const found = selectedItems.find(i => i.item_id === itemId);
    return found ? found.quantity : 0;
  };

  const updateInventoryQty = (
    item: Pick<InventoryItem, 'item_id' | 'name' | 'volume_cft'>,
    delta: number
  ) => {
    setSelectedItems(prev => {
      const existing = prev.find(i => i.item_id === item.item_id);
      if (!existing) {
        if (delta <= 0) return prev;
        return [
          ...prev,
          {
            item_id: item.item_id,
            name: item.name,
            volume_cft: item.volume_cft,
            quantity: delta,
          },
        ];
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter(i => i.item_id !== item.item_id);
      }
      return prev.map(i =>
        i.item_id === item.item_id ? { ...i, quantity: nextQty } : i
      );
    });
  };

  const removeSelectedItem = (itemId: string) => {
    setSelectedItems(prev => prev.filter(i => i.item_id !== itemId));
  };

  const validateAndNext = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (!customerName.trim() || !customerMobile.trim()) {
        setErrorMsg('Please search and select a customer to continue.');
        return;
      }
    } else if (step === 2) {
      if (!orderType) {
        setErrorMsg('Please select a service type to continue.');
        return;
      }
    } else if (step === 3) {
      if (!pickupLocation.trim() || !dropLocation.trim()) {
        setErrorMsg('Please enter both Pickup Location and Drop Location.');
        return;
      }
    } else if (step === 4) {
      if (selectedItems.length === 0) {
        setErrorMsg('Please add at least one inventory item.');
        return;
      }
    } else if (step === 5) {
      if (!shiftingDate.trim() || !shiftingTime.trim()) {
        setErrorMsg('Please enter Shifting Date and Time.');
        return;
      }
      if (isTransportFlow && effectiveCft <= 0) {
        setErrorMsg('Please enter a valid CFT number.');
        return;
      }
      if (parsedDistance <= 0 || parsedRate <= 0) {
        setErrorMsg(
          'Please enter valid Distance (km) and Rate per Km to calculate Total Fare.'
        );
        return;
      }
    }

    if (returnToReview) {
      setReturnToReview(false);
      setStep(6);
    } else if (step === 3 && isTransportFlow) {
      setStep(5);
    } else if (step < 6) {
      setStep((step + 1) as WizardStep);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(6);
      return;
    }
    if (step === 5 && isTransportFlow) {
      setStep(3);
    } else if (step > 1) {
      setStep((step - 1) as WizardStep);
    } else {
      router.back();
    }
  };

  const handleSubmitOrder = async () => {
    setErrorMsg(null);
    if (!customerName.trim() || !customerMobile.trim()) {
      setErrorMsg('Customer details are missing.');
      return;
    }
    if (!orderType) {
      setErrorMsg('Service type is missing.');
      return;
    }
    if (!pickupLocation.trim() || !dropLocation.trim()) {
      setErrorMsg('Pickup and Drop locations are required.');
      return;
    }

    const materialsPayload: MaterialToTake[] = selectedItems.map(item => ({
      item_id: item.item_id,
      material: item.name,
      quantity: `${item.quantity} Nos`,
    }));

    const combinedTripDatetime = `${shiftingDate.trim()} ${shiftingTime.trim()}`;
    const serviceLabel =
      orderType === 'Transport' ? 'Transportation' : 'Packers and Movers';
    const pickupMetaStr = `${pickupFloorNo.trim() || '0'} | ${
      pickupLiftAvailable ? 'Lift Available' : 'Lift Absent'
    } | ${pickupParkingDistance.trim() || '0 Meters'}`;
    const dropMetaStr = `${dropFloorNo.trim() || '0'} | ${
      dropLiftAvailable ? 'Lift Available' : 'Lift Absent'
    } | ${dropParkingDistance.trim() || '0 Meters'}`;

    setIsSaving(true);
    try {
      if (isEditMode && editId) {
        await updateOrder(editId, {
          order_type: orderType,
          customer_id: selectedCustomerId || undefined,
          customer_name: customerName.trim(),
          customer_mobile: customerMobile.trim(),
          pickup_address: pickupLocation.trim(),
          pickup_meta: pickupMetaStr,
          drop_address: dropLocation.trim(),
          drop_meta: dropMetaStr,
          materials_to_take: isTransportFlow ? [] : materialsPayload,
          total_volume_cft: effectiveCft,
          shifting_date: shiftingDate.trim(),
          trip_datetime: combinedTripDatetime,
          packing_type: orderType === 'Transport' ? undefined : packingType,
          vehicle_type: orderType === 'Transport' ? vehicleType : undefined,
          distance_km: parsedDistance,
          rate_per_km: parsedRate,
          transport_charges: transportCharges,
          vendor_payout: transportCharges,
          quoted_amount: transportCharges,
          amount_to_collect: transportCharges,
          package_name:
            orderType === 'Transport'
              ? `${vehicleType} Transport`
              : `${serviceLabel} (${packingType})`,
          service_category: serviceLabel,
        });
        router.replace(`/orders/${editId}`);
      } else {
        const created = await createOrder({
          vendor_id: 'AVAILABLE',
          status: 'Available',
          order_type: orderType,
          customer_id: selectedCustomerId || undefined,
          customer_name: customerName.trim(),
          customer_mobile: customerMobile.trim(),
          pickup_address: pickupLocation.trim(),
          pickup_meta: pickupMetaStr,
          drop_address: dropLocation.trim(),
          drop_meta: dropMetaStr,
          materials_to_take: isTransportFlow ? [] : materialsPayload,
          total_volume_cft: effectiveCft,
          shifting_date: shiftingDate.trim(),
          trip_datetime: combinedTripDatetime,
          packing_type: orderType === 'Transport' ? undefined : packingType,
          vehicle_type: orderType === 'Transport' ? vehicleType : undefined,
          distance_km: parsedDistance,
          rate_per_km: parsedRate,
          transport_charges: transportCharges,
          vendor_payout: transportCharges,
          quoted_amount: transportCharges,
          amount_to_collect: transportCharges,
          package_name:
            orderType === 'Transport'
              ? `${vehicleType} Transport`
              : `${serviceLabel} (${packingType})`,
          service_category: serviceLabel,
        });
        router.replace(`/orders/${created.booking_id}`);
      }
    } catch (err: any) {
      setIsSaving(false);
      setErrorMsg(err?.message || 'Failed to submit order.');
    }
  };

  // Helper to render a rich customer card row
  const renderCustomerRow = (cust: CustomerMaster) => {
    const isSelected = selectedCustomerId === cust.customer_id;
    return (
      <TouchableOpacity
        key={cust.customer_id}
        style={[
          styles.customerRow,
          isSelected && styles.customerRowSelected,
        ]}
        onPress={() => handleSelectCustomer(cust)}
        activeOpacity={0.82}
      >
        <View
          style={[
            styles.customerAvatar,
            isSelected && styles.customerAvatarSelected,
          ]}
        >
          <Text
            style={[
              styles.customerAvatarInitials,
              isSelected && { color: Colors.white },
            ]}
          >
            {getInitials(cust.name)}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.customerNameLine}>
            <Text style={styles.customerNameText} numberOfLines={1}>
              {cust.name}
            </Text>
            <View style={styles.typeChip}>
              <Text style={styles.typeChipText}>{cust.customer_type}</Text>
            </View>
          </View>
          <View style={styles.customerMetaLine}>
            <Ionicons
              name="call-outline"
              size={12}
              color={Colors.brandBlue}
            />
            <Text style={styles.customerPhoneText}>+91 {cust.mobile}</Text>
            <Text style={styles.metaDot}>•</Text>
            <Text style={styles.customerIdMini}>{cust.customer_id}</Text>
          </View>
          {!!(cust.address || cust.city) && (
            <View style={styles.customerAddrLine}>
              <Ionicons
                name="location-outline"
                size={12}
                color={Colors.textMuted}
              />
              <Text style={styles.customerAddrText} numberOfLines={1}>
                {cust.address ? `${cust.address}, ` : ''}
                {cust.city}
              </Text>
            </View>
          )}
        </View>
        <View
          style={[
            styles.selectArrowPill,
            isSelected && styles.selectArrowPillActive,
          ]}
        >
          <Ionicons
            name={isSelected ? 'checkmark' : 'chevron-forward'}
            size={15}
            color={isSelected ? Colors.white : Colors.brandBlue}
          />
        </View>
      </TouchableOpacity>
    );
  };

  // -------------------------------------------------------------
  // Render
  // -------------------------------------------------------------
  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <AppHeader
        title={isEditMode ? 'Edit Order' : 'Create New Order'}
        subtitle={`Step ${currentStepIndex + 1} of ${visibleSteps.length} · ${
          currentStepInfo.title
        }`}
        showBack
      />

      {/* Compact Step Progress Bar */}
      <View style={styles.stepperWrap}>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(
                  ((currentStepIndex + 1) / visibleSteps.length) * 100
                )}%`,
              },
            ]}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stepperRow}
        >
          {visibleSteps.map((s, idx) => {
            const isActive = step === s.step;
            const isDone = step > s.step;
            return (
              <TouchableOpacity
                key={s.step}
                style={[
                  styles.stepPill,
                  isActive && styles.stepPillActive,
                  isDone && styles.stepPillDone,
                ]}
                onPress={() => {
                  if (isDone || isEditMode) goToStep(s.step);
                }}
                activeOpacity={isDone || isEditMode ? 0.75 : 1}
              >
                <View
                  style={[
                    styles.stepDot,
                    isActive && styles.stepDotActive,
                    isDone && styles.stepDotDone,
                  ]}
                >
                  {isDone ? (
                    <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                  ) : (
                    <Text
                      style={[
                        styles.stepDotText,
                        isActive && styles.stepDotTextActive,
                      ]}
                    >
                      {idx + 1}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    isActive && styles.stepLabelActive,
                    isDone && styles.stepLabelDone,
                  ]}
                >
                  {s.short}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {errorMsg && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={Colors.roseDark} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 1: CUSTOMER LOOKUP BY MOBILE NUMBER                   */}
        {/* ============================================================ */}
        {step === 1 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Customer Lookup Hero Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View style={[styles.heroIconBadge, styles.heroIconBlue]}>
                    <Ionicons name="people" size={20} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>CUSTOMER MASTER</Text>
                    <Text style={styles.heroTitle}>Find or Add Customer</Text>
                  </View>
                </View>
                <View style={styles.heroCountPill}>
                  <Text style={styles.heroCountText}>
                    {activeCustomers.length} Active
                  </Text>
                </View>
              </View>

              <Text style={styles.heroSubtitle}>
                Search by 10-digit mobile number to link an existing profile or
                create a new customer record.
              </Text>

              {/* Dark Navy Integrated Phone Search Box */}
              <View style={styles.heroSearchBox}>
                <View style={styles.countryCodePill}>
                  <Text style={styles.countryCodeText}>+91</Text>
                </View>
                <TextInput
                  style={styles.heroSearchInput}
                  value={mobileQuery}
                  onChangeText={text => {
                    setMobileQuery(text);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter mobile number (e.g. 9876543210)"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                  maxLength={15}
                />
                {mobileQuery.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setMobileQuery('')}
                    hitSlop={8}
                  >
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.heroFooterRow}>
                <View style={styles.heroStatusInline}>
                  <Ionicons
                    name={
                      normalizedQuery.length === 0
                        ? 'search-outline'
                        : matchingCustomers.length > 0
                          ? 'checkmark-circle'
                          : 'alert-circle'
                    }
                    size={14}
                    color={
                      normalizedQuery.length === 0
                        ? '#94A3B8'
                        : matchingCustomers.length > 0
                          ? '#34D399'
                          : '#FCD34D'
                    }
                  />
                  <Text style={styles.heroStatusText}>
                    {normalizedQuery.length === 0
                      ? 'Type mobile or pick below'
                      : matchingCustomers.length > 0
                        ? `${matchingCustomers.length} matching customer${
                            matchingCustomers.length > 1 ? 's' : ''
                          } found`
                        : 'Mobile not registered yet'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.heroGoldBtn}
                  onPress={() => openCustomerCreationModal(normalizedQuery)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="add" size={15} color={Colors.navyDeep} />
                  <Text style={styles.heroGoldBtnText}>New Customer</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Currently Selected Customer Banner */}
            {customerName !== '' && (
              <View style={styles.selectedCustomerCard}>
                <View style={styles.selectedBadgeRow}>
                  <View style={styles.selectedPill}>
                    <Ionicons
                      name="checkmark-circle"
                      size={13}
                      color={Colors.emeraldDark}
                    />
                    <Text style={styles.selectedPillText}>
                      SELECTED CUSTOMER
                    </Text>
                  </View>
                  {!!selectedCustomerId && (
                    <View style={styles.idTagBadge}>
                      <Text style={styles.idTagBadgeText}>
                        {selectedCustomerId}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.selectedCustomerRow}>
                  <View style={styles.selectedAvatar}>
                    <Text style={styles.selectedAvatarText}>
                      {getInitials(customerName)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectedCustomerName}>
                      {customerName}
                    </Text>
                    <View style={styles.customerMetaLine}>
                      <Ionicons
                        name="call-outline"
                        size={13}
                        color={Colors.emeraldDark}
                      />
                      <Text style={styles.selectedCustomerPhone}>
                        {customerMobile}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.continueChipBtn}
                    onPress={validateAndNext}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.continueChipBtnText}>Use</Text>
                    <Ionicons
                      name="arrow-forward"
                      size={13}
                      color={Colors.white}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Matching Customers List */}
            {normalizedQuery.length > 0 && matchingCustomers.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <View style={styles.cardIconCircle}>
                      <Ionicons
                        name="checkmark-done"
                        size={15}
                        color={Colors.brandBlue}
                      />
                    </View>
                    <Text style={styles.cardHeaderTitle}>
                      Matching Customers ({matchingCustomers.length})
                    </Text>
                  </View>
                  <Text style={styles.hintText}>Tap to select</Text>
                </View>

                <View style={{ gap: 10 }}>
                  {matchingCustomers.map(renderCustomerRow)}
                </View>
              </View>
            )}

            {/* Not Found -> Opens Exact Customer Master Creation Modal */}
            {normalizedQuery.length > 0 && matchingCustomers.length === 0 && (
              <View style={styles.notFoundCard}>
                <View style={styles.notFoundIconCircle}>
                  <Ionicons
                    name="person-add"
                    size={26}
                    color={Colors.amberDark}
                  />
                </View>
                <Text style={styles.notFoundTitle}>
                  Mobile Number Not Available
                </Text>
                <Text style={styles.notFoundSub}>
                  No active customer matches{' '}
                  <Text style={styles.notFoundHighlight}>
                    +91 {normalizedQuery}
                  </Text>{' '}
                  in Customer Master. Create a new customer profile to proceed.
                </Text>

                <TouchableOpacity
                  style={styles.createCustomerCtaBtn}
                  onPress={() => openCustomerCreationModal(normalizedQuery)}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name="person-add-outline"
                    size={18}
                    color={Colors.white}
                  />
                  <Text style={styles.createCustomerCtaText}>
                    Add New Customer
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Quick Select Directory when search is empty */}
            {normalizedQuery.length === 0 &&
              recentDirectoryCustomers.length > 0 && (
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardHeaderLeft}>
                      <View style={styles.cardIconCircle}>
                        <Ionicons
                          name="flash-outline"
                          size={15}
                          color={Colors.brandBlue}
                        />
                      </View>
                      <View>
                        <Text style={styles.cardHeaderTitle}>
                          Quick Select Directory
                        </Text>
                        <Text style={styles.cardHeaderSub}>
                          Tap any customer to start immediately
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={{ gap: 10 }}>
                    {recentDirectoryCustomers.map(renderCustomerRow)}
                  </View>
                </View>
              )}
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 2: SERVICE SELECTION                                  */}
        {/* ============================================================ */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Customer Context Strip */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View style={[styles.heroIconBadge, styles.heroIconIndigo]}>
                    <MaterialCommunityIcons
                      name="truck-delivery-outline"
                      size={21}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>SERVICE SELECTION</Text>
                    <Text style={styles.heroTitle}>Choose Service Type</Text>
                  </View>
                </View>
              </View>
              <View style={styles.heroContextPillRow}>
                <View style={styles.heroContextPill}>
                  <Ionicons name="person" size={12} color="#93C5FD" />
                  <Text style={styles.heroContextPillText} numberOfLines={1}>
                    {customerName || 'Customer'}
                  </Text>
                </View>
                {!!customerMobile && (
                  <View style={styles.heroContextPill}>
                    <Ionicons name="call" size={12} color="#34D399" />
                    <Text style={styles.heroContextPillText}>
                      {customerMobile}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.serviceCard,
                orderType === 'Transport' && styles.serviceCardActive,
              ]}
              onPress={() => handleSelectService('Transport')}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.serviceIconBox,
                  { backgroundColor: Colors.brandBlueLight },
                  orderType === 'Transport' && styles.serviceIconBoxActive,
                ]}
              >
                <MaterialCommunityIcons
                  name="truck-fast-outline"
                  size={30}
                  color={
                    orderType === 'Transport' ? '#FFFFFF' : Colors.brandBlue
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceCardTitle}>Transportation</Text>
                <Text style={styles.serviceCardDesc}>
                  Dedicated vehicle logistics & point-to-point goods transport
                </Text>
                <View style={styles.serviceTagRow}>
                  <View style={styles.serviceFeatureTag}>
                    <Text style={styles.serviceFeatureTagText}>
                      Vehicle Selection
                    </Text>
                  </View>
                  <View style={styles.serviceFeatureTag}>
                    <Text style={styles.serviceFeatureTagText}>
                      Direct CFT & Fare
                    </Text>
                  </View>
                </View>
              </View>
              <Ionicons
                name={
                  orderType === 'Transport'
                    ? 'checkmark-circle'
                    : 'chevron-forward'
                }
                size={22}
                color={
                  orderType === 'Transport'
                    ? Colors.brandBlue
                    : Colors.textMuted
                }
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.serviceCard,
                orderType === 'PackersAndMovers' && styles.serviceCardActive,
              ]}
              onPress={() => handleSelectService('PackersAndMovers')}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.serviceIconBox,
                  { backgroundColor: Colors.brandOrangeLight },
                  orderType === 'PackersAndMovers' && {
                    backgroundColor: Colors.brandOrange,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="package-variant-closed"
                  size={30}
                  color={
                    orderType === 'PackersAndMovers'
                      ? '#FFFFFF'
                      : Colors.brandOrange
                  }
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.serviceCardTitle}>Packers and Movers</Text>
                <Text style={styles.serviceCardDesc}>
                  End-to-end packing, loading, shifting, unloading & unpacking
                </Text>
                <View style={styles.serviceTagRow}>
                  <View style={styles.serviceFeatureTagOrange}>
                    <Text style={styles.serviceFeatureTagOrangeText}>
                      Inventory CFT
                    </Text>
                  </View>
                  <View style={styles.serviceFeatureTagOrange}>
                    <Text style={styles.serviceFeatureTagOrangeText}>
                      Standard / Premium
                    </Text>
                  </View>
                </View>
              </View>
              <Ionicons
                name={
                  orderType === 'PackersAndMovers'
                    ? 'checkmark-circle'
                    : 'chevron-forward'
                }
                size={22}
                color={
                  orderType === 'PackersAndMovers'
                    ? Colors.brandBlue
                    : Colors.textMuted
                }
              />
            </TouchableOpacity>
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 3: LOCATION SELECTION (PICKUP & DROP)                 */}
        {/* ============================================================ */}
        {step === 3 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Route Banner */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View style={[styles.heroIconBadge, styles.heroIconEmerald]}>
                    <MaterialCommunityIcons
                      name="map-marker-path"
                      size={20}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>ROUTE & ACCESS SETUP</Text>
                    <Text style={styles.heroTitle}>Pickup & Drop Details</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.routeStatusPill,
                    routeReadyCount === 2 && styles.routeStatusPillReady,
                  ]}
                >
                  <Ionicons
                    name={
                      routeReadyCount === 2
                        ? 'checkmark-circle'
                        : 'ellipse-outline'
                    }
                    size={13}
                    color={routeReadyCount === 2 ? '#34D399' : '#FCD34D'}
                  />
                  <Text
                    style={[
                      styles.routeStatusText,
                      routeReadyCount === 2 && { color: '#34D399' },
                    ]}
                  >
                    {routeReadyCount}/2 Ready
                  </Text>
                </View>
              </View>

              {/* Live Route Visual Preview inside Hero */}
              <View style={styles.heroRouteSummary}>
                <View style={styles.heroRoutePoint}>
                  <View style={styles.heroDotEmerald} />
                  <Text style={styles.heroRouteText} numberOfLines={1}>
                    {pickupLocation.trim() || 'Enter pickup address...'}
                  </Text>
                </View>
                <View style={styles.heroRouteDividerRow}>
                  <View style={styles.heroRouteDash} />
                  {(pickupLocation.trim() !== '' ||
                    dropLocation.trim() !== '') && (
                    <TouchableOpacity
                      style={styles.swapBtn}
                      onPress={handleSwapLocations}
                      activeOpacity={0.8}
                    >
                      <Ionicons
                        name="swap-vertical"
                        size={13}
                        color={Colors.navyDeep}
                      />
                      <Text style={styles.swapBtnText}>Swap</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View style={styles.heroRoutePoint}>
                  <View style={styles.heroDotRose} />
                  <Text style={styles.heroRouteText} numberOfLines={1}>
                    {dropLocation.trim() || 'Enter drop address...'}
                  </Text>
                </View>
              </View>
            </View>

            {/* PICKUP LOCATION CARD */}
            <View style={[styles.card, styles.pickupCardAccent]}>
              <View style={styles.locationCardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.pickupIconCircle}>
                    <Ionicons
                      name="arrow-up"
                      size={15}
                      color={Colors.emeraldDark}
                    />
                  </View>
                  <View>
                    <Text style={styles.locationMicroTagEmerald}>
                      POINT A · ORIGIN
                    </Text>
                    <Text style={styles.cardHeaderTitle}>
                      Pickup Location *
                    </Text>
                  </View>
                </View>

                {selectedCustomerRecord?.address ? (
                  <TouchableOpacity
                    style={styles.quickFillPill}
                    onPress={() =>
                      setPickupLocation(
                        `${selectedCustomerRecord.address}${
                          selectedCustomerRecord.city
                            ? `, ${selectedCustomerRecord.city}`
                            : ''
                        }${
                          selectedCustomerRecord.pincode
                            ? ` - ${selectedCustomerRecord.pincode}`
                            : ''
                        }`
                      )
                    }
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={12}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.quickFillPillText}>Customer Addr</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={pickupLocation}
                onChangeText={setPickupLocation}
                placeholder="Enter complete pickup address with landmark & pincode"
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={3}
              />

              {/* Pickup Access Logistics Panel */}
              <View style={styles.accessPanel}>
                <View style={styles.accessPanelHeader}>
                  <MaterialCommunityIcons
                    name="office-building-outline"
                    size={14}
                    color={Colors.textSecondary}
                  />
                  <Text style={styles.accessPanelTitle}>
                    PICKUP ACCESS LOGISTICS
                  </Text>
                </View>

                <Text style={styles.subFieldLabel}>LIFT AVAILABILITY</Text>
                <View style={styles.twoColRow}>
                  {[
                    {
                      label: 'Lift Available',
                      value: true,
                      icon: 'elevator-passenger-outline' as const,
                    },
                    {
                      label: 'No Lift',
                      value: false,
                      icon: 'stairs' as const,
                    },
                  ].map(opt => {
                    const active = pickupLiftAvailable === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[
                          styles.liftToggleBtn,
                          active &&
                            (opt.value
                              ? styles.liftToggleYesActive
                              : styles.liftToggleNoActive),
                        ]}
                        onPress={() => setPickupLiftAvailable(opt.value)}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons
                          name={opt.icon}
                          size={16}
                          color={
                            active
                              ? opt.value
                                ? Colors.emeraldDark
                                : Colors.amberDark
                              : Colors.textSecondary
                          }
                        />
                        <Text
                          style={[
                            styles.liftToggleText,
                            active && {
                              color: opt.value
                                ? Colors.emeraldDark
                                : Colors.amberDark,
                              fontWeight: '800',
                            },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subFieldLabel}>FLOOR NO</Text>
                    <View style={styles.iconInputWrap}>
                      <MaterialCommunityIcons
                        name="stairs"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <TextInput
                        style={styles.iconInput}
                        value={pickupFloorNo}
                        onChangeText={setPickupFloorNo}
                        placeholder="e.g. 2 / Ground"
                        placeholderTextColor={Colors.textMuted}
                      />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subFieldLabel}>PARKING DISTANCE</Text>
                    <View style={styles.iconInputWrap}>
                      <Ionicons
                        name="car-outline"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <TextInput
                        style={styles.iconInput}
                        value={pickupParkingDistance}
                        onChangeText={setPickupParkingDistance}
                        placeholder="e.g. 20 Meters"
                        placeholderTextColor={Colors.textMuted}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.miniChipRow}>
                  {PARKING_DISTANCE_PRESETS.map(preset => {
                    const active = pickupParkingDistance === preset;
                    return (
                      <TouchableOpacity
                        key={`p-${preset}`}
                        style={[
                          styles.miniChip,
                          active && styles.miniChipActive,
                        ]}
                        onPress={() => setPickupParkingDistance(preset)}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active && styles.miniChipTextActive,
                          ]}
                        >
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Visual Route Connector Bridge */}
            <View style={styles.routeBridgeRow}>
              <View style={styles.routeBridgeLine} />
              <View style={styles.routeBridgeBadge}>
                <Ionicons
                  name="arrow-down"
                  size={13}
                  color={Colors.brandBlue}
                />
                <Text style={styles.routeBridgeText}>Shifting Route</Text>
              </View>
              <View style={styles.routeBridgeLine} />
            </View>

            {/* DROP LOCATION CARD */}
            <View style={[styles.card, styles.dropCardAccent]}>
              <View style={styles.locationCardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.dropIconCircle}>
                    <Ionicons
                      name="location-sharp"
                      size={15}
                      color={Colors.roseDark}
                    />
                  </View>
                  <View>
                    <Text style={styles.locationMicroTagRose}>
                      POINT B · DESTINATION
                    </Text>
                    <Text style={styles.cardHeaderTitle}>Drop Location *</Text>
                  </View>
                </View>
              </View>

              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={dropLocation}
                onChangeText={setDropLocation}
                placeholder="Enter complete drop address with landmark & pincode"
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={3}
              />

              {/* Drop Access Logistics Panel */}
              <View style={styles.accessPanel}>
                <View style={styles.accessPanelHeader}>
                  <MaterialCommunityIcons
                    name="office-building-outline"
                    size={14}
                    color={Colors.textSecondary}
                  />
                  <Text style={styles.accessPanelTitle}>
                    DROP ACCESS LOGISTICS
                  </Text>
                </View>

                <Text style={styles.subFieldLabel}>LIFT AVAILABILITY</Text>
                <View style={styles.twoColRow}>
                  {[
                    {
                      label: 'Lift Available',
                      value: true,
                      icon: 'elevator-passenger-outline' as const,
                    },
                    {
                      label: 'No Lift',
                      value: false,
                      icon: 'stairs' as const,
                    },
                  ].map(opt => {
                    const active = dropLiftAvailable === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[
                          styles.liftToggleBtn,
                          active &&
                            (opt.value
                              ? styles.liftToggleYesActive
                              : styles.liftToggleNoActive),
                        ]}
                        onPress={() => setDropLiftAvailable(opt.value)}
                        activeOpacity={0.8}
                      >
                        <MaterialCommunityIcons
                          name={opt.icon}
                          size={16}
                          color={
                            active
                              ? opt.value
                                ? Colors.emeraldDark
                                : Colors.amberDark
                              : Colors.textSecondary
                          }
                        />
                        <Text
                          style={[
                            styles.liftToggleText,
                            active && {
                              color: opt.value
                                ? Colors.emeraldDark
                                : Colors.amberDark,
                              fontWeight: '800',
                            },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.twoColRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subFieldLabel}>FLOOR NO</Text>
                    <View style={styles.iconInputWrap}>
                      <MaterialCommunityIcons
                        name="stairs"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <TextInput
                        style={styles.iconInput}
                        value={dropFloorNo}
                        onChangeText={setDropFloorNo}
                        placeholder="e.g. 4 / Ground"
                        placeholderTextColor={Colors.textMuted}
                      />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subFieldLabel}>PARKING DISTANCE</Text>
                    <View style={styles.iconInputWrap}>
                      <Ionicons
                        name="car-outline"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <TextInput
                        style={styles.iconInput}
                        value={dropParkingDistance}
                        onChangeText={setDropParkingDistance}
                        placeholder="e.g. 30 Meters"
                        placeholderTextColor={Colors.textMuted}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.miniChipRow}>
                  {PARKING_DISTANCE_PRESETS.map(preset => {
                    const active = dropParkingDistance === preset;
                    return (
                      <TouchableOpacity
                        key={`d-${preset}`}
                        style={[
                          styles.miniChip,
                          active && styles.miniChipActive,
                        ]}
                        onPress={() => setDropParkingDistance(preset)}
                      >
                        <Text
                          style={[
                            styles.miniChipText,
                            active && styles.miniChipTextActive,
                          ]}
                        >
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 4: INVENTORY ITEMS ADDITION                           */}
        {/* ============================================================ */}
        {step === 4 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Live Total CFT Hero Banner */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View style={[styles.heroIconBadge, styles.heroIconOrange]}>
                    <MaterialCommunityIcons
                      name="cube-outline"
                      size={22}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>TOTAL CFT ADDED</Text>
                    <Text style={styles.heroCftBig}>{totalCft} CFT</Text>
                  </View>
                </View>
              </View>

              {/* Total Items Selected Badge followed immediately by View Inventory Button */}
              <View style={styles.inventoryHeroActionRow}>
                <View style={styles.cftBannerBadge}>
                  <MaterialCommunityIcons
                    name="package-variant-closed"
                    size={15}
                    color="#93C5FD"
                  />
                  <Text style={styles.cftBannerBadgeText}>
                    {selectedItems.length} items · {totalItemUnits} qty
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.viewInventoryBtn}
                  onPress={() => setViewInventoryModalVisible(true)}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name="eye-outline"
                    size={15}
                    color={Colors.navyDeep}
                  />
                  <Text style={styles.viewInventoryBtnText}>
                    View Inventory
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Search & Add Inventory Catalog Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.cardIconCircle}>
                    <MaterialCommunityIcons
                      name="clipboard-list-outline"
                      size={16}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <View>
                    <Text style={styles.cardHeaderTitle}>
                      Search & Add Inventory
                    </Text>
                    <Text style={styles.cardHeaderSub}>
                      {activeInventory.length} catalog items available
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.searchBox}>
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={Colors.brandBlue}
                />
                <TextInput
                  style={styles.searchInput}
                  value={inventorySearch}
                  onChangeText={setInventorySearch}
                  placeholder="Search item (e.g. Sofa, Bed, Fridge, TV...)"
                  placeholderTextColor={Colors.textMuted}
                />
                {inventorySearch.length > 0 && (
                  <TouchableOpacity onPress={() => setInventorySearch('')}>
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={Colors.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>

              {/* Filter Pills: All vs Selected */}
              <View style={styles.filterPillRow}>
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    inventoryFilterMode === 'all' && styles.filterPillActive,
                  ]}
                  onPress={() => setInventoryFilterMode('all')}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      inventoryFilterMode === 'all' &&
                        styles.filterPillTextActive,
                    ]}
                  >
                    All Items ({activeInventory.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    inventoryFilterMode === 'selected' &&
                      styles.filterPillActive,
                  ]}
                  onPress={() => setInventoryFilterMode('selected')}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      inventoryFilterMode === 'selected' &&
                        styles.filterPillTextActive,
                    ]}
                  >
                    Selected ({selectedItems.length})
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ marginTop: 12, gap: 10 }}>
                {filteredInventory.length === 0 ? (
                  <View style={styles.emptyInventoryBox}>
                    <MaterialCommunityIcons
                      name="package-variant"
                      size={32}
                      color={Colors.textMuted}
                    />
                    <Text style={styles.emptyListText}>
                      {inventoryFilterMode === 'selected' &&
                      selectedItems.length === 0
                        ? 'No items selected yet. Tap "+ Add" to build the inventory list.'
                        : `No inventory items match "${inventorySearch}".`}
                    </Text>
                  </View>
                ) : (
                  filteredInventory.map(item => {
                    const qty = getItemQty(item.item_id);
                    const isAdded = qty > 0;
                    return (
                      <View
                        key={item.item_id}
                        style={[
                          styles.inventoryRow,
                          isAdded && styles.inventoryRowActive,
                        ]}
                      >
                        <View
                          style={[
                            styles.inventoryIconBox,
                            isAdded && styles.inventoryIconBoxActive,
                          ]}
                        >
                          <MaterialCommunityIcons
                            name="cube-outline"
                            size={18}
                            color={
                              isAdded ? Colors.white : Colors.brandBlue
                            }
                          />
                        </View>

                        <View style={{ flex: 1 }}>
                          <Text style={styles.inventoryName}>{item.name}</Text>
                          <View style={styles.inventoryMetaRow}>
                            <View style={styles.cftUnitPill}>
                              <Text style={styles.cftUnitPillText}>
                                {item.volume_cft} CFT / unit
                              </Text>
                            </View>
                            {isAdded && (
                              <View style={styles.cftSubtotalPill}>
                                <Text style={styles.cftSubtotalPillText}>
                                  = {qty * item.volume_cft} CFT
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>

                        {qty === 0 ? (
                          <TouchableOpacity
                            style={styles.addBtn}
                            onPress={() => updateInventoryQty(item, 1)}
                            activeOpacity={0.85}
                          >
                            <Ionicons name="add" size={16} color="#FFFFFF" />
                            <Text style={styles.addBtnText}>Add</Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.qtyStepper}>
                            <TouchableOpacity
                              style={styles.qtyBtn}
                              onPress={() => updateInventoryQty(item, -1)}
                            >
                              <Ionicons
                                name="remove"
                                size={15}
                                color={Colors.navyDeep}
                              />
                            </TouchableOpacity>
                            <Text style={styles.qtyText}>{qty}</Text>
                            <TouchableOpacity
                              style={[styles.qtyBtn, styles.qtyBtnAdd]}
                              onPress={() => updateInventoryQty(item, 1)}
                            >
                              <Ionicons name="add" size={15} color="#FFFFFF" />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 5: SHIFTING DATE/TIME, PACKING TYPE, TRANSPORT CHARGE */}
        {/* ============================================================ */}
        {step === 5 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Live Schedule & Fare Snapshot */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View style={[styles.heroIconBadge, styles.heroIconBlue]}>
                    <Ionicons
                      name="calendar-outline"
                      size={20}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>
                      {isTransportFlow
                        ? 'VEHICLE & FARE PLANNER'
                        : 'SCHEDULE & CHARGES'}
                    </Text>
                    <Text style={styles.heroTitle}>
                      {isTransportFlow
                        ? 'Dispatch & Fare Setup'
                        : 'Plan Shifting & Fare'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.heroMetricsRow}>
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>SCHEDULE</Text>
                  <Text style={styles.heroMetricValueSmall} numberOfLines={1}>
                    {shiftingDate}
                  </Text>
                  <Text style={styles.heroMetricSub}>{shiftingTime}</Text>
                </View>
                <View style={styles.heroMetricDivider} />
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>
                    {isTransportFlow ? 'VEHICLE' : 'PACKING'}
                  </Text>
                  <Text style={styles.heroMetricValueSmall} numberOfLines={1}>
                    {isTransportFlow ? vehicleType : packingType}
                  </Text>
                  <Text style={styles.heroMetricSub}>
                    {effectiveCft} CFT
                  </Text>
                </View>
                <View style={styles.heroMetricDivider} />
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>EST. FARE</Text>
                  <Text style={[styles.heroMetricValue, { color: '#34D399' }]}>
                    ₹{transportCharges.toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
            </View>

            {/* Shifting / Transportation Date & Time Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.cardIconCircle}>
                    <Ionicons
                      name="calendar"
                      size={15}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <Text style={styles.cardHeaderTitle}>
                    {isTransportFlow
                      ? 'Transportation Date & Time'
                      : 'Shifting Date & Time'}
                  </Text>
                </View>
              </View>

              {/* Date & Time Interactive Triggers Side by Side */}
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>
                    {isTransportFlow ? 'TRANSPORT DATE *' : 'SHIFTING DATE *'}
                  </Text>
                  <TouchableOpacity
                    style={styles.scheduleTriggerCard}
                    onPress={openDatePicker}
                    activeOpacity={0.8}
                  >
                    <View style={styles.scheduleTriggerIcon}>
                      <Ionicons
                        name="calendar-outline"
                        size={17}
                        color={Colors.brandBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.scheduleTriggerValue} numberOfLines={1}>
                        {shiftingDate || 'Select Date'}
                      </Text>
                      <Text style={styles.scheduleTriggerHint}>Tap to change</Text>
                    </View>
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>
                    {isTransportFlow ? 'TRANSPORT TIME *' : 'SHIFTING TIME *'}
                  </Text>
                  <TouchableOpacity
                    style={styles.scheduleTriggerCard}
                    onPress={openTimePicker}
                    activeOpacity={0.8}
                  >
                    <View
                      style={[
                        styles.scheduleTriggerIcon,
                        { backgroundColor: Colors.indigoLight },
                      ]}
                    >
                      <Ionicons
                        name="time-outline"
                        size={17}
                        color={Colors.indigoAccent}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.scheduleTriggerValue} numberOfLines={1}>
                        {shiftingTime || 'Select Time'}
                      </Text>
                      <Text style={styles.scheduleTriggerHint}>AM / PM</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.fieldLabel}>QUICK DATE</Text>
              <View style={styles.chipRow}>
                {[
                  { label: 'Today', val: formatDateOffset(0) },
                  { label: 'Tomorrow', val: formatDateOffset(1) },
                  { label: '+2 Days', val: formatDateOffset(2) },
                  { label: '+7 Days', val: formatDateOffset(7) },
                ].map(opt => (
                  <TouchableOpacity
                    key={opt.label}
                    style={[
                      styles.quickChip,
                      shiftingDate === opt.val && styles.quickChipActive,
                    ]}
                    onPress={() => setShiftingDate(opt.val)}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        shiftingDate === opt.val && styles.quickChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>QUICK TIME SLOTS</Text>
              <View style={styles.chipRow}>
                {TIME_SLOTS.map(slot => (
                  <TouchableOpacity
                    key={slot}
                    style={[
                      styles.quickChip,
                      shiftingTime === slot && styles.quickChipActive,
                    ]}
                    onPress={() => setShiftingTime(slot)}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        shiftingTime === slot && styles.quickChipTextActive,
                      ]}
                    >
                      {slot}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* CFT & Vehicle Selection (Transportation) OR Packing Type (Packers & Movers) */}
            {isTransportFlow ? (
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <View
                      style={[
                        styles.cardIconCircle,
                        { backgroundColor: Colors.indigoLight },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="truck-outline"
                        size={16}
                        color={Colors.indigoAccent}
                      />
                    </View>
                    <Text style={styles.cardHeaderTitle}>
                      Shipment CFT & Vehicle
                    </Text>
                  </View>
                </View>

                <Text style={styles.subFieldLabel}>TOTAL VOLUME (CFT) *</Text>
                <View style={styles.unitInputBox}>
                  <MaterialCommunityIcons
                    name="cube-outline"
                    size={17}
                    color={Colors.brandBlue}
                  />
                  <TextInput
                    style={styles.unitInput}
                    value={manualCft}
                    onChangeText={setManualCft}
                    placeholder="e.g. 420"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="numeric"
                  />
                  <View style={styles.unitTag}>
                    <Text style={styles.unitTagText}>CFT</Text>
                  </View>
                </View>

                <Text style={styles.fieldLabel}>VEHICLE SELECTION *</Text>
                <TouchableOpacity
                  style={styles.pickerTrigger}
                  onPress={() => setVehicleDropdownOpen(prev => !prev)}
                  activeOpacity={0.8}
                >
                  <View style={styles.rowInline}>
                    <MaterialCommunityIcons
                      name="truck-outline"
                      size={18}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.pickerTriggerText}>
                      {vehicleType || 'Select Vehicle'}
                    </Text>
                  </View>
                  <Ionicons
                    name={vehicleDropdownOpen ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={Colors.textMuted}
                  />
                </TouchableOpacity>

                {vehicleDropdownOpen && (
                  <View style={styles.dropdownMenu}>
                    <View style={styles.dropdownSearchRow}>
                      <Ionicons
                        name="search-outline"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <TextInput
                        style={styles.dropdownSearchInput}
                        value={vehicleSearch}
                        onChangeText={setVehicleSearch}
                        placeholder="Search vehicle..."
                        placeholderTextColor={Colors.textMuted}
                      />
                      {vehicleSearch.length > 0 && (
                        <TouchableOpacity onPress={() => setVehicleSearch('')}>
                          <Ionicons
                            name="close-circle"
                            size={16}
                            color={Colors.textMuted}
                          />
                        </TouchableOpacity>
                      )}
                    </View>

                    {(() => {
                      const activeVehicles = vehicles.filter(
                        v => v.active && !v.is_deleted
                      );
                      const sourceList =
                        activeVehicles.length > 0
                          ? activeVehicles
                          : VEHICLE_TYPE_OPTIONS.map((name, idx) => ({
                              vehicle_id: `DEF-${idx}`,
                              name,
                              capacity_cft: 0,
                              rate_per_km: 0,
                            }));
                      const q = vehicleSearch.trim().toLowerCase();
                      const filtered = q
                        ? sourceList.filter(
                            v =>
                              v.name.toLowerCase().includes(q) ||
                              String(v.capacity_cft).includes(q) ||
                              String(v.rate_per_km).includes(q)
                          )
                        : sourceList;

                      if (filtered.length === 0) {
                        return (
                          <Text style={styles.emptyListText}>
                            No vehicles match "{vehicleSearch}".
                          </Text>
                        );
                      }

                      return filtered.map(v => {
                        const active = vehicleType === v.name;
                        return (
                          <TouchableOpacity
                            key={v.vehicle_id}
                            style={[
                              styles.dropdownItem,
                              active && styles.dropdownItemActive,
                            ]}
                            onPress={() => {
                              setVehicleType(v.name);
                              if (v.rate_per_km > 0) {
                                setRatePerKm(String(v.rate_per_km));
                              }
                              setVehicleSearch('');
                              setVehicleDropdownOpen(false);
                            }}
                          >
                            <View style={{ flex: 1 }}>
                              <Text
                                style={[
                                  styles.dropdownItemTitle,
                                  active && { color: Colors.brandBlueDark },
                                ]}
                              >
                                {v.name}
                              </Text>
                              {(v.capacity_cft > 0 || v.rate_per_km > 0) && (
                                <Text style={styles.dropdownItemMeta}>
                                  {v.capacity_cft > 0
                                    ? `${v.capacity_cft} CFT`
                                    : ''}
                                  {v.capacity_cft > 0 && v.rate_per_km > 0
                                    ? ' · '
                                    : ''}
                                  {v.rate_per_km > 0
                                    ? `₹${v.rate_per_km}/km`
                                    : ''}
                                </Text>
                              )}
                            </View>
                            {active && (
                              <Ionicons
                                name="checkmark-circle"
                                size={18}
                                color={Colors.brandBlue}
                              />
                            )}
                          </TouchableOpacity>
                        );
                      });
                    })()}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <View
                      style={[
                        styles.cardIconCircle,
                        { backgroundColor: Colors.amberLight },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="shield-star-outline"
                        size={16}
                        color={Colors.amberDark}
                      />
                    </View>
                    <View>
                      <Text style={styles.cardHeaderTitle}>Packing Tier</Text>
                      <Text style={styles.cardHeaderSub}>
                        Choose protection level for customer goods
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.twoColRow}>
                  {(['Standard', 'Premium'] as PackingTier[]).map(tier => {
                    const active = packingType === tier;
                    const isPremium = tier === 'Premium';
                    return (
                      <TouchableOpacity
                        key={tier}
                        style={[
                          styles.packingCard,
                          active && styles.packingCardActive,
                        ]}
                        onPress={() => setPackingType(tier)}
                        activeOpacity={0.85}
                      >
                        <View style={styles.rowBetween}>
                          <View
                            style={[
                              styles.packingIconCircle,
                              isPremium && {
                                backgroundColor: Colors.amberLight,
                              },
                              active && { backgroundColor: Colors.brandBlue },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name={
                                isPremium
                                  ? 'shield-star-outline'
                                  : 'package-variant'
                              }
                              size={20}
                              color={
                                active
                                  ? Colors.white
                                  : isPremium
                                    ? Colors.amberDark
                                    : Colors.brandBlue
                              }
                            />
                          </View>
                          {active ? (
                            <Ionicons
                              name="checkmark-circle"
                              size={20}
                              color={Colors.brandBlue}
                            />
                          ) : isPremium ? (
                            <View style={styles.recommendedTag}>
                              <Text style={styles.recommendedTagText}>PRO</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.packingTitle,
                            active && styles.packingTitleActive,
                          ]}
                        >
                          {tier}
                        </Text>
                        <Text style={styles.packingDesc}>
                          {tier === 'Standard'
                            ? 'Corrugated sheet & stretch film'
                            : 'Multi-layer bubble, foam & carton'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Transportation Charges / Total Fare = Distance * Rate per Km */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.cardIconCircle,
                      { backgroundColor: Colors.emeraldLight },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="calculator-variant-outline"
                      size={16}
                      color={Colors.emeraldDark}
                    />
                  </View>
                  <View>
                    <Text style={styles.cardHeaderTitle}>
                      {isTransportFlow ? 'Total Fare' : 'Transportation Charges'}
                    </Text>
                    <Text style={styles.cardHeaderSub}>
                      Calculated automatically as Distance × Rate
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>DISTANCE (KM) *</Text>
                  <View style={styles.unitInputBox}>
                    <TextInput
                      style={styles.unitInput}
                      value={distanceKm}
                      onChangeText={setDistanceKm}
                      placeholder="250"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="numeric"
                    />
                    <View style={styles.unitTag}>
                      <Text style={styles.unitTagText}>KM</Text>
                    </View>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>RATE PER KM *</Text>
                  <View style={styles.unitInputBox}>
                    <Text style={styles.rupeePrefix}>₹</Text>
                    <TextInput
                      style={styles.unitInput}
                      value={ratePerKm}
                      onChangeText={setRatePerKm}
                      placeholder="18"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="numeric"
                    />
                    <View style={styles.unitTag}>
                      <Text style={styles.unitTagText}>/km</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Executive Navy Live Fare Summary Box */}
              <View style={styles.navyFareBox}>
                <View style={{ flex: 1 }}>
                  <View style={styles.formulaPill}>
                    <Text style={styles.formulaPillText}>
                      {parsedDistance} km × ₹{parsedRate}/km
                    </Text>
                  </View>
                  <Text style={styles.navyFareLabel}>
                    {isTransportFlow
                      ? 'Total Calculated Fare'
                      : 'Total Transportation Charges'}
                  </Text>
                </View>
                <Text style={styles.navyFareAmount}>
                  ₹{transportCharges.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 6: BOOKING REVIEW SCREEN                              */}
        {/* ============================================================ */}
        {step === 6 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Hero Booking Preview Card (Matches Order Details Design) */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View
                    style={[
                      styles.heroIconBadge,
                      isTransportFlow
                        ? styles.heroIconBlue
                        : styles.heroIconOrange,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={
                        isTransportFlow
                          ? 'truck-fast'
                          : 'package-variant-closed'
                      }
                      size={21}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>
                      {isEditMode ? 'ORDER UPDATE PREVIEW' : 'NEW ORDER PREVIEW'}
                    </Text>
                    <Text style={styles.heroTitle}>
                      {isTransportFlow ? 'Transportation' : 'Packers and Movers'}
                    </Text>
                  </View>
                </View>

                <View style={styles.readyStatusPill}>
                  <Text style={styles.readyStatusText}>Available</Text>
                </View>
              </View>

              {/* 3-Column KPI Strip */}
              <View style={styles.heroMetricsRow}>
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>
                    {isTransportFlow ? 'TOTAL FARE' : 'CHARGES'}
                  </Text>
                  <Text style={[styles.heroMetricValue, { color: '#34D399' }]}>
                    ₹{transportCharges.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.heroMetricDivider} />
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>VOLUME</Text>
                  <Text style={styles.heroMetricValue}>{effectiveCft} CFT</Text>
                </View>
                <View style={styles.heroMetricDivider} />
                <View style={styles.heroMetricItem}>
                  <Text style={styles.heroMetricLabel}>DISTANCE</Text>
                  <Text style={styles.heroMetricValue}>{parsedDistance} km</Text>
                </View>
              </View>
            </View>

            {/* Vendor Visibility Notice */}
            <View style={styles.vendorNotice}>
              <Ionicons
                name="radio-outline"
                size={18}
                color={Colors.brandBlueDark}
              />
              <Text style={styles.vendorNoticeText}>
                Review all sections below. Once submitted, this order is
                published immediately to eligible vendors.
              </Text>
            </View>

            {/* Review 1: Customer Card */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.cardIconCircle}>
                    <Ionicons
                      name="person"
                      size={14}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <Text style={styles.reviewSectionTitle}>Customer</Text>
                </View>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(1, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={14}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.reviewCustomerRow}>
                <View style={styles.customerAvatar}>
                  <Text style={styles.customerAvatarInitials}>
                    {getInitials(customerName)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reviewPrimary}>{customerName}</Text>
                  <View style={styles.customerMetaLine}>
                    <Ionicons
                      name="call-outline"
                      size={13}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.reviewSecondary}>{customerMobile}</Text>
                  </View>
                </View>
                {!!selectedCustomerId && (
                  <View style={styles.idTagBadge}>
                    <Text style={styles.idTagBadgeText}>
                      {selectedCustomerId}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Review 2: Service Card */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.cardIconCircle,
                      {
                        backgroundColor: isTransportFlow
                          ? Colors.brandBlueLight
                          : Colors.brandOrangeLight,
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={
                        isTransportFlow
                          ? 'truck-fast-outline'
                          : 'package-variant-closed'
                      }
                      size={14}
                      color={
                        isTransportFlow ? Colors.brandBlue : Colors.brandOrange
                      }
                    />
                  </View>
                  <Text style={styles.reviewSectionTitle}>Service Type</Text>
                </View>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(2, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={14}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.reviewPrimary}>
                  {isTransportFlow ? 'Transportation' : 'Packers and Movers'}
                </Text>
                <View
                  style={[
                    styles.serviceBadgePill,
                    !isTransportFlow && {
                      backgroundColor: Colors.brandOrangeLight,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.serviceBadgePillText,
                      !isTransportFlow && { color: Colors.brandOrange },
                    ]}
                  >
                    {isTransportFlow ? vehicleType : `${packingType} Packing`}
                  </Text>
                </View>
              </View>
            </View>

            {/* Review 3: Visual Route Timeline Card */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.cardIconCircle,
                      { backgroundColor: Colors.emeraldLight },
                    ]}
                  >
                    <Ionicons
                      name="navigate"
                      size={14}
                      color={Colors.emeraldDark}
                    />
                  </View>
                  <Text style={styles.reviewSectionTitle}>
                    Pickup & Drop Route
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(3, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={14}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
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
                    <Text style={styles.reviewLabel}>PICKUP LOCATION</Text>
                    <Text style={styles.reviewValue}>{pickupLocation}</Text>
                    <View style={styles.metaPillRow}>
                      <View
                        style={[
                          styles.metaPill,
                          pickupLiftAvailable
                            ? styles.metaPillOk
                            : styles.metaPillWarn,
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="elevator-passenger-outline"
                          size={12}
                          color={
                            pickupLiftAvailable
                              ? Colors.emeraldDark
                              : Colors.amberDark
                          }
                        />
                        <Text
                          style={[
                            styles.metaPillText,
                            {
                              color: pickupLiftAvailable
                                ? Colors.emeraldDark
                                : Colors.amberDark,
                            },
                          ]}
                        >
                          Lift: {pickupLiftAvailable ? 'Yes' : 'No'}
                        </Text>
                      </View>
                      <View style={styles.metaPill}>
                        <MaterialCommunityIcons
                          name="stairs"
                          size={12}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.metaPillText}>
                          Floor: {pickupFloorNo.trim() || '0'}
                        </Text>
                      </View>
                      <View style={styles.metaPill}>
                        <Ionicons
                          name="car-outline"
                          size={12}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.metaPillText}>
                          {pickupParkingDistance.trim() || '0 Meters'}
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
                    <Text style={styles.reviewLabel}>DROP LOCATION</Text>
                    <Text style={styles.reviewValue}>{dropLocation}</Text>
                    <View style={styles.metaPillRow}>
                      <View
                        style={[
                          styles.metaPill,
                          dropLiftAvailable
                            ? styles.metaPillOk
                            : styles.metaPillWarn,
                        ]}
                      >
                        <MaterialCommunityIcons
                          name="elevator-passenger-outline"
                          size={12}
                          color={
                            dropLiftAvailable
                              ? Colors.emeraldDark
                              : Colors.amberDark
                          }
                        />
                        <Text
                          style={[
                            styles.metaPillText,
                            {
                              color: dropLiftAvailable
                                ? Colors.emeraldDark
                                : Colors.amberDark,
                            },
                          ]}
                        >
                          Lift: {dropLiftAvailable ? 'Yes' : 'No'}
                        </Text>
                      </View>
                      <View style={styles.metaPill}>
                        <MaterialCommunityIcons
                          name="stairs"
                          size={12}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.metaPillText}>
                          Floor: {dropFloorNo.trim() || '0'}
                        </Text>
                      </View>
                      <View style={styles.metaPill}>
                        <Ionicons
                          name="car-outline"
                          size={12}
                          color={Colors.textSecondary}
                        />
                        <Text style={styles.metaPillText}>
                          {dropParkingDistance.trim() || '0 Meters'}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            </View>

            {/* Review 4: Inventory (Packers & Movers only) */}
            {!isTransportFlow && (
              <View style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <View
                      style={[
                        styles.cardIconCircle,
                        { backgroundColor: Colors.indigoLight },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="cube-outline"
                        size={14}
                        color={Colors.indigoAccent}
                      />
                    </View>
                    <Text style={styles.reviewSectionTitle}>
                      Inventory ({selectedItems.length} Items · {totalCft} CFT)
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.editLinkBtn}
                    onPress={() => goToStep(4, true)}
                  >
                    <Ionicons
                      name="create-outline"
                      size={14}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.editLinkText}>Edit</Text>
                  </TouchableOpacity>
                </View>
                {selectedItems.length === 0 ? (
                  <Text style={styles.reviewSecondary}>No items added</Text>
                ) : (
                  selectedItems.map((item, idx) => (
                    <View
                      key={item.item_id}
                      style={[
                        styles.reviewItemRow,
                        idx === selectedItems.length - 1 && {
                          borderBottomWidth: 0,
                        },
                      ]}
                    >
                      <Text style={styles.reviewValue}>{item.name}</Text>
                      <View style={styles.rowInline}>
                        <View style={styles.reviewQtyPill}>
                          <Text style={styles.reviewQtyPillText}>
                            × {item.quantity}
                          </Text>
                        </View>
                        <Text style={styles.reviewCftText}>
                          {item.quantity * item.volume_cft} CFT
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Review 5: Schedule, Vehicle/Packing & Fare Breakdown */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.cardIconCircle,
                      { backgroundColor: Colors.amberLight },
                    ]}
                  >
                    <Ionicons
                      name="receipt-outline"
                      size={14}
                      color={Colors.amberDark}
                    />
                  </View>
                  <Text style={styles.reviewSectionTitle}>
                    {isTransportFlow
                      ? 'Schedule, Vehicle & Fare'
                      : 'Schedule, Packing & Charges'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(5, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={14}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.reviewItemRow}>
                <View style={styles.rowInline}>
                  <Ionicons
                    name="calendar-outline"
                    size={15}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.reviewSecondary}>
                    {isTransportFlow
                      ? 'Transportation Date & Time'
                      : 'Shifting Date & Time'}
                  </Text>
                </View>
                <Text style={styles.reviewValue}>
                  {shiftingDate} · {shiftingTime}
                </Text>
              </View>

              {isTransportFlow && (
                <View style={styles.reviewItemRow}>
                  <View style={styles.rowInline}>
                    <MaterialCommunityIcons
                      name="cube-outline"
                      size={15}
                      color={Colors.textMuted}
                    />
                    <Text style={styles.reviewSecondary}>
                      Total Volume (CFT)
                    </Text>
                  </View>
                  <Text style={styles.reviewValue}>{effectiveCft} CFT</Text>
                </View>
              )}

              <View style={styles.reviewItemRow}>
                <View style={styles.rowInline}>
                  <MaterialCommunityIcons
                    name={
                      isTransportFlow ? 'truck-outline' : 'shield-star-outline'
                    }
                    size={15}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.reviewSecondary}>
                    {isTransportFlow ? 'Vehicle' : 'Packing Tier'}
                  </Text>
                </View>
                <Text style={styles.reviewValue}>
                  {isTransportFlow ? vehicleType : packingType}
                </Text>
              </View>

              <View style={[styles.reviewItemRow, { borderBottomWidth: 0 }]}>
                <View style={styles.rowInline}>
                  <MaterialCommunityIcons
                    name="map-marker-distance"
                    size={15}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.reviewSecondary}>Distance × Rate</Text>
                </View>
                <Text style={styles.reviewValue}>
                  {parsedDistance} km × ₹{parsedRate}/km
                </Text>
              </View>

              <View style={styles.reviewFareFooter}>
                <Text style={styles.reviewTotalLabel}>
                  {isTransportFlow ? 'Total Fare' : 'Transportation Charges'}
                </Text>
                <Text style={styles.reviewTotalValue}>
                  ₹{transportCharges.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Action Bar */}
      <View
        style={[styles.footerBar, { paddingBottom: insets.bottom + 14 }]}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleBack}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={18} color={Colors.navyDeep} />
          <Text style={styles.backBtnText}>
            {returnToReview ? 'Review' : step === 1 ? 'Cancel' : 'Back'}
          </Text>
        </TouchableOpacity>

        {step < 6 ? (
          <TouchableOpacity
            style={styles.nextBtn}
            onPress={validateAndNext}
            activeOpacity={0.85}
          >
            <Text style={styles.nextBtnText}>
              {returnToReview ? 'Save & Return to Review' : 'Continue'}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.submitBtn, isSaving && { opacity: 0.75 }]}
            onPress={handleSubmitOrder}
            disabled={isSaving}
            activeOpacity={0.85}
          >
            {isSaving ? (
              <LoadingDots color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-done" size={19} color="#FFFFFF" />
                <Text style={styles.nextBtnText}>
                  {isEditMode ? 'Update Order' : 'Submit Order'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* ============================================================ */}
      {/* SHARED CUSTOMER MASTER CREATION MODAL POPUP                  */}
      {/* ============================================================ */}
      <CustomerFormModal
        visible={customerModalVisible}
        initialMobile={customerModalInitialMobile}
        onClose={() => setCustomerModalVisible(false)}
        onSaved={created => {
          setMobileQuery(normalizeDigits(created.mobile).slice(-10));
          handleSelectCustomer(created);
        }}
      />

      {/* ============================================================ */}
      {/* VIEW INVENTORY BOTTOM-SHEET MODAL POPUP                      */}
      {/* ============================================================ */}
      <Modal
        visible={viewInventoryModalVisible}
        animationType="slide"
        transparent
        statusBarTranslucent
        onRequestClose={() => setViewInventoryModalVisible(false)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetCard,
              { paddingBottom: Math.max(insets.bottom, 20) + 10 },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.cardIconCircle}>
                  <MaterialCommunityIcons
                    name="cube-outline"
                    size={16}
                    color={Colors.brandBlue}
                  />
                </View>
                <View>
                  <Text style={styles.sheetTitle}>Selected Inventory</Text>
                  <Text style={styles.sheetSubtitle}>
                    {selectedItems.length} items · {totalItemUnits} qty ·{' '}
                    {totalCft} CFT
                  </Text>
                </View>
              </View>
              <View style={styles.rowInline}>
                {selectedItems.length > 0 && (
                  <TouchableOpacity
                    style={styles.clearAllBtn}
                    onPress={() => setSelectedItems([])}
                  >
                    <Text style={styles.clearAllBtnText}>Clear</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => setViewInventoryModalVisible(false)}
                  style={styles.pickerCloseBtn}
                >
                  <Ionicons name="close" size={18} color={Colors.navyDeep} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 12 }}
            >
              {selectedItems.length === 0 ? (
                <View style={styles.emptyModalBox}>
                  <MaterialCommunityIcons
                    name="package-variant"
                    size={42}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.emptyModalTitle}>
                    No Inventory Items Added
                  </Text>
                  <Text style={styles.emptyModalSub}>
                    Close this popup and tap "+ Add" on items to build the
                    shifting inventory list.
                  </Text>
                </View>
              ) : (
                selectedItems.map(item => (
                  <View key={item.item_id} style={styles.modalInvRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addedItemName}>{item.name}</Text>
                      <Text style={styles.addedItemMeta}>
                        {item.quantity} × {item.volume_cft} CFT ={' '}
                        <Text style={styles.addedItemCftBold}>
                          {item.quantity * item.volume_cft} CFT
                        </Text>
                      </Text>
                    </View>

                    <View style={styles.qtyStepper}>
                      <TouchableOpacity
                        style={styles.qtyBtn}
                        onPress={() => updateInventoryQty(item, -1)}
                      >
                        <Ionicons
                          name="remove"
                          size={15}
                          color={Colors.navyDeep}
                        />
                      </TouchableOpacity>
                      <Text style={styles.qtyText}>{item.quantity}</Text>
                      <TouchableOpacity
                        style={[styles.qtyBtn, styles.qtyBtnAdd]}
                        onPress={() => updateInventoryQty(item, 1)}
                      >
                        <Ionicons name="add" size={15} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>

                    <TouchableOpacity
                      onPress={() => removeSelectedItem(item.item_id)}
                      style={styles.removeIconBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={17}
                        color={Colors.roseDark}
                      />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>

            {/* Bottom Summary inside View Inventory Modal */}
            <View style={styles.modalInvFooter}>
              <View style={styles.modalInvSummary}>
                <View>
                  <Text style={styles.modalInvSummaryLabel}>TOTAL VOLUME</Text>
                  <Text style={styles.modalInvSummaryValue}>
                    {totalCft} CFT
                  </Text>
                </View>
                <View style={styles.modalInvCountPill}>
                  <Text style={styles.modalInvCountText}>
                    {selectedItems.length} items · {totalItemUnits} qty
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.modalDoneBtn}
                onPress={() => setViewInventoryModalVisible(false)}
                activeOpacity={0.85}
              >
                <Text style={styles.modalDoneBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ============================================================ */}
      {/* CALENDAR DATE PICKER MODAL                                   */}
      {/* ============================================================ */}
      <Modal
        visible={datePickerVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setDatePickerVisible(false)}
      >
        <View style={styles.pickerBackdrop}>
          <View style={styles.pickerModalCard}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>
                {isTransportFlow
                  ? 'Select Transportation Date'
                  : 'Select Shifting Date'}
              </Text>
              <TouchableOpacity
                onPress={() => setDatePickerVisible(false)}
                style={styles.pickerCloseBtn}
              >
                <Ionicons name="close" size={18} color={Colors.navyDeep} />
              </TouchableOpacity>
            </View>

            {/* Month Navigation */}
            <View style={styles.calendarNavRow}>
              <TouchableOpacity
                style={styles.calendarNavBtn}
                onPress={() =>
                  setCalendarMonth(
                    prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
              >
                <Ionicons
                  name="chevron-back"
                  size={18}
                  color={Colors.navyDeep}
                />
              </TouchableOpacity>
              <Text style={styles.calendarMonthTitle}>
                {MONTH_NAMES[calendarMonth.getMonth()]}{' '}
                {calendarMonth.getFullYear()}
              </Text>
              <TouchableOpacity
                style={styles.calendarNavBtn}
                onPress={() =>
                  setCalendarMonth(
                    prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
              >
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={Colors.navyDeep}
                />
              </TouchableOpacity>
            </View>

            {/* Weekday Headers */}
            <View style={styles.calendarGrid}>
              {WEEKDAYS.map(day => (
                <View key={day} style={styles.calendarCell}>
                  <Text style={styles.calendarWeekdayText}>{day}</Text>
                </View>
              ))}

              {calendarDays.map((dayNum, idx) => {
                if (!dayNum) {
                  return (
                    <View key={`empty-${idx}`} style={styles.calendarCell} />
                  );
                }
                const cellDate = new Date(
                  calendarMonth.getFullYear(),
                  calendarMonth.getMonth(),
                  dayNum
                );
                const formatted = formatDdMmYyyy(cellDate);
                const isSelected = shiftingDate === formatted;
                return (
                  <TouchableOpacity
                    key={formatted}
                    style={styles.calendarCell}
                    onPress={() => {
                      setShiftingDate(formatted);
                      setDatePickerVisible(false);
                    }}
                  >
                    <View
                      style={[
                        styles.calendarDayCircle,
                        isSelected && styles.calendarDayCircleActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.calendarDayText,
                          isSelected && styles.calendarDayTextActive,
                        ]}
                      >
                        {dayNum}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ============================================================ */}
      {/* TIME PICKER MODAL (HOURS / MINUTES / AM-PM)                  */}
      {/* ============================================================ */}
      <Modal
        visible={timePickerVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setTimePickerVisible(false)}
      >
        <View style={styles.pickerBackdrop}>
          <View style={styles.pickerModalCard}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>
                {isTransportFlow
                  ? 'Select Transportation Time'
                  : 'Select Shifting Time'}
              </Text>
              <TouchableOpacity
                onPress={() => setTimePickerVisible(false)}
                style={styles.pickerCloseBtn}
              >
                <Ionicons name="close" size={18} color={Colors.navyDeep} />
              </TouchableOpacity>
            </View>

            {/* Live Selected Time Preview */}
            <View style={styles.timePreviewBox}>
              <Text style={styles.timePreviewText}>
                {draftHour}:{draftMinute} {draftPeriod}
              </Text>
            </View>

            {/* AM / PM Toggle */}
            <Text style={styles.fieldLabel}>AM / PM</Text>
            <View style={styles.twoColRow}>
              {(['AM', 'PM'] as const).map(period => {
                const active = draftPeriod === period;
                return (
                  <TouchableOpacity
                    key={period}
                    style={[
                      styles.periodBtn,
                      active && styles.periodBtnActive,
                    ]}
                    onPress={() => setDraftPeriod(period)}
                  >
                    <Text
                      style={[
                        styles.periodBtnText,
                        active && styles.periodBtnTextActive,
                      ]}
                    >
                      {period}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Hour Grid */}
            <Text style={styles.fieldLabel}>HOUR</Text>
            <View style={styles.timeGrid}>
              {HOURS_12.map(hr => {
                const active = draftHour === hr;
                return (
                  <TouchableOpacity
                    key={hr}
                    style={[
                      styles.timeGridCell,
                      active && styles.timeGridCellActive,
                    ]}
                    onPress={() => setDraftHour(hr)}
                  >
                    <Text
                      style={[
                        styles.timeGridText,
                        active && styles.timeGridTextActive,
                      ]}
                    >
                      {hr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Minute Selector */}
            <Text style={styles.fieldLabel}>MINUTES</Text>
            <View style={styles.twoColRow}>
              {MINUTE_STEPS.map(min => {
                const active = draftMinute === min;
                return (
                  <TouchableOpacity
                    key={min}
                    style={[
                      styles.periodBtn,
                      active && styles.periodBtnActive,
                    ]}
                    onPress={() => setDraftMinute(min)}
                  >
                    <Text
                      style={[
                        styles.periodBtnText,
                        active && styles.periodBtnTextActive,
                      ]}
                    >
                      :{min}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.secondaryActionBtn, { marginTop: 18 }]}
              onPress={() => {
                setShiftingTime(`${draftHour}:${draftMinute} ${draftPeriod}`);
                setTimePickerVisible(false);
              }}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.secondaryActionBtnText}>Confirm Time</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  stepperWrap: {
    backgroundColor: Colors.surface,
    paddingBottom: 4,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    ...Shadows.subtle,
  },
  progressTrack: {
    height: 4,
    backgroundColor: Colors.brandBlueSoft,
    marginHorizontal: 16,
    marginTop: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.brandBlue,
    borderRadius: 999,
  },
  stepperRow: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
    alignItems: 'center',
  },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepPillActive: {
    backgroundColor: Colors.brandBlueLight,
    borderWidth: 1.5,
    borderColor: Colors.brandBlue,
  },
  stepPillDone: {
    backgroundColor: Colors.emeraldLight,
    borderColor: Colors.emerald,
  },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: Colors.brandBlue,
  },
  stepDotDone: {
    backgroundColor: Colors.emerald,
  },
  stepDotText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  stepDotTextActive: {
    color: Colors.white,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  stepLabelActive: {
    color: Colors.brandBlueDark,
    fontWeight: '800',
  },
  stepLabelDone: {
    color: Colors.emeraldDark,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  stepContainer: {
    gap: 16,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.roseLight,
    borderWidth: 1,
    borderColor: Colors.rose,
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: Colors.roseDark,
    fontSize: 13,
    fontWeight: '700',
  },

  // -------------------------------------------------------------
  // EXECUTIVE NAVY HERO CARDS (App Design System)
  // -------------------------------------------------------------
  heroCard: {
    backgroundColor: Colors.navyDeep,
    borderRadius: 20,
    padding: 18,
    ...Shadows.elevated,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIconBlue: {
    backgroundColor: Colors.brandBlue,
  },
  heroIconIndigo: {
    backgroundColor: Colors.indigoAccent,
  },
  heroIconEmerald: {
    backgroundColor: Colors.emeraldDark,
  },
  heroIconOrange: {
    backgroundColor: Colors.brandOrange,
  },
  heroKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.9,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 2,
  },
  heroSubtitle: {
    fontSize: 12,
    color: '#CBD5E1',
    lineHeight: 18,
    marginTop: 10,
  },
  heroCountPill: {
    backgroundColor: Colors.navyElevated,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#93C5FD',
  },
  heroSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.navyElevated,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
    marginTop: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  countryCodePill: {
    backgroundColor: 'rgba(37, 99, 235, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.4)',
  },
  countryCodeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#93C5FD',
  },
  heroSearchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
  },
  heroStatusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  heroStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  heroGoldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  heroGoldBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  heroContextPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  heroContextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.navyElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  heroContextPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.navyElevated,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginTop: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.16)',
  },
  heroMetricItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  heroMetricLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.7,
  },
  heroMetricValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 3,
  },
  heroMetricValueSmall: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 3,
  },
  heroMetricSub: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 1,
  },
  heroMetricDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(148, 163, 184, 0.22)',
  },

  // -------------------------------------------------------------
  // STANDARD ELEVATED CARDS & HEADERS
  // -------------------------------------------------------------
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  cardIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  cardHeaderSub: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 1,
  },
  hintText: {
    fontSize: 12,
    color: Colors.brandBlue,
    fontWeight: '700',
  },

  // -------------------------------------------------------------
  // STEP 1: CUSTOMER CARDS
  // -------------------------------------------------------------
  selectedCustomerCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1.5,
    borderColor: Colors.emerald,
    ...Shadows.subtle,
  },
  selectedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.emeraldLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  selectedPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.emeraldDark,
    letterSpacing: 0.6,
  },
  idTagBadge: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  idTagBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  selectedCustomerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  selectedAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.emeraldDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedAvatarText: {
    fontSize: 15,
    fontWeight: '900',
    color: Colors.white,
  },
  selectedCustomerName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  selectedCustomerPhone: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.emeraldDark,
  },
  continueChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.emeraldDark,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  continueChipBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.white,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  customerRowSelected: {
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.brandBlueLight,
    borderWidth: 1.5,
  },
  customerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.brandBlueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerAvatarSelected: {
    backgroundColor: Colors.brandBlue,
  },
  customerAvatarInitials: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  customerNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  customerNameText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
    flexShrink: 1,
  },
  customerMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  customerPhoneText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  metaDot: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  customerIdMini: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  customerAddrLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  customerAddrText: {
    fontSize: 12,
    color: Colors.textMuted,
    flex: 1,
  },
  typeChip: {
    backgroundColor: Colors.indigoLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.indigoAccent,
  },
  selectArrowPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectArrowPillActive: {
    backgroundColor: Colors.brandBlue,
  },
  notFoundCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.amberBorder,
    ...Shadows.card,
  },
  notFoundIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.amberLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  notFoundTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navyDeep,
    textAlign: 'center',
  },
  notFoundSub: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 16,
  },
  notFoundHighlight: {
    fontWeight: '800',
    color: Colors.amberDark,
  },
  createCustomerCtaBtn: {
    width: '100%',
    backgroundColor: Colors.brandBlue,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.card,
  },
  createCustomerCtaText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.white,
  },

  // -------------------------------------------------------------
  // STEP 2: SERVICE CARDS
  // -------------------------------------------------------------
  serviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  serviceCardActive: {
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.brandBlueLight,
    ...Shadows.elevated,
  },
  serviceIconBox: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceIconBoxActive: {
    backgroundColor: Colors.brandBlue,
  },
  serviceCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  serviceCardDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  serviceTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  serviceFeatureTag: {
    backgroundColor: Colors.brandBlueSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  serviceFeatureTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  serviceFeatureTagOrange: {
    backgroundColor: Colors.brandOrangeLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  serviceFeatureTagOrangeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.brandOrange,
  },

  // -------------------------------------------------------------
  // STEP 3: LOCATION CARDS & ROUTE VISUALS
  // -------------------------------------------------------------
  routeStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderWidth: 1,
    borderColor: Colors.amberGold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  routeStatusPillReady: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderColor: Colors.emerald,
  },
  routeStatusText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FCD34D',
  },
  heroRouteSummary: {
    marginTop: 14,
    backgroundColor: Colors.navyElevated,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    gap: 6,
  },
  heroRoutePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroDotEmerald: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.emerald,
  },
  heroDotRose: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.rose,
  },
  heroRouteText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  heroRouteDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 4,
  },
  heroRouteDash: {
    width: 2,
    height: 14,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
  },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  swapBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  pickupCardAccent: {
    borderTopWidth: 3,
    borderTopColor: Colors.emerald,
  },
  dropCardAccent: {
    borderTopWidth: 3,
    borderTopColor: Colors.rose,
  },
  locationCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  pickupIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: Colors.emeraldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: Colors.roseLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationMicroTagEmerald: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.emeraldDark,
    letterSpacing: 0.7,
  },
  locationMicroTagRose: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.roseDark,
    letterSpacing: 0.7,
  },
  quickFillPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.brandBlueLight,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  quickFillPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.brandBlueDark,
  },
  accessPanel: {
    marginTop: 14,
    backgroundColor: Colors.background,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  accessPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  accessPanelTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.7,
  },
  subFieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 8,
    marginBottom: 6,
  },
  liftToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  liftToggleYesActive: {
    backgroundColor: Colors.emeraldLight,
    borderColor: Colors.emerald,
    borderWidth: 1.5,
  },
  liftToggleNoActive: {
    backgroundColor: Colors.amberLight,
    borderColor: Colors.amberGold,
    borderWidth: 1.5,
  },
  liftToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  iconInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 44,
  },
  iconInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  miniChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  miniChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  miniChipActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  miniChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  miniChipTextActive: {
    color: Colors.white,
  },
  routeBridgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: -4,
  },
  routeBridgeLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  routeBridgeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.brandBlueLight,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  routeBridgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },

  // -------------------------------------------------------------
  // STEP 4: INVENTORY HERO, LIST & VIEW INVENTORY MODAL
  // -------------------------------------------------------------
  heroCftBig: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 1,
  },
  inventoryHeroActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  cftBannerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.navyElevated,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  cftBannerBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  viewInventoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    ...Shadows.subtle,
  },
  viewInventoryBtnText: {
    fontSize: 12,
    fontWeight: '900',
    color: Colors.navyDeep,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  filterPillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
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
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  filterPillTextActive: {
    color: Colors.white,
  },
  inventoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inventoryRowActive: {
    backgroundColor: Colors.brandBlueLight,
    borderColor: Colors.brandBlue,
    borderWidth: 1.5,
  },
  inventoryIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inventoryIconBoxActive: {
    backgroundColor: Colors.brandBlue,
  },
  inventoryName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  inventoryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  cftUnitPill: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  cftUnitPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  cftSubtotalPill: {
    backgroundColor: Colors.emeraldLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  cftSubtotalPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.emeraldDark,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.brandBlue,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    ...Shadows.subtle,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.white,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnAdd: {
    backgroundColor: Colors.brandBlue,
  },
  qtyText: {
    minWidth: 20,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '900',
    color: Colors.navyDeep,
  },
  emptyInventoryBox: {
    alignItems: 'center',
    paddingVertical: 26,
    paddingHorizontal: 16,
  },
  emptyListText: {
    textAlign: 'center',
    color: Colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
  },

  // View Inventory Bottom Sheet Modal (matches Customer Creation Modal)
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    maxHeight: '85%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  sheetSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 1,
  },
  clearAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: Colors.roseLight,
  },
  clearAllBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.roseDark,
  },
  emptyModalBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 16,
  },
  emptyModalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginTop: 10,
  },
  emptyModalSub: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  modalInvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  addedItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  addedItemMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  addedItemCftBold: {
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  removeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.roseLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInvFooter: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 12,
  },
  modalInvSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.navyDeep,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  modalInvSummaryLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.7,
  },
  modalInvSummaryValue: {
    fontSize: 19,
    fontWeight: '900',
    color: '#34D399',
    marginTop: 1,
  },
  modalInvCountPill: {
    backgroundColor: Colors.navyElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  modalInvCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  modalDoneBtn: {
    backgroundColor: Colors.brandBlue,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  modalDoneBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '800',
  },

  // -------------------------------------------------------------
  // STEP 5: SCHEDULE, PACKING & CHARGES
  // -------------------------------------------------------------
  scheduleTriggerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    padding: 11,
  },
  scheduleTriggerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleTriggerValue: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  scheduleTriggerHint: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    marginTop: 1,
  },
  packingCard: {
    flex: 1,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  packingCardActive: {
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.brandBlueLight,
    ...Shadows.card,
  },
  packingIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recommendedTag: {
    backgroundColor: Colors.amberGold,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recommendedTagText: {
    fontSize: 9,
    fontWeight: '900',
    color: Colors.navyDeep,
    letterSpacing: 0.5,
  },
  packingTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginTop: 10,
  },
  packingTitleActive: {
    color: Colors.brandBlueDark,
  },
  packingDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 17,
  },
  unitInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
  },
  unitInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  rupeePrefix: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.emeraldDark,
  },
  unitTag: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  unitTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  navyFareBox: {
    marginTop: 16,
    backgroundColor: Colors.navyDeep,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...Shadows.card,
  },
  formulaPill: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.navyElevated,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 6,
  },
  formulaPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#93C5FD',
  },
  navyFareLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  navyFareAmount: {
    fontSize: 24,
    fontWeight: '900',
    color: '#34D399',
  },

  // -------------------------------------------------------------
  // STEP 6: BOOKING REVIEW CARDS & ROUTE TIMELINE
  // -------------------------------------------------------------
  readyStatusPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
    borderWidth: 1,
    borderColor: Colors.amberGold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  readyStatusText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FCD34D',
  },
  vendorNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  vendorNoticeText: {
    flex: 1,
    fontSize: 12,
    color: Colors.brandBlueDark,
    fontWeight: '600',
    lineHeight: 18,
  },
  reviewCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  reviewSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  editLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: Colors.brandBlueLight,
  },
  editLinkText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
  },
  reviewCustomerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reviewPrimary: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  reviewSecondary: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  serviceBadgePill: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  serviceBadgePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  timelineWrap: {
    paddingTop: 2,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  timelineRail: {
    width: 24,
    alignItems: 'center',
    marginRight: 10,
  },
  pickupNodeOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.emeraldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupNodeInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: Colors.emerald,
  },
  dropNodeOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.roseLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropNodeInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: Colors.rose,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: Colors.border,
    marginVertical: 4,
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 16,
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
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  metaPillOk: {
    backgroundColor: Colors.emeraldLight,
    borderColor: '#A7F3D0',
  },
  metaPillWarn: {
    backgroundColor: Colors.amberLight,
    borderColor: Colors.amberBorder,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  reviewLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.7,
  },
  reviewValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.navyDeep,
    marginTop: 2,
  },
  reviewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
    gap: 8,
  },
  reviewQtyPill: {
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  reviewQtyPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlueDark,
  },
  reviewCftText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    minWidth: 52,
    textAlign: 'right',
  },
  reviewFareFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    padding: 13,
    borderRadius: 14,
    backgroundColor: Colors.navyDeep,
  },
  reviewTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#E2E8F0',
  },
  reviewTotalValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#34D399',
  },

  // -------------------------------------------------------------
  // SHARED FORM CONTROLS & PICKER MODALS
  // -------------------------------------------------------------
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  multilineInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  secondaryActionBtn: {
    marginTop: 14,
    backgroundColor: Colors.brandBlue,
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Shadows.subtle,
  },
  secondaryActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  quickChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickChipActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  quickChipTextActive: {
    color: Colors.white,
    fontWeight: '800',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    ...Shadows.elevated,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceMuted,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: Colors.brandBlue,
    ...Shadows.card,
  },
  submitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: Colors.emeraldDark,
    ...Shadows.card,
  },
  nextBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  pickerTriggerText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  dropdownMenu: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
  },
  dropdownSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 40,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  dropdownSearchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  dropdownItemActive: {
    backgroundColor: Colors.brandBlueLight,
  },
  dropdownItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  dropdownItemMeta: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  pickerModalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 18,
    padding: 18,
    ...Shadows.elevated,
  },
  pickerModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  pickerModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  pickerCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarMonthTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCell: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
  },
  calendarWeekdayText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  calendarDayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayCircleActive: {
    backgroundColor: Colors.brandBlue,
  },
  calendarDayText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  calendarDayTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  timePreviewBox: {
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    marginBottom: 8,
  },
  timePreviewText: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.brandBlueDark,
    letterSpacing: 0.5,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  periodBtnActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  periodBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  periodBtnTextActive: {
    color: '#FFFFFF',
  },
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  timeGridCell: {
    width: '22.5%',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  timeGridCellActive: {
    backgroundColor: Colors.brandBlue,
    borderColor: Colors.brandBlue,
  },
  timeGridText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  timeGridTextActive: {
    color: '#FFFFFF',
  },
});
