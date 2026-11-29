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
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { LoadingDots } from '../../src/components/LoadingDots';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  CustomerMaster,
  CustomerType,
  InventoryItem,
  MaterialToTake,
  OrderType,
} from '../../src/types/models';

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;
type PackingTier = 'Standard' | 'Premium';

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
 * Screen 1: Customer lookup by mobile number
 * Screen 2: Service selection (Transportation / Packers and Movers)
 * Screen 3: Location selection (Pickup & Drop)
 * Screen 4: Inventory items addition with search, quantity & live Total CFT
 * Screen 5: Shifting Date & Time, Packing Type (Standard / Premium), Transport Charges (km * rate)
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
  const createCustomer = useAdminStore(state => state.createCustomer);

  const isEditMode = Boolean(editId);
  const existingOrder = editId ? getOrderById(String(editId)) : undefined;

  // Wizard Navigation
  const [step, setStep] = useState<WizardStep>(isEditMode ? 6 : 1);
  const [returnToReview, setReturnToReview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // -------------------------------------------------------------
  // SCREEN 1: Customer Lookup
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
  // Quick inline new-customer creation if not found
  const [showAddCustomerForm, setShowAddCustomerForm] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustType, setNewCustType] = useState<CustomerType>('Individual');
  const [newCustCity, setNewCustCity] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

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
  // SCREEN 4: Inventory Items
  // -------------------------------------------------------------
  const [inventorySearch, setInventorySearch] = useState('');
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
    () => customers.filter(c => c.active),
    [customers]
  );

  const normalizedQuery = normalizeDigits(mobileQuery);

  const matchingCustomers = useMemo(() => {
    if (!normalizedQuery) return [];
    return activeCustomers.filter(c =>
      normalizeDigits(c.mobile).includes(normalizedQuery)
    );
  }, [activeCustomers, normalizedQuery]);

  const activeInventory = useMemo(
    () => inventory.filter(i => i.active),
    [inventory]
  );

  const filteredInventory = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    if (!q) return activeInventory;
    return activeInventory.filter(
      item =>
        item.name.toLowerCase().includes(q) ||
        item.item_id.toLowerCase().includes(q)
    );
  }, [activeInventory, inventorySearch]);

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

  // -------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------
  const goToStep = (target: WizardStep, fromReview = false) => {
    setErrorMsg(null);
    setReturnToReview(fromReview);
    setStep(target);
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

  const handleQuickCreateCustomer = async () => {
    setErrorMsg(null);
    const digits = normalizeDigits(newCustMobile || mobileQuery);
    if (digits.length < 10) {
      setErrorMsg('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!newCustName.trim()) {
      setErrorMsg('Enter the new customer name.');
      return;
    }
    setIsCreatingCustomer(true);
    try {
      const created = await createCustomer({
        name: newCustName.trim(),
        mobile: digits.slice(-10),
        customer_type: newCustType,
        address: newCustAddress.trim() || 'Address to be confirmed',
        city: newCustCity.trim() || 'Coimbatore',
        active: true,
      });
      setShowAddCustomerForm(false);
      setNewCustName('');
      setNewCustMobile('');
      setNewCustCity('');
      setNewCustAddress('');
      handleSelectCustomer(created);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to add customer.');
    } finally {
      setIsCreatingCustomer(false);
    }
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

  const updateInventoryQty = (item: InventoryItem, delta: number) => {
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

  // -------------------------------------------------------------
  // Render
  // -------------------------------------------------------------
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
    >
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
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Check Customer Availability</Text>
              <Text style={styles.cardSubtitle}>
                Enter the customer's mobile number to check if they exist in
                Customer Master.
              </Text>

              <View style={styles.searchBox}>
                <Ionicons
                  name="call-outline"
                  size={18}
                  color={Colors.brandBlue}
                />
                <TextInput
                  style={styles.searchInput}
                  value={mobileQuery}
                  onChangeText={text => {
                    setMobileQuery(text);
                    setErrorMsg(null);
                  }}
                  placeholder="Enter mobile number (e.g. 9876543210)"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="phone-pad"
                  maxLength={15}
                />
                {mobileQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setMobileQuery('')}>
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={Colors.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Currently Selected Customer Banner (if returning to Step 1) */}
            {customerName !== '' && !normalizedQuery && (
              <View style={styles.selectedInfoCard}>
                <View style={styles.selectedInfoLeft}>
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={Colors.emeraldDark}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectedInfoLabel}>
                      SELECTED CUSTOMER
                    </Text>
                    <Text style={styles.selectedInfoTitle}>{customerName}</Text>
                    <Text style={styles.selectedInfoSub}>{customerMobile}</Text>
                  </View>
                </View>
              </View>
            )}

            {/* Matching Customers List */}
            {normalizedQuery.length > 0 && matchingCustomers.length > 0 && (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionLabel}>
                    AVAILABLE CUSTOMERS ({matchingCustomers.length})
                  </Text>
                  <Text style={styles.hintText}>Tap to select</Text>
                </View>

                {matchingCustomers.map(cust => {
                  const isSelected = selectedCustomerId === cust.customer_id;
                  return (
                    <TouchableOpacity
                      key={cust.customer_id}
                      style={[
                        styles.customerRow,
                        isSelected && styles.customerRowSelected,
                      ]}
                      onPress={() => handleSelectCustomer(cust)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.customerAvatar}>
                        <Ionicons
                          name="person"
                          size={18}
                          color={Colors.brandBlue}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowInline}>
                          <Text style={styles.customerNameText}>
                            {cust.name}
                          </Text>
                          <View style={styles.typeChip}>
                            <Text style={styles.typeChipText}>
                              {cust.customer_type}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.customerPhoneText}>
                          +91 {cust.mobile} · {cust.customer_id}
                        </Text>
                        {!!cust.city && (
                          <Text
                            style={styles.customerAddrText}
                            numberOfLines={1}
                          >
                            {cust.address ? `${cust.address}, ` : ''}
                            {cust.city}
                          </Text>
                        )}
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={Colors.brandBlue}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Not Found -> Add New Customer Option */}
            {normalizedQuery.length > 0 && matchingCustomers.length === 0 && (
              <View style={styles.card}>
                <View style={styles.notFoundHeader}>
                  <Ionicons
                    name="person-add-outline"
                    size={20}
                    color={Colors.amberDark}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.notFoundTitle}>
                      Customer Not Found
                    </Text>
                    <Text style={styles.notFoundSub}>
                      No customer matches "{mobileQuery}" in the list.
                    </Text>
                  </View>
                </View>

                {!showAddCustomerForm ? (
                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={() => {
                      setNewCustMobile(normalizedQuery);
                      setShowAddCustomerForm(true);
                      setErrorMsg(null);
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name="person-add"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.secondaryActionBtnText}>
                      Add New Customer
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View>
                    <Text style={styles.fieldLabel}>CUSTOMER NAME *</Text>
                    <TextInput
                      style={styles.input}
                      value={newCustName}
                      onChangeText={setNewCustName}
                      placeholder="e.g. Karthik Subramanian"
                      placeholderTextColor={Colors.textMuted}
                    />

                    <Text style={styles.fieldLabel}>MOBILE NUMBER *</Text>
                    <TextInput
                      style={styles.input}
                      value={newCustMobile}
                      onChangeText={setNewCustMobile}
                      placeholder="10-digit mobile number"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="phone-pad"
                      maxLength={15}
                    />

                    <Text style={styles.fieldLabel}>CUSTOMER TYPE</Text>
                    <View style={styles.chipRow}>
                      {(
                        ['Individual', 'Corporate', 'Broker'] as CustomerType[]
                      ).map(ct => (
                        <TouchableOpacity
                          key={ct}
                          style={[
                            styles.quickChip,
                            newCustType === ct && styles.quickChipActive,
                          ]}
                          onPress={() => setNewCustType(ct)}
                        >
                          <Text
                            style={[
                              styles.quickChipText,
                              newCustType === ct && styles.quickChipTextActive,
                            ]}
                          >
                            {ct}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.fieldLabel}>CITY</Text>
                    <TextInput
                      style={styles.input}
                      value={newCustCity}
                      onChangeText={setNewCustCity}
                      placeholder="e.g. Coimbatore"
                      placeholderTextColor={Colors.textMuted}
                    />

                    <Text style={styles.fieldLabel}>ADDRESS (OPTIONAL)</Text>
                    <TextInput
                      style={styles.input}
                      value={newCustAddress}
                      onChangeText={setNewCustAddress}
                      placeholder="Street / Area"
                      placeholderTextColor={Colors.textMuted}
                    />

                    <View style={styles.twoColRow}>
                      <TouchableOpacity
                        style={[
                          styles.backBtn,
                          { flex: 1, justifyContent: 'center', marginTop: 14 },
                        ]}
                        onPress={() => {
                          setShowAddCustomerForm(false);
                          setErrorMsg(null);
                        }}
                      >
                        <Text style={styles.backBtnText}>Cancel</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.secondaryActionBtn, { flex: 2 }]}
                        onPress={handleQuickCreateCustomer}
                        disabled={isCreatingCustomer}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={18}
                          color="#FFFFFF"
                        />
                        <Text style={styles.secondaryActionBtnText}>
                          {isCreatingCustomer
                            ? 'Saving...'
                            : 'Save & Continue'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 2: SERVICE SELECTION                                  */}
        {/* ============================================================ */}
        {step === 2 && (
          <View style={styles.stepContainer}>
            <Text style={styles.stepHeading}>Select Service</Text>
            <Text style={styles.stepSubheading}>
              Choose the service type for {customerName || 'this order'}.
            </Text>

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
                  orderType === 'PackersAndMovers' &&
                    styles.serviceIconBoxActive,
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
            <View style={styles.card}>
              <View style={styles.rowInline}>
                <View style={styles.pickupDot} />
                <Text style={styles.cardTitle}>Pickup Location *</Text>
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

              <Text style={styles.fieldLabel}>LIFT AVAILABLE</Text>
              <View style={styles.twoColRow}>
                {[
                  { label: 'Yes', value: true },
                  { label: 'No', value: false },
                ].map(opt => {
                  const active = pickupLiftAvailable === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.label}
                      style={[
                        styles.quickChip,
                        { flex: 1, alignItems: 'center', paddingVertical: 9 },
                        active && styles.quickChipActive,
                      ]}
                      onPress={() => setPickupLiftAvailable(opt.value)}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          active && styles.quickChipTextActive,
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
                  <Text style={styles.fieldLabel}>FLOOR NO</Text>
                  <TextInput
                    style={styles.input}
                    value={pickupFloorNo}
                    onChangeText={setPickupFloorNo}
                    placeholder="e.g. 2 or Ground"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>PARKING DISTANCE</Text>
                  <TextInput
                    style={styles.input}
                    value={pickupParkingDistance}
                    onChangeText={setPickupParkingDistance}
                    placeholder="e.g. 20 Meters"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.rowInline}>
                <View style={styles.dropDot} />
                <Text style={styles.cardTitle}>Drop Location *</Text>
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

              <Text style={styles.fieldLabel}>LIFT AVAILABLE</Text>
              <View style={styles.twoColRow}>
                {[
                  { label: 'Yes', value: true },
                  { label: 'No', value: false },
                ].map(opt => {
                  const active = dropLiftAvailable === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.label}
                      style={[
                        styles.quickChip,
                        { flex: 1, alignItems: 'center', paddingVertical: 9 },
                        active && styles.quickChipActive,
                      ]}
                      onPress={() => setDropLiftAvailable(opt.value)}
                    >
                      <Text
                        style={[
                          styles.quickChipText,
                          active && styles.quickChipTextActive,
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
                  <Text style={styles.fieldLabel}>FLOOR NO</Text>
                  <TextInput
                    style={styles.input}
                    value={dropFloorNo}
                    onChangeText={setDropFloorNo}
                    placeholder="e.g. 4 or Ground"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>PARKING DISTANCE</Text>
                  <TextInput
                    style={styles.input}
                    value={dropParkingDistance}
                    onChangeText={setDropParkingDistance}
                    placeholder="e.g. 30 Meters"
                    placeholderTextColor={Colors.textMuted}
                  />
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
            {/* Live Total CFT Banner */}
            <View style={styles.cftBanner}>
              <View>
                <Text style={styles.cftBannerLabel}>TOTAL CFT ADDED</Text>
                <Text style={styles.cftBannerValue}>{totalCft} CFT</Text>
              </View>
              <View style={styles.cftBannerBadge}>
                <MaterialCommunityIcons
                  name="cube-outline"
                  size={18}
                  color={Colors.brandBlue}
                />
                <Text style={styles.cftBannerBadgeText}>
                  {selectedItems.length} items · {totalItemUnits} qty
                </Text>
              </View>
            </View>

            {/* Search Inventory */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Search & Add Inventory</Text>
              <View style={styles.searchBox}>
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={Colors.textMuted}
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

              <View style={{ marginTop: 10 }}>
                {filteredInventory.length === 0 ? (
                  <Text style={styles.emptyListText}>
                    No inventory items match "{inventorySearch}".
                  </Text>
                ) : (
                  filteredInventory.map(item => {
                    const qty = getItemQty(item.item_id);
                    return (
                      <View key={item.item_id} style={styles.inventoryRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.inventoryName}>{item.name}</Text>
                          <Text style={styles.inventoryCft}>
                            {item.volume_cft} CFT / unit
                          </Text>
                        </View>

                        {qty === 0 ? (
                          <TouchableOpacity
                            style={styles.addBtn}
                            onPress={() => updateInventoryQty(item, 1)}
                          >
                            <Ionicons
                              name="add"
                              size={16}
                              color={Colors.brandBlue}
                            />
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
                              style={styles.qtyBtn}
                              onPress={() => updateInventoryQty(item, 1)}
                            >
                              <Ionicons
                                name="add"
                                size={15}
                                color={Colors.navyDeep}
                              />
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            {/* Added Items Summary */}
            {selectedItems.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>
                  ADDED ITEMS ({selectedItems.length})
                </Text>
                {selectedItems.map(item => (
                  <View key={item.item_id} style={styles.addedItemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addedItemName}>{item.name}</Text>
                      <Text style={styles.addedItemMeta}>
                        {item.quantity} × {item.volume_cft} CFT ={' '}
                        {item.quantity * item.volume_cft} CFT
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => removeSelectedItem(item.item_id)}
                      style={styles.removeIconBtn}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={Colors.roseDark}
                      />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 5: SHIFTING DATE/TIME, PACKING TYPE, TRANSPORT CHARGE */}
        {/* ============================================================ */}
        {step === 5 && (
          <View style={styles.stepContainer}>
            {/* Shifting / Transportation Date & Time */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {isTransportFlow
                  ? 'Transportation Date & Time'
                  : 'Shifting Date & Time'}
              </Text>

              <Text style={styles.fieldLabel}>
                {isTransportFlow ? 'TRANSPORTATION DATE *' : 'SHIFTING DATE *'}
              </Text>
              <TouchableOpacity
                style={styles.pickerTrigger}
                onPress={openDatePicker}
                activeOpacity={0.8}
              >
                <View style={styles.rowInline}>
                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.pickerTriggerText}>
                    {shiftingDate ||
                      (isTransportFlow
                        ? 'Select Transportation Date'
                        : 'Select Shifting Date')}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-down"
                  size={18}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>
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

              <Text style={styles.fieldLabel}>
                {isTransportFlow
                  ? 'TRANSPORTATION TIME (AM / PM) *'
                  : 'SHIFTING TIME (AM / PM) *'}
              </Text>
              <TouchableOpacity
                style={styles.pickerTrigger}
                onPress={openTimePicker}
                activeOpacity={0.8}
              >
                <View style={styles.rowInline}>
                  <Ionicons
                    name="time-outline"
                    size={18}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.pickerTriggerText}>
                    {shiftingTime ||
                      (isTransportFlow
                        ? 'Select Transportation Time'
                        : 'Select Shifting Time')}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-down"
                  size={18}
                  color={Colors.textMuted}
                />
              </TouchableOpacity>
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
                <Text style={styles.cardTitle}>Shipment CFT & Vehicle</Text>

                <Text style={styles.fieldLabel}>TOTAL VOLUME (CFT) *</Text>
                <TextInput
                  style={styles.input}
                  value={manualCft}
                  onChangeText={setManualCft}
                  placeholder="e.g. 420"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="numeric"
                />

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
                      const sourceList =
                        vehicles.filter(v => v.active).length > 0
                          ? vehicles.filter(v => v.active)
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
                <Text style={styles.cardTitle}>Packing Type</Text>
                <View style={styles.twoColRow}>
                  {(['Standard', 'Premium'] as PackingTier[]).map(tier => {
                    const active = packingType === tier;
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
                          <MaterialCommunityIcons
                            name={
                              tier === 'Premium'
                                ? 'shield-star-outline'
                                : 'package-variant'
                            }
                            size={22}
                            color={
                              active ? Colors.brandBlue : Colors.textSecondary
                            }
                          />
                          {active && (
                            <Ionicons
                              name="checkmark-circle"
                              size={18}
                              color={Colors.brandBlue}
                            />
                          )}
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
              <Text style={styles.cardTitle}>
                {isTransportFlow ? 'Total Fare' : 'Transportation Charges'}
              </Text>
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>DISTANCE (KM) *</Text>
                  <TextInput
                    style={styles.input}
                    value={distanceKm}
                    onChangeText={setDistanceKm}
                    placeholder="e.g. 250"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="numeric"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>RATE PER KM (₹) *</Text>
                  <TextInput
                    style={styles.input}
                    value={ratePerKm}
                    onChangeText={setRatePerKm}
                    placeholder="e.g. 18"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={styles.chargeSummaryBox}>
                <View>
                  <Text style={styles.chargeFormula}>
                    {parsedDistance} km × ₹{parsedRate}/km
                  </Text>
                  <Text style={styles.chargeSummaryLabel}>
                    {isTransportFlow
                      ? 'Total Fare (Distance × Rate)'
                      : 'Total Transportation Charges'}
                  </Text>
                </View>
                <Text style={styles.chargeSummaryAmount}>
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
            <View style={styles.vendorNotice}>
              <Ionicons
                name="eye-outline"
                size={18}
                color={Colors.brandBlueDark}
              />
              <Text style={styles.vendorNoticeText}>
                Review all details below. Once submitted, this order will be
                visible to vendors immediately.
              </Text>
            </View>

            {/* Review 1: Customer */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewSectionTitle}>1. Customer</Text>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(1, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={15}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.reviewPrimary}>{customerName}</Text>
              <Text style={styles.reviewSecondary}>
                {customerMobile}
                {selectedCustomerId ? ` · ${selectedCustomerId}` : ''}
              </Text>
            </View>

            {/* Review 2: Service */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewSectionTitle}>2. Service</Text>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(2, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={15}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.reviewPrimary}>
                {orderType === 'Transport'
                  ? 'Transportation'
                  : 'Packers and Movers'}
              </Text>
            </View>

            {/* Review 3: Locations */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewSectionTitle}>3. Locations</Text>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(3, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={15}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.reviewLabel}>PICKUP</Text>
              <Text style={styles.reviewValue}>{pickupLocation}</Text>
              <Text style={styles.reviewSecondary}>
                Floor: {pickupFloorNo.trim() || '0'} · Lift:{' '}
                {pickupLiftAvailable ? 'Yes' : 'No'} · Parking:{' '}
                {pickupParkingDistance.trim() || '0 Meters'}
              </Text>
              <Text style={[styles.reviewLabel, { marginTop: 8 }]}>DROP</Text>
              <Text style={styles.reviewValue}>{dropLocation}</Text>
              <Text style={styles.reviewSecondary}>
                Floor: {dropFloorNo.trim() || '0'} · Lift:{' '}
                {dropLiftAvailable ? 'Yes' : 'No'} · Parking:{' '}
                {dropParkingDistance.trim() || '0 Meters'}
              </Text>
            </View>

            {/* Review 4: Inventory (Packers & Movers only) */}
            {!isTransportFlow && (
              <View style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewSectionTitle}>
                    4. Inventory ({totalCft} CFT)
                  </Text>
                  <TouchableOpacity
                    style={styles.editLinkBtn}
                    onPress={() => goToStep(4, true)}
                  >
                    <Ionicons
                      name="create-outline"
                      size={15}
                      color={Colors.brandBlue}
                    />
                    <Text style={styles.editLinkText}>Edit</Text>
                  </TouchableOpacity>
                </View>
                {selectedItems.length === 0 ? (
                  <Text style={styles.reviewSecondary}>No items added</Text>
                ) : (
                  selectedItems.map(item => (
                    <View key={item.item_id} style={styles.reviewItemRow}>
                      <Text style={styles.reviewValue}>
                        {item.name} × {item.quantity}
                      </Text>
                      <Text style={styles.reviewSecondary}>
                        {item.quantity * item.volume_cft} CFT
                      </Text>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Review 5: Schedule, Vehicle/Packing & Total Fare */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <Text style={styles.reviewSectionTitle}>
                  {isTransportFlow
                    ? '4. CFT, Vehicle & Total Fare'
                    : '5. Schedule, Packing & Charges'}
                </Text>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(5, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={15}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.reviewItemRow}>
                <Text style={styles.reviewSecondary}>
                  {isTransportFlow
                    ? 'Transportation Date & Time'
                    : 'Shifting Date & Time'}
                </Text>
                <Text style={styles.reviewValue}>
                  {shiftingDate} · {shiftingTime}
                </Text>
              </View>
              {isTransportFlow && (
                <View style={styles.reviewItemRow}>
                  <Text style={styles.reviewSecondary}>Total Volume (CFT)</Text>
                  <Text style={styles.reviewValue}>{effectiveCft} CFT</Text>
                </View>
              )}
              <View style={styles.reviewItemRow}>
                <Text style={styles.reviewSecondary}>
                  {isTransportFlow ? 'Vehicle' : 'Packing Type'}
                </Text>
                <Text style={styles.reviewValue}>
                  {isTransportFlow ? vehicleType : packingType}
                </Text>
              </View>
              <View style={styles.reviewItemRow}>
                <Text style={styles.reviewSecondary}>Distance × Rate</Text>
                <Text style={styles.reviewValue}>
                  {parsedDistance} km × ₹{parsedRate}/km
                </Text>
              </View>
              <View style={styles.reviewTotalRow}>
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
        style={[
          styles.footerBar,
          { paddingBottom: insets.bottom + 14 },
        ]}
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
                  return <View key={`empty-${idx}`} style={styles.calendarCell} />;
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
    paddingVertical: 12,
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
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 14,
    lineHeight: 19,
  },
  stepHeading: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.navyDeep,
    letterSpacing: -0.2,
  },
  stepSubheading: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: -10,
    marginBottom: 4,
    lineHeight: 19,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  hintText: {
    fontSize: 12,
    color: Colors.brandBlue,
    fontWeight: '700',
    marginBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
    ...Shadows.subtle,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  selectedInfoCard: {
    backgroundColor: Colors.emeraldLight,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.emerald,
    ...Shadows.subtle,
  },
  selectedInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedInfoLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.emeraldDark,
    letterSpacing: 0.5,
  },
  selectedInfoTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  selectedInfoSub: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    backgroundColor: Colors.background,
    marginBottom: 8,
  },
  customerRowSelected: {
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.brandBlueLight,
  },
  customerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.brandBlueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  customerPhoneText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  customerAddrText: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  typeChip: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  notFoundHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.amberLight,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  notFoundTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.amberDark,
  },
  notFoundSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    backgroundColor: Colors.surface,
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
    minHeight: 88,
    textAlignVertical: 'top',
    marginTop: 6,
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
  serviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 20,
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
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceIconBoxActive: {
    backgroundColor: Colors.brandBlue,
  },
  serviceCardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  serviceCardDesc: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 19,
  },
  pickupDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: Colors.emerald,
  },
  dropDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: Colors.rose,
  },
  cftBanner: {
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    ...Shadows.card,
  },
  cftBannerLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.brandBlueDark,
    letterSpacing: 0.8,
  },
  cftBannerValue: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.brandBlueDark,
    marginTop: 3,
  },
  cftBannerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.brandBlue,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  cftBannerBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.white,
  },
  inventoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  inventoryName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.navyDeep,
  },
  inventoryCft: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.brandBlue,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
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
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
  },
  qtyText: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  emptyListText: {
    textAlign: 'center',
    color: Colors.textMuted,
    fontSize: 13,
    paddingVertical: 16,
  },
  addedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  addedItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  addedItemMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  removeIconBtn: {
    padding: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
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
    marginTop: 6,
  },
  packingCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    ...Shadows.subtle,
  },
  packingCardActive: {
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.brandBlueLight,
    ...Shadows.card,
  },
  packingTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginTop: 8,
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
  chargeSummaryBox: {
    marginTop: 16,
    backgroundColor: Colors.brandBlueLight,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadows.card,
  },
  chargeFormula: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.brandBlue,
  },
  chargeSummaryLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginTop: 3,
  },
  chargeSummaryAmount: {
    fontSize: 24,
    fontWeight: '900',
    color: Colors.brandBlueDark,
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
    fontSize: 13,
    color: Colors.brandBlueDark,
    fontWeight: '600',
    lineHeight: 19,
  },
  reviewCard: {
    backgroundColor: Colors.surface,
    borderRadius: 20,
    padding: 17,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadows.card,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  reviewSectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlueDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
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
  reviewPrimary: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  reviewSecondary: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  reviewLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  reviewValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  reviewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  reviewTotalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    marginTop: 6,
  },
  reviewTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  reviewTotalValue: {
    fontSize: 21,
    fontWeight: '900',
    color: Colors.brandBlueDark,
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
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  pickerTriggerText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  dropdownMenu: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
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
