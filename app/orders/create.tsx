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
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '../../src/components/AppHeader';
import { CityPickerModal } from '../../src/components/CityPickerModal';
import { CustomerFormModal } from '../../src/components/CustomerFormModal';
import { LoadingDots } from '../../src/components/LoadingDots';
import { uploadOrderInventoryPdfToDrive } from '../../src/services/sheetsApi';
import { useAdminStore } from '../../src/store/adminStore';
import { Colors, Shadows } from '../../src/theme/colors';
import {
  CustomerMaster,
  OrderType,
} from '../../src/types/models';
import {
  formatFileSize,
  readPickedAssetAsBase64,
  validatePdfFile,
} from '../../src/utils/pdfUpload';

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;
type PackingTier = 'Standard' | 'Premium';

const STEP_META: { step: WizardStep; short: string; title: string }[] = [
  { step: 1, short: 'Customer', title: 'Customer Lookup' },
  { step: 2, short: 'Service', title: 'Service Selection' },
  { step: 3, short: 'Location', title: 'Pickup & Drop Locations' },
  { step: 4, short: 'Inventory', title: 'Inventory List PDF' },
  { step: 5, short: 'Schedule', title: 'Schedule, Packing & Charges' },
  { step: 6, short: 'Addons', title: 'Select Addons' },
  { step: 7, short: 'Review', title: 'Booking Review' },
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

const FLOOR_OPTIONS = [
  'Ground Floor',
  ...Array.from({ length: 20 }, (_, i) => {
    const n = i + 1;
    const suffix =
      n % 100 >= 11 && n % 100 <= 13
        ? 'th'
        : n % 10 === 1
          ? 'st'
          : n % 10 === 2
            ? 'nd'
            : n % 10 === 3
              ? 'rd'
              : 'th';
    return `${n}${suffix} Floor`;
  }),
];

function normalizeFloorLabel(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  const lower = val.toLowerCase();
  if (lower === '0' || lower === 'ground' || lower === 'ground floor') {
    return 'Ground Floor';
  }
  const num = parseInt(val, 10);
  if (!Number.isNaN(num) && String(num) === val && num >= 1 && num <= 20) {
    return FLOOR_OPTIONS[num];
  }
  return val;
}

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

/**
 * 6-Step Order Creation & Edit Wizard
 * Screen 1: Customer lookup by mobile number (+ Customer Master Creation Modal)
 * Screen 2: Service selection (Transportation / Packers and Movers)
 * Screen 3: Location selection (Pickup & Drop route & access logistics)
 * Screen 4: Inventory List PDF upload to Google Drive & PDF viewer
 * Screen 5: Shifting Date & Time, Packing Type / Vehicle, Transport Charges (km * rate)
 * Screen 6: Booking Review with per-section Edit & Submit (published as Available to vendors)
 */
export default function CreateEditOrderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { editId } = useLocalSearchParams<{ editId?: string }>();

  const getOrderById = useAdminStore(state => state.getOrderById);
  const customers = useAdminStore(state => state.customers);
  const vehicles = useAdminStore(state => state.vehicles);
  const addons = useAdminStore(state => state.addons);
  const customApiUrl = useAdminStore(state => state.customApiUrl);
  const createOrder = useAdminStore(state => state.createOrder);
  const updateOrder = useAdminStore(state => state.updateOrder);

  const isEditMode = Boolean(editId);
  const existingOrder = editId ? getOrderById(String(editId)) : undefined;

  // Wizard Navigation
  const [step, setStep] = useState<WizardStep>(isEditMode ? 7 : 1);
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
  const [pickupCity, setPickupCity] = useState(
    existingOrder?.pickup_city || ''
  );
  const [pickupState, setPickupState] = useState(
    existingOrder?.pickup_state || ''
  );
  const [pickupPincode, setPickupPincode] = useState(
    existingOrder?.pickup_pincode || ''
  );
  const [pickupLiftAvailable, setPickupLiftAvailable] = useState<boolean>(
    initialPickupMeta.lift
  );
  const [pickupFloorNo, setPickupFloorNo] = useState(
    normalizeFloorLabel(initialPickupMeta.floor)
  );
  const [pickupParkingDistance, setPickupParkingDistance] = useState(
    initialPickupMeta.distance
  );

  const [dropLocation, setDropLocation] = useState(
    existingOrder?.drop_address || ''
  );
  const [dropCity, setDropCity] = useState(
    existingOrder?.drop_city || ''
  );
  const [dropState, setDropState] = useState(
    existingOrder?.drop_state || ''
  );
  const [dropPincode, setDropPincode] = useState(
    existingOrder?.drop_pincode || ''
  );
  const [dropLiftAvailable, setDropLiftAvailable] = useState<boolean>(
    initialDropMeta.lift
  );
  const [dropFloorNo, setDropFloorNo] = useState(
    normalizeFloorLabel(initialDropMeta.floor)
  );
  const [dropParkingDistance, setDropParkingDistance] = useState(
    initialDropMeta.distance
  );
  const [cityPickerTarget, setCityPickerTarget] = useState<
    'pickup' | 'drop' | null
  >(null);
  const [floorPickerTarget, setFloorPickerTarget] = useState<
    'pickup' | 'drop' | null
  >(null);

  // -------------------------------------------------------------
  // SCREEN 4: Inventory List PDF Upload (Stored in Google Drive)
  // -------------------------------------------------------------
  const [inventoryPdfName, setInventoryPdfName] = useState(
    existingOrder?.survey_file_name || ''
  );
  const [inventoryPdfUrl, setInventoryPdfUrl] = useState(
    existingOrder?.inventory_pdf_url || ''
  );
  const [inventoryPdfDriveId, setInventoryPdfDriveId] = useState(
    existingOrder?.inventory_pdf_drive_id || ''
  );
  const [inventoryPdfFolderUrl, setInventoryPdfFolderUrl] = useState(
    existingOrder?.inventory_pdf_folder_url || ''
  );
  const [inventoryPdfSize, setInventoryPdfSize] = useState<number | undefined>(
    existingOrder?.inventory_pdf_size
  );
  const [lastPickedPdfAsset, setLastPickedPdfAsset] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [isUploadingInventoryPdf, setIsUploadingInventoryPdf] = useState(false);
  const [inventoryUploadError, setInventoryUploadError] = useState<string | null>(
    null
  );
  const [estimatedCft, setEstimatedCft] = useState(
    existingOrder?.total_volume_cft ? String(existingOrder.total_volume_cft) : ''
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

  // -------------------------------------------------------------
  // SCREEN 6: Addons Selection
  // -------------------------------------------------------------
  const [selectedAddons, setSelectedAddons] = useState<string[]>(
    existingOrder?.addon_services || []
  );
  const [addonSearch, setAddonSearch] = useState('');

  const activeAddons = useMemo(
    () => addons.filter(a => !a.is_deleted && a.active),
    [addons]
  );

  const filteredActiveAddons = useMemo(() => {
    const q = addonSearch.trim().toLowerCase();
    if (!q) return activeAddons;
    return activeAddons.filter(a => a.title.toLowerCase().includes(q));
  }, [activeAddons, addonSearch]);

  const toggleAddonSelection = (title: string) => {
    setSelectedAddons(prev =>
      prev.includes(title) ? prev.filter(t => t !== title) : [...prev, title]
    );
  };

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

  const parsedDistance = Number(distanceKm) || 0;
  const parsedRate = Number(ratePerKm) || 0;
  const transportCharges = Math.round(parsedDistance * parsedRate);

  const isTransportFlow = orderType === 'Transport';
  const effectiveCft = isTransportFlow
    ? Number(manualCft) || 0
    : Number(estimatedCft) || 0;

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
      setPickupLocation(cust.address);
      if (cust.city) setPickupCity(cust.city);
      if (cust.state) setPickupState(cust.state);
      if (cust.pincode) setPickupPincode(cust.pincode);
    }
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
    } else {
      setStep(2);
    }
  };

  const handleSwapLocations = () => {
    const tmpLoc = pickupLocation;
    const tmpCity = pickupCity;
    const tmpState = pickupState;
    const tmpPin = pickupPincode;
    const tmpLift = pickupLiftAvailable;
    const tmpFloor = pickupFloorNo;
    const tmpDist = pickupParkingDistance;

    setPickupLocation(dropLocation);
    setPickupCity(dropCity);
    setPickupState(dropState);
    setPickupPincode(dropPincode);
    setPickupLiftAvailable(dropLiftAvailable);
    setPickupFloorNo(dropFloorNo);
    setPickupParkingDistance(dropParkingDistance);

    setDropLocation(tmpLoc);
    setDropCity(tmpCity);
    setDropState(tmpState);
    setDropPincode(tmpPin);
    setDropLiftAvailable(tmpLift);
    setDropFloorNo(tmpFloor);
    setDropParkingDistance(tmpDist);
  };

  const handleSelectService = (type: OrderType) => {
    setErrorMsg(null);
    setOrderType(type);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
    } else {
      setStep(3);
    }
  };

  const uploadInventoryPdfAsset = async (
    asset: DocumentPicker.DocumentPickerAsset
  ) => {
    setErrorMsg(null);
    setInventoryUploadError(null);
    setIsUploadingInventoryPdf(true);
    setInventoryPdfName(asset.name || 'inventory_list.pdf');
    setInventoryPdfSize(asset.size);
    setInventoryPdfUrl('');
    setInventoryPdfDriveId('');
    setInventoryPdfFolderUrl('');

    try {
      const base64Data = await readPickedAssetAsBase64(asset);
      const result = await uploadOrderInventoryPdfToDrive(
        {
          orderRef: existingOrder?.order_id || existingOrder?.booking_id,
          bookingId: existingOrder?.booking_id,
          customerName: customerName.trim() || undefined,
          fileName: asset.name || 'inventory_list.pdf',
          mimeType: asset.mimeType || 'application/pdf',
          base64Data,
          fileSize: asset.size,
        },
        customApiUrl
      );

      if (!result.success || !(result.driveUrl || result.fileUrl)) {
        const msg =
          result.error ||
          'Could not upload Inventory PDF to Google Drive. Please try again.';
        setInventoryUploadError(msg);
        Alert.alert('Google Drive Upload Failed', msg);
        return;
      }

      const resolvedUrl = result.driveUrl || result.fileUrl || '';
      setInventoryPdfName(result.fileName || asset.name || 'inventory_list.pdf');
      setInventoryPdfUrl(resolvedUrl);
      setInventoryPdfDriveId(result.driveFileId || '');
      setInventoryPdfFolderUrl(result.driveFolderUrl || '');
      setInventoryPdfSize(result.fileSize ?? asset.size);
    } catch (err: any) {
      const msg = err?.message || 'Failed to upload Inventory PDF to Google Drive.';
      setInventoryUploadError(msg);
      Alert.alert('Upload Error', msg);
    } finally {
      setIsUploadingInventoryPdf(false);
    }
  };

  const handlePickInventoryPdf = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
        base64: true,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }
      const asset = res.assets[0];
      const validation = validatePdfFile(asset, 'inventory list');
      if (!validation.valid) {
        Alert.alert(
          'Invalid PDF File',
          validation.error || 'Please select a valid PDF file (max 10 MB).'
        );
        return;
      }
      setLastPickedPdfAsset(asset);
      await uploadInventoryPdfAsset(asset);
    } catch (err: any) {
      Alert.alert(
        'File Picker Error',
        err?.message || 'Unable to select PDF file.'
      );
    }
  };

  const handleRemoveInventoryPdf = () => {
    setInventoryPdfName('');
    setInventoryPdfUrl('');
    setInventoryPdfDriveId('');
    setInventoryPdfFolderUrl('');
    setInventoryPdfSize(undefined);
    setLastPickedPdfAsset(null);
    setInventoryUploadError(null);
  };

  const handleViewInventoryPdf = async () => {
    if (!inventoryPdfUrl) {
      Alert.alert(
        'PDF Not Uploaded Yet',
        'Please wait for the Inventory PDF to finish uploading to Google Drive.'
      );
      return;
    }
    try {
      await Linking.openURL(inventoryPdfUrl);
    } catch {
      Alert.alert('Cannot Open PDF', 'Unable to open the Google Drive PDF link.');
    }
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
      if (!pickupCity.trim() || !dropCity.trim()) {
        setErrorMsg('Please select both Pickup City and Drop City.');
        return;
      }
      if (!pickupFloorNo.trim()) {
        setErrorMsg('Please select Pickup Floor No.');
        return;
      }
      if (!pickupParkingDistance.trim()) {
        setErrorMsg('Please enter or select Pickup Parking Distance.');
        return;
      }
    } else if (step === 4) {
      if (isUploadingInventoryPdf) {
        setErrorMsg('Please wait for the Inventory PDF upload to finish.');
        return;
      }
      if (!inventoryPdfName.trim()) {
        setErrorMsg('Please upload the Inventory List PDF to continue.');
        return;
      }
      if (!inventoryPdfUrl) {
        setErrorMsg(
          inventoryUploadError ||
            'Inventory PDF must be uploaded to Google Drive before continuing.'
        );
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
      setStep(7);
    } else if (step === 3 && isTransportFlow) {
      setStep(5);
    } else if (step < 7) {
      setStep((step + 1) as WizardStep);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (returnToReview) {
      setReturnToReview(false);
      setStep(7);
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
    if (!pickupCity.trim() || !dropCity.trim()) {
      setErrorMsg('Pickup and Drop cities are required.');
      return;
    }
    if (!pickupFloorNo.trim() || !pickupParkingDistance.trim()) {
      setErrorMsg('Pickup Floor No and Parking Distance are required.');
      return;
    }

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
          pickup_city: pickupCity.trim() || undefined,
          pickup_state: pickupState.trim() || undefined,
          pickup_pincode: pickupPincode.trim() || undefined,
          pickup_meta: pickupMetaStr,
          drop_address: dropLocation.trim(),
          drop_city: dropCity.trim() || undefined,
          drop_state: dropState.trim() || undefined,
          drop_pincode: dropPincode.trim() || undefined,
          drop_meta: dropMetaStr,
          survey_file_name: isTransportFlow
            ? undefined
            : inventoryPdfName.trim() || undefined,
          inventory_pdf_url: isTransportFlow
            ? undefined
            : inventoryPdfUrl.trim() || undefined,
          inventory_pdf_drive_id: isTransportFlow
            ? undefined
            : inventoryPdfDriveId.trim() || undefined,
          inventory_pdf_folder_url: isTransportFlow
            ? undefined
            : inventoryPdfFolderUrl.trim() || undefined,
          inventory_pdf_size: isTransportFlow ? undefined : inventoryPdfSize,
          materials_to_take: isTransportFlow
            ? []
            : existingOrder?.materials_to_take || [],
          total_volume_cft: effectiveCft,
          shifting_date: shiftingDate.trim(),
          trip_datetime: combinedTripDatetime,
          packing_type: orderType === 'Transport' ? undefined : packingType,
          vehicle_type: orderType === 'Transport' ? vehicleType : undefined,
          addon_services: selectedAddons,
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
          pickup_city: pickupCity.trim() || undefined,
          pickup_state: pickupState.trim() || undefined,
          pickup_pincode: pickupPincode.trim() || undefined,
          pickup_meta: pickupMetaStr,
          drop_address: dropLocation.trim(),
          drop_city: dropCity.trim() || undefined,
          drop_state: dropState.trim() || undefined,
          drop_pincode: dropPincode.trim() || undefined,
          drop_meta: dropMetaStr,
          survey_file_name: isTransportFlow
            ? undefined
            : inventoryPdfName.trim() || undefined,
          inventory_pdf_url: isTransportFlow
            ? undefined
            : inventoryPdfUrl.trim() || undefined,
          inventory_pdf_drive_id: isTransportFlow
            ? undefined
            : inventoryPdfDriveId.trim() || undefined,
          inventory_pdf_folder_url: isTransportFlow
            ? undefined
            : inventoryPdfFolderUrl.trim() || undefined,
          inventory_pdf_size: isTransportFlow ? undefined : inventoryPdfSize,
          materials_to_take: [],
          total_volume_cft: effectiveCft,
          shifting_date: shiftingDate.trim(),
          trip_datetime: combinedTripDatetime,
          packing_type: orderType === 'Transport' ? undefined : packingType,
          vehicle_type: orderType === 'Transport' ? vehicleType : undefined,
          addon_services: selectedAddons,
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
                    onPress={() => {
                      setPickupLocation(selectedCustomerRecord.address || '');
                      setPickupCity(selectedCustomerRecord.city || '');
                      setPickupState(selectedCustomerRecord.state || '');
                      setPickupPincode(selectedCustomerRecord.pincode || '');
                    }}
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
                placeholder="Enter complete pickup address with street & landmark"
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={3}
              />

              {/* Pickup City, State (Master) & Pincode */}
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>CITY *</Text>
                  <TouchableOpacity
                    style={[styles.input, styles.cityPickerTrigger]}
                    onPress={() => setCityPickerTarget('pickup')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={
                        pickupCity
                          ? styles.cityPickerValueText
                          : styles.cityPickerPlaceholderText
                      }
                      numberOfLines={1}
                    >
                      {pickupCity || 'Select City'}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={Colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>PINCODE</Text>
                  <TextInput
                    style={styles.input}
                    value={pickupPincode}
                    onChangeText={setPickupPincode}
                    placeholder="e.g. 641002"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>
              </View>

              <Text style={styles.subFieldLabel}>STATE (AUTO-POPULATED)</Text>
              <TextInput
                style={[styles.input, styles.autoFilledInput]}
                value={pickupState}
                editable={false}
                placeholder="Auto-populated from City-State Master"
                placeholderTextColor={Colors.textMuted}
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
                    <Text style={styles.subFieldLabel}>FLOOR NO *</Text>
                    <TouchableOpacity
                      style={styles.iconInputWrap}
                      onPress={() => setFloorPickerTarget('pickup')}
                      activeOpacity={0.8}
                    >
                      <MaterialCommunityIcons
                        name="stairs"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.iconInput,
                          !pickupFloorNo && { color: Colors.textMuted },
                        ]}
                        numberOfLines={1}
                      >
                        {pickupFloorNo || 'Select Floor'}
                      </Text>
                      <Ionicons
                        name="chevron-down"
                        size={15}
                        color={Colors.textSecondary}
                      />
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.subFieldLabel}>PARKING DISTANCE *</Text>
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
                placeholder="Enter complete drop address with street & landmark"
                placeholderTextColor={Colors.textMuted}
                multiline
                numberOfLines={3}
              />

              {/* Drop City, State (Master) & Pincode */}
              <View style={styles.twoColRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>CITY *</Text>
                  <TouchableOpacity
                    style={[styles.input, styles.cityPickerTrigger]}
                    onPress={() => setCityPickerTarget('drop')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={
                        dropCity
                          ? styles.cityPickerValueText
                          : styles.cityPickerPlaceholderText
                      }
                      numberOfLines={1}
                    >
                      {dropCity || 'Select City'}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={Colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subFieldLabel}>PINCODE</Text>
                  <TextInput
                    style={styles.input}
                    value={dropPincode}
                    onChangeText={setDropPincode}
                    placeholder="e.g. 560001"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={6}
                  />
                </View>
              </View>

              <Text style={styles.subFieldLabel}>STATE (AUTO-POPULATED)</Text>
              <TextInput
                style={[styles.input, styles.autoFilledInput]}
                value={dropState}
                editable={false}
                placeholder="Auto-populated from City-State Master"
                placeholderTextColor={Colors.textMuted}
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
                    <TouchableOpacity
                      style={styles.iconInputWrap}
                      onPress={() => setFloorPickerTarget('drop')}
                      activeOpacity={0.8}
                    >
                      <MaterialCommunityIcons
                        name="stairs"
                        size={16}
                        color={Colors.textMuted}
                      />
                      <Text
                        style={[
                          styles.iconInput,
                          !dropFloorNo && { color: Colors.textMuted },
                        ]}
                        numberOfLines={1}
                      >
                        {dropFloorNo || 'Select Floor'}
                      </Text>
                      <Ionicons
                        name="chevron-down"
                        size={15}
                        color={Colors.textSecondary}
                      />
                    </TouchableOpacity>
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
        {/* SCREEN 4: INVENTORY LIST PDF UPLOAD (GOOGLE DRIVE)           */}
        {/* ============================================================ */}
        {step === 4 && (
          <View style={styles.stepContainer}>
            {/* Executive Navy Inventory PDF Hero Banner */}
            <View style={styles.heroCard}>
              <View style={styles.heroTopRow}>
                <View style={styles.heroLeft}>
                  <View style={[styles.heroIconBadge, styles.heroIconOrange]}>
                    <MaterialCommunityIcons
                      name="file-pdf-box"
                      size={24}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroKicker}>INVENTORY LIST PDF</Text>
                    <Text style={styles.heroTitle} numberOfLines={1}>
                      {inventoryPdfUrl
                        ? 'Stored in Google Drive'
                        : isUploadingInventoryPdf
                        ? 'Uploading to Drive...'
                        : 'No PDF Uploaded Yet'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.inventoryHeroActionRow}>
                <View style={styles.cftBannerBadge}>
                  <MaterialCommunityIcons
                    name="google-drive"
                    size={15}
                    color="#93C5FD"
                  />
                  <Text style={styles.cftBannerBadgeText} numberOfLines={1}>
                    {inventoryPdfName
                      ? `${inventoryPdfName}${
                          inventoryPdfSize
                            ? ` · ${formatFileSize(inventoryPdfSize)}`
                            : ''
                        }`
                      : 'PDF up to 10 MB'}
                  </Text>
                </View>

                {Boolean(inventoryPdfUrl) && (
                  <TouchableOpacity
                    style={styles.viewInventoryBtn}
                    onPress={handleViewInventoryPdf}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name="eye-outline"
                      size={15}
                      color={Colors.navyDeep}
                    />
                    <Text style={styles.viewInventoryBtnText}>View PDF</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Upload Inventory List PDF Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.cardIconCircle}>
                    <MaterialCommunityIcons
                      name="file-upload-outline"
                      size={16}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <View>
                    <Text style={styles.cardHeaderTitle}>
                      Upload Inventory List (PDF)
                    </Text>
                    <Text style={styles.cardHeaderSub}>
                      Stored in Google Drive and viewable from the order
                    </Text>
                  </View>
                </View>
              </View>

              {isUploadingInventoryPdf ? (
                <View style={styles.pdfUploadingBox}>
                  <ActivityIndicator size="large" color={Colors.brandBlue} />
                  <Text style={styles.pdfUploadingTitle}>
                    Uploading Inventory PDF to Google Drive...
                  </Text>
                  <Text style={styles.pdfUploadingSub} numberOfLines={1}>
                    {inventoryPdfName}
                  </Text>
                </View>
              ) : !inventoryPdfName ? (
                <TouchableOpacity
                  style={styles.pdfDropzone}
                  onPress={handlePickInventoryPdf}
                  activeOpacity={0.8}
                >
                  <View style={styles.pdfDropzoneIcon}>
                    <MaterialCommunityIcons
                      name="file-pdf-box"
                      size={32}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <Text style={styles.pdfDropzoneTitle}>
                    Tap to Select Inventory List PDF
                  </Text>
                  <Text style={styles.pdfDropzoneSub}>
                    Only .pdf files up to 10 MB · Auto-saved to Google Drive
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.pdfFileCard}>
                  <View style={styles.pdfFileTopRow}>
                    <View style={styles.pdfFileIconBox}>
                      <MaterialCommunityIcons
                        name="file-pdf-box"
                        size={26}
                        color="#DC2626"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pdfFileName} numberOfLines={2}>
                        {inventoryPdfName}
                      </Text>
                      <View style={styles.pdfFileMetaRow}>
                        {!!inventoryPdfSize && (
                          <Text style={styles.pdfFileSizeText}>
                            {formatFileSize(inventoryPdfSize)}
                          </Text>
                        )}
                        {inventoryPdfUrl ? (
                          <View style={styles.pdfDriveSavedPill}>
                            <Ionicons
                              name="checkmark-circle"
                              size={12}
                              color="#15803D"
                            />
                            <Text style={styles.pdfDriveSavedText}>
                              Stored in Drive
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.pdfDriveErrorPill}>
                            <Ionicons
                              name="alert-circle"
                              size={12}
                              color={Colors.roseDark}
                            />
                            <Text style={styles.pdfDriveErrorText}>
                              Upload Incomplete
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  {!!inventoryUploadError && (
                    <Text style={styles.pdfErrorMsg}>{inventoryUploadError}</Text>
                  )}

                  <View style={styles.pdfActionRow}>
                    {Boolean(inventoryPdfUrl) && (
                      <TouchableOpacity
                        style={styles.pdfPrimaryActionBtn}
                        onPress={handleViewInventoryPdf}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name="eye-outline"
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text style={styles.pdfPrimaryActionText}>
                          View PDF
                        </Text>
                      </TouchableOpacity>
                    )}

                    {!inventoryPdfUrl && lastPickedPdfAsset && (
                      <TouchableOpacity
                        style={styles.pdfPrimaryActionBtn}
                        onPress={() => uploadInventoryPdfAsset(lastPickedPdfAsset)}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name="cloud-upload-outline"
                          size={16}
                          color="#FFFFFF"
                        />
                        <Text style={styles.pdfPrimaryActionText}>
                          Retry Upload
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.pdfSecondaryActionBtn}
                      onPress={handlePickInventoryPdf}
                      activeOpacity={0.85}
                    >
                      <Ionicons
                        name="swap-horizontal-outline"
                        size={15}
                        color={Colors.navyDeep}
                      />
                      <Text style={styles.pdfSecondaryActionText}>Replace</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.pdfRemoveBtn}
                      onPress={handleRemoveInventoryPdf}
                      activeOpacity={0.85}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={Colors.roseDark}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Optional Estimated Volume (CFT) */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.cardIconCircle}>
                    <MaterialCommunityIcons
                      name="cube-outline"
                      size={16}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <View>
                    <Text style={styles.cardHeaderTitle}>
                      Estimated Volume (Optional)
                    </Text>
                    <Text style={styles.cardHeaderSub}>
                      Enter total CFT from the survey PDF if available
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>ESTIMATED TOTAL CFT</Text>
              <TextInput
                style={styles.input}
                value={estimatedCft}
                onChangeText={t => setEstimatedCft(t.replace(/[^\d.]/g, ''))}
                placeholder="e.g. 450 (optional)"
                placeholderTextColor={Colors.textMuted}
                keyboardType="numeric"
              />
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
        {/* SCREEN 6: ADDONS SELECTION                                   */}
        {/* ============================================================ */}
        {step === 6 && (
          <View style={styles.stepContainer}>
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.cardIconCircle,
                      { backgroundColor: Colors.brandBlueLight },
                    ]}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={15}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardHeaderTitle}>Select AddOns</Text>
                    <Text style={styles.reviewSecondary}>
                      Choose optional add-on services from AddOns Master
                    </Text>
                  </View>
                </View>
                {selectedAddons.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSelectedAddons([])}
                    style={styles.editLinkBtn}
                  >
                    <Text style={styles.editLinkText}>Clear ({selectedAddons.length})</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: Colors.surfaceMuted,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: Colors.border,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  marginBottom: 12,
                  gap: 8,
                }}
              >
                <Ionicons name="search" size={16} color={Colors.textMuted} />
                <TextInput
                  style={{ flex: 1, fontSize: 13.5, color: Colors.textPrimary, padding: 0 }}
                  value={addonSearch}
                  onChangeText={setAddonSearch}
                  placeholder="Search addons by title..."
                  placeholderTextColor={Colors.textMuted}
                />
                {addonSearch.length > 0 && (
                  <TouchableOpacity onPress={() => setAddonSearch('')}>
                    <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              {filteredActiveAddons.length === 0 ? (
                <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
                  <Ionicons
                    name="sparkles-outline"
                    size={30}
                    color={Colors.textMuted}
                  />
                  <Text style={styles.reviewValue}>No Active AddOns Found</Text>
                  <Text style={styles.reviewSecondary}>
                    Add or activate addons in Masters → AddOns.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {filteredActiveAddons.map(item => {
                    const isSelected = selectedAddons.includes(item.title);
                    return (
                      <TouchableOpacity
                        key={item.addon_id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 14,
                          paddingVertical: 13,
                          borderRadius: 12,
                          borderWidth: 1.5,
                          borderColor: isSelected
                            ? Colors.brandBlue
                            : Colors.border,
                          backgroundColor: isSelected
                            ? Colors.brandBlueLight
                            : Colors.surface,
                        }}
                        onPress={() => toggleAddonSelection(item.title)}
                        activeOpacity={0.8}
                      >
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text
                            style={{
                              fontSize: 14,
                              fontWeight: '700',
                              color: isSelected
                                ? Colors.brandBlueDark
                                : Colors.textPrimary,
                            }}
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={{
                              fontSize: 11.5,
                              color: Colors.textMuted,
                              marginTop: 2,
                            }}
                          >
                            {item.addon_id}
                          </Text>
                        </View>
                        <Ionicons
                          name={isSelected ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={
                            isSelected ? Colors.brandBlue : Colors.textMuted
                          }
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        )}

        {/* ============================================================ */}
        {/* SCREEN 7: BOOKING REVIEW SCREEN                              */}
        {/* ============================================================ */}
        {step === 7 && (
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
                    {(pickupCity || pickupState || pickupPincode) && (
                      <Text style={styles.reviewSubLocation}>
                        {[pickupCity, pickupState].filter(Boolean).join(', ')}
                        {pickupPincode ? ` - ${pickupPincode}` : ''}
                      </Text>
                    )}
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
                    {(dropCity || dropState || dropPincode) && (
                      <Text style={styles.reviewSubLocation}>
                        {[dropCity, dropState].filter(Boolean).join(', ')}
                        {dropPincode ? ` - ${dropPincode}` : ''}
                      </Text>
                    )}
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

            {/* Review 4: Inventory PDF (Packers & Movers only) */}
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
                        name="file-pdf-box"
                        size={15}
                        color={Colors.indigoAccent}
                      />
                    </View>
                    <Text style={styles.reviewSectionTitle}>
                      Inventory List PDF
                      {effectiveCft > 0 ? ` · ${effectiveCft} CFT` : ''}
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

                {!inventoryPdfName ? (
                  <Text style={styles.reviewSecondary}>
                    No inventory PDF uploaded
                  </Text>
                ) : (
                  <View style={styles.reviewPdfRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.reviewValue} numberOfLines={2}>
                        {inventoryPdfName}
                      </Text>
                      <Text style={styles.reviewSecondary}>
                        {inventoryPdfSize
                          ? `${formatFileSize(inventoryPdfSize)} · `
                          : ''}
                        {inventoryPdfUrl
                          ? 'Stored in Google Drive'
                          : 'Pending Drive upload'}
                      </Text>
                    </View>
                    {Boolean(inventoryPdfUrl) && (
                      <TouchableOpacity
                        style={styles.reviewViewPdfBtn}
                        onPress={handleViewInventoryPdf}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name="eye-outline"
                          size={14}
                          color={Colors.brandBlue}
                        />
                        <Text style={styles.reviewViewPdfText}>View PDF</Text>
                      </TouchableOpacity>
                    )}
                  </View>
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

            {/* Review 6: Selected AddOns */}
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View
                    style={[
                      styles.cardIconCircle,
                      { backgroundColor: Colors.brandBlueLight },
                    ]}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={14}
                      color={Colors.brandBlue}
                    />
                  </View>
                  <Text style={styles.reviewSectionTitle}>
                    Selected AddOns ({selectedAddons.length})
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.editLinkBtn}
                  onPress={() => goToStep(6, true)}
                >
                  <Ionicons
                    name="create-outline"
                    size={14}
                    color={Colors.brandBlue}
                  />
                  <Text style={styles.editLinkText}>Edit</Text>
                </TouchableOpacity>
              </View>

              {selectedAddons.length === 0 ? (
                <Text style={styles.reviewSecondary}>No addons selected</Text>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {selectedAddons.map(title => (
                    <View
                      key={title}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        backgroundColor: Colors.brandBlueLight,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                      }}
                    >
                      <Ionicons
                        name="checkmark-circle"
                        size={13}
                        color={Colors.brandBlue}
                      />
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '600',
                          color: Colors.brandBlueDark,
                        }}
                      >
                        {title}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Action Bar */}
      {errorMsg && (
        <View style={styles.footerErrorBar}>
          <Ionicons name="alert-circle" size={16} color={Colors.roseDark} />
          <Text style={styles.footerErrorText}>{errorMsg}</Text>
        </View>
      )}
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

        {step < 7 ? (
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
      {/* CITY-STATE MASTER PICKER MODAL                               */}
      {/* ============================================================ */}
      <CityPickerModal
        visible={cityPickerTarget !== null}
        selectedCity={cityPickerTarget === 'pickup' ? pickupCity : dropCity}
        title={
          cityPickerTarget === 'pickup'
            ? 'Select Pickup City'
            : 'Select Drop City'
        }
        onSelect={item => {
          if (cityPickerTarget === 'pickup') {
            setPickupCity(item.city);
            setPickupState(item.state);
          } else if (cityPickerTarget === 'drop') {
            setDropCity(item.city);
            setDropState(item.state);
          }
        }}
        onClose={() => setCityPickerTarget(null)}
      />

      {/* ============================================================ */}
      {/* FLOOR SELECTION MODAL                                        */}
      {/* ============================================================ */}
      <Modal
        visible={floorPickerTarget !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setFloorPickerTarget(null)}
      >
        <View style={styles.pickerBackdrop}>
          <View style={[styles.pickerModalCard, { maxHeight: '72%' }]}>
            <View style={styles.pickerModalHeader}>
              <Text style={styles.pickerModalTitle}>
                {floorPickerTarget === 'pickup'
                  ? 'Select Pickup Floor'
                  : 'Select Drop Floor'}
              </Text>
              <TouchableOpacity
                onPress={() => setFloorPickerTarget(null)}
                style={styles.pickerCloseBtn}
              >
                <Ionicons
                  name="close"
                  size={18}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {FLOOR_OPTIONS.map(floor => {
                const current =
                  floorPickerTarget === 'pickup' ? pickupFloorNo : dropFloorNo;
                const active = current === floor;
                return (
                  <TouchableOpacity
                    key={floor}
                    style={[
                      styles.floorOptionRow,
                      active && styles.floorOptionRowActive,
                    ]}
                    onPress={() => {
                      if (floorPickerTarget === 'pickup') {
                        setPickupFloorNo(floor);
                      } else if (floorPickerTarget === 'drop') {
                        setDropFloorNo(floor);
                      }
                      setFloorPickerTarget(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.floorOptionText,
                        active && styles.floorOptionTextActive,
                      ]}
                    >
                      {floor}
                    </Text>
                    {active && (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={Colors.brandBlue}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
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
  pdfDropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.brandBlue,
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfDropzoneIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: Colors.brandBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  pdfDropzoneTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.navyDeep,
    textAlign: 'center',
  },
  pdfDropzoneSub: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  pdfUploadingBox: {
    borderWidth: 1,
    borderColor: Colors.brandBlueSoft,
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingVertical: 26,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pdfUploadingTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
    marginTop: 4,
  },
  pdfUploadingSub: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  pdfFileCard: {
    borderWidth: 1.5,
    borderColor: Colors.brandBlueSoft,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  pdfFileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pdfFileIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfFileName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  pdfFileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  pdfFileSizeText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  pdfDriveSavedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pdfDriveSavedText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  pdfDriveErrorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFE4E6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pdfDriveErrorText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.roseDark,
  },
  pdfErrorMsg: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.roseDark,
  },
  pdfActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pdfPrimaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.brandBlue,
    paddingVertical: 10,
    borderRadius: 12,
  },
  pdfPrimaryActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  pdfSecondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  pdfSecondaryActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.navyDeep,
  },
  pdfRemoveBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFE4E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewPdfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 4,
  },
  reviewViewPdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.brandBlueLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  reviewViewPdfText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.brandBlue,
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
  cityPickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cityPickerValueText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  cityPickerPlaceholderText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  autoFilledInput: {
    backgroundColor: Colors.surfaceMuted,
    color: Colors.textSecondary,
  },
  reviewSubLocation: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 2,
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
  floorOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  floorOptionRowActive: {
    backgroundColor: Colors.brandBlueLight,
  },
  floorOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  floorOptionTextActive: {
    fontWeight: '800',
    color: Colors.brandBlueDark,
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
  footerErrorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.roseLight,
    borderTopWidth: 1,
    borderTopColor: Colors.rose,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  footerErrorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.roseDark,
  },
});
