import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AdminUser,
  AdminRole,
  AgreementStatus,
  VendorProfile,
  VendorServiceCoverage,
  AuthSession,
  Order,
  OrderStatus,
  OrderType,
  ContactPerson,
  MaterialToTake,
  WalletTransaction,
  OrderModification,
  PartnerBusinessType,
  OnboardingStatus,
  PartnerDocument,
  DocumentVerificationStatus,
  CustomerMaster,
  CustomerType,
  InventoryItem,
  VehicleMaster,
  CityStateMaster,
} from '../types/models';
import { SEED_CITY_STATES } from '../data/indianCitiesStates';
import {
  deriveOperatingLocationsFromCoverage,
  getDefaultServiceCoverage,
} from '../utils/pdfUpload';
import {
  AccountSettingsPayload,
  fetchAdminSheetData,
  postAdminSheetMutation,
  SESSION_DURATION_MS,
} from '../services/sheetsApi';

const EMPTY_ADMIN: AdminUser = {
  admin_id: '',
  email: '',
  mobile: '',
  name: '',
  role: 'Super Admin',
  active: false,
  created_at: '',
};

const STORAGE_KEY_ADMIN_SESSION = '@packersolutions_admin_session_v1';
const STORAGE_KEY_CURRENT_ADMIN = '@packersolutions_current_admin_v1';
const STORAGE_KEY_API_URL = '@packersolutions_admin_sheets_api_url_v1';
const STORAGE_KEY_DB_STATE = '@packersolutions_admin_db_state_v1';

interface PersistedDbState {
  admins: AdminUser[];
  vendors: VendorProfile[];
  orders: Order[];
  transactions: WalletTransaction[];
  modifications: Record<string, OrderModification>;
  customers?: CustomerMaster[];
  inventory?: InventoryItem[];
  vehicles?: VehicleMaster[];
  cityStates?: CityStateMaster[];
}

export interface CreateOrderInput {
  booking_id?: string;
  vendor_id: string;
  status: OrderStatus;
  trip_datetime?: string;
  package_name?: string;
  service_category?: string;
  distance_km?: number;
  vendor_payout?: number;
  quoted_amount?: number;
  amount_to_collect?: number;
  supervisor_name?: string | null;
  pickup_address?: string;
  pickup_meta?: string;
  drop_address?: string;
  drop_meta?: string;

  // New Dedicated Order Types (Screenshots 1 & 2)
  order_type?: OrderType;
  order_id?: string;
  customer_id?: string;
  customer_name?: string;
  customer_mobile?: string;
  shifting_date?: string;
  delivery_date?: string;
  total_volume_cft?: number;

  // Transport Specific
  vehicle_type?: string;
  vehicle_number?: string;
  loading_contact?: ContactPerson;
  unloading_contact?: ContactPerson;
  rate_per_km?: number;
  transport_charges?: number;

  // Packers & Movers Specific
  survey_file_name?: string;
  materials_to_take?: MaterialToTake[];
  packing_type?: string;
  addon_services?: string[];
  packing_charges?: number;
  addon_charges?: number;
  material_charges?: number;
  total_vendor_charges?: number;
}

export interface OnboardPartnerInput {
  name: string;
  legal_name?: string;
  trade_name?: string;
  owner_name?: string;
  email?: string;
  alternate_mobile?: string;
  gst_number?: string;
  business_type?: PartnerBusinessType;
  registered_address?: string;
  base_city?: string;
  state?: string;
  pincode?: string;
  operating_locations?: string[];
  service_coverage?: VendorServiceCoverage;
  vehicle_types?: string[];
  service_types?: string[];
  crew_capacity?: number;
  documents?: PartnerDocument[];
  agreement_ref?: string;
  agreement_status?: AgreementStatus;
  mobile: string;
  tier?: string;
  active?: boolean;
  enable_login_immediately?: boolean;
  wallet_balance?: number;
  security_deposit_required?: number;
  security_deposit_paid?: number;
  support_phone?: string;
  initial_otp?: string;
  onboarding_status?: OnboardingStatus;
}

export interface CreateTransactionInput {
  vendor_id: string;
  type: 'Debited' | 'Credited';
  amount: number;
  reason_code: string;
  booking_ref: string;
  title?: string;
}

export interface CreateAdminInput {
  name: string;
  email: string;
  mobile: string;
  role: AdminRole;
  active: boolean;
}

export interface CreateCustomerInput {
  name: string;
  mobile: string;
  email?: string;
  customer_type: CustomerType;
  company_name?: string;
  gst_number?: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  active?: boolean;
  notes?: string;
}

export interface CreateInventoryInput {
  name: string;
  volume_cft: number;
  active?: boolean;
}

export interface CreateVehicleInput {
  name: string;
  capacity_cft: number;
  rate_per_km: number;
  active?: boolean;
}

export interface CreateCityStateInput {
  city: string;
  state: string;
  active?: boolean;
}

export interface AdminAppState {
  // Auth & Session
  isInitialized: boolean;
  isAuthenticated: boolean;
  currentAdmin: AdminUser;
  session: AuthSession | null;
  sessionStatusMessage: string;
  customApiUrl: string;

  // Partner Preview / Login Simulation State
  activePartnerPreview: VendorProfile | null;

  // Database Tables
  admins: AdminUser[];
  vendors: VendorProfile[];
  orders: Order[];
  transactions: WalletTransaction[];
  modifications: Record<string, OrderModification>;
  customers: CustomerMaster[];
  inventory: InventoryItem[];
  vehicles: VehicleMaster[];
  cityStates: CityStateMaster[];
  accountSettings: AccountSettingsPayload;
  dataSource: 'google_sheets_live' | 'google_sheets_mirror';
  lastSyncedAt: string | null;
  syncError: string | null;
  isSyncing: boolean;

  // Role Permission Checks
  isSuperAdmin: () => boolean;
  canManageOrders: () => boolean;
  canManageWallet: () => boolean;
  canManagePartners: () => boolean;
  canManageMasters: () => boolean;
  canSoftDelete: () => boolean;
  canHardDelete: () => boolean;
  canManageAdmins: () => boolean;

  // Auth & Sync Actions
  initializeAndValidateSession: () => Promise<boolean>;
  setCustomApiUrl: (url: string) => Promise<void>;
  signInWithMobile: (mobile: string) => Promise<{
    accountType: 'admin' | 'partner';
    role: string;
    name: string;
    partnerId?: string;
  }>;
  requestAdminOtp: (identifier: string) => Promise<{ otp: string; admin: AdminUser; message: string }>;
  verifyAdminOtpAndSignIn: (identifier: string, otp: string) => Promise<void>;
  switchActiveAdminRole: (adminId: string) => Promise<void>;
  syncWithGoogleSheet: () => Promise<void>;
  saveAccountSettings: (settings: AccountSettingsPayload) => Promise<boolean>;
  logout: () => Promise<void>;

  // Partner Login & Onboarding Actions
  requestPartnerLoginOtp: (mobile: string) => Promise<{ otp: string; vendor: VendorProfile; message: string }>;
  verifyPartnerLoginOtp: (mobile: string, otp: string) => Promise<VendorProfile>;
  clearPartnerPreview: () => void;
  onboardPartner: (input: OnboardPartnerInput) => Promise<VendorProfile>;
  updatePartnerProfile: (vendorId: string, updates: Partial<VendorProfile>) => Promise<void>;
  setPartnerLoginAccess: (
    vendorId: string,
    enabled: boolean,
    reason?: string
  ) => Promise<void>;
  revokePartnerSession: (vendorId: string) => Promise<void>;
  togglePartnerActiveStatus: (vendorId: string) => Promise<void>;
  regeneratePartnerOtp: (vendorId: string) => Promise<string>;
  reviewPartnerDocument: (
    vendorId: string,
    docId: string,
    status: DocumentVerificationStatus,
    remarks?: string
  ) => Promise<void>;
  approvePartner: (
    vendorId: string,
    options?: {
      tier?: string;
      depositReq?: number;
      depositPaid?: number;
      adminNotes?: string;
    }
  ) => Promise<VendorProfile>;
  rejectPartner: (vendorId: string, reason: string) => Promise<void>;
  requestPartnerCorrections: (vendorId: string, remarks: string) => Promise<void>;

  // Order Management Actions
  getOrderById: (bookingId: string) => Order | undefined;
  getModificationById: (bookingId: string) => OrderModification;
  getVendorById: (vendorId: string) => VendorProfile | undefined;
  createOrder: (input: CreateOrderInput) => Promise<Order>;
  updateOrder: (bookingId: string, updates: Partial<Order>) => Promise<void>;
  updateOrderStatus: (bookingId: string, status: OrderStatus) => Promise<void>;
  assignOrderVendor: (bookingId: string, vendorId: string, supervisorName: string | null) => Promise<void>;
  deleteOrder: (bookingId: string) => Promise<void>;
  saveOrderModification: (bookingId: string, mod: OrderModification) => Promise<void>;

  // Wallet & Ledger Actions
  createWalletTransaction: (input: CreateTransactionInput) => Promise<WalletTransaction>;
  issueOrderDelayPenalty: (bookingId: string) => Promise<WalletTransaction>;
  settleOrderPayout: (bookingId: string) => Promise<WalletTransaction>;
  updatePartnerDeposit: (vendorId: string, required: number, paid: number) => Promise<void>;

  // Admin Users with Roles Actions
  createAdminUser: (input: CreateAdminInput) => Promise<AdminUser>;
  updateAdminUser: (adminId: string, updates: Partial<AdminUser>) => Promise<void>;
  toggleAdminActiveStatus: (adminId: string) => Promise<void>;
  deleteAdminUser: (adminId: string) => Promise<void>;

  // Customer Master Actions
  createCustomer: (input: CreateCustomerInput) => Promise<CustomerMaster>;
  updateCustomer: (customerId: string, updates: Partial<CustomerMaster>) => Promise<void>;
  toggleCustomerActive: (customerId: string) => Promise<void>;
  softDeleteCustomer: (customerId: string) => Promise<void>;
  restoreCustomer: (customerId: string) => Promise<void>;
  deleteCustomer: (customerId: string) => Promise<void>;

  // Inventory Master Actions
  createInventoryItem: (input: CreateInventoryInput) => Promise<InventoryItem>;
  updateInventoryItem: (itemId: string, updates: Partial<InventoryItem>) => Promise<void>;
  toggleInventoryActive: (itemId: string) => Promise<void>;
  softDeleteInventoryItem: (itemId: string) => Promise<void>;
  restoreInventoryItem: (itemId: string) => Promise<void>;
  deleteInventoryItem: (itemId: string) => Promise<void>;

  // Vehicle Master Actions
  createVehicle: (input: CreateVehicleInput) => Promise<VehicleMaster>;
  updateVehicle: (vehicleId: string, updates: Partial<VehicleMaster>) => Promise<void>;
  toggleVehicleActive: (vehicleId: string) => Promise<void>;
  softDeleteVehicle: (vehicleId: string) => Promise<void>;
  restoreVehicle: (vehicleId: string) => Promise<void>;
  deleteVehicle: (vehicleId: string) => Promise<void>;

  // City-State Master Actions
  createCityState: (input: CreateCityStateInput) => Promise<CityStateMaster>;
  updateCityState: (cityId: string, updates: Partial<CityStateMaster>) => Promise<void>;
  toggleCityStateActive: (cityId: string) => Promise<void>;
  softDeleteCityState: (cityId: string) => Promise<void>;
  restoreCityState: (cityId: string) => Promise<void>;
  deleteCityState: (cityId: string) => Promise<void>;
}

function formatNowDisplayDate(): string {
  const d = new Date();
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const dayName = days[d.getDay()];
  const dayNum = String(d.getDate()).padStart(2, '0');
  const monthName = months[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  const hrStr = String(hours).padStart(2, '0');
  return `${dayName} ${dayNum} ${monthName} ${year} ${hrStr}:${mins} ${ampm}`;
}

async function persistDbState(state: PersistedDbState) {
  try {
    const current = useAdminStore.getState();
    const merged: PersistedDbState = {
      admins: state.admins,
      vendors: state.vendors,
      orders: state.orders,
      transactions: state.transactions,
      modifications: state.modifications,
      customers: state.customers ?? current.customers,
      inventory: state.inventory ?? current.inventory,
      vehicles: state.vehicles ?? current.vehicles,
      cityStates: state.cityStates ?? current.cityStates,
    };
    await AsyncStorage.setItem(STORAGE_KEY_DB_STATE, JSON.stringify(merged));
  } catch {
    // Ignore storage error
  }
}

export const useAdminStore = create<AdminAppState>()((set, get) => ({
  isInitialized: false,
  isAuthenticated: false,
  currentAdmin: EMPTY_ADMIN,
  session: null,
  sessionStatusMessage: 'Verifying 24-hour Admin Control session...',
  customApiUrl: '',
  activePartnerPreview: null,

  admins: [],
  vendors: [],
  orders: [],
  transactions: [],
  modifications: {},
  customers: [],
  inventory: [],
  vehicles: [],
  cityStates: SEED_CITY_STATES,
  accountSettings: {
    businessName: '',
    logoLabel: 'packersolutions-logo.png',
    address: '',
    gstin: '',
    bookingAlerts: true,
    partnerAlerts: true,
    deliveryAlerts: true,
  },
  dataSource: 'google_sheets_live',
  lastSyncedAt: null,
  syncError: null,
  isSyncing: false,

  isSuperAdmin: () => {
    return get().currentAdmin.role === 'Super Admin';
  },

  canManageOrders: () => {
    const role = get().currentAdmin.role;
    return (
      role === 'Super Admin' || role === 'Admin' || role === 'Dispatch Manager'
    );
  },

  canManageWallet: () => {
    const role = get().currentAdmin.role;
    return (
      role === 'Super Admin' || role === 'Admin' || role === 'Finance Admin'
    );
  },

  canManagePartners: () => {
    const role = get().currentAdmin.role;
    return (
      role === 'Super Admin' || role === 'Admin' || role === 'Dispatch Manager'
    );
  },

  canManageMasters: () => {
    const role = get().currentAdmin.role;
    return (
      role === 'Super Admin' || role === 'Admin' || role === 'Dispatch Manager'
    );
  },

  canSoftDelete: () => {
    const role = get().currentAdmin.role;
    return (
      role === 'Super Admin' || role === 'Admin' || role === 'Dispatch Manager'
    );
  },

  canHardDelete: () => {
    return get().currentAdmin.role === 'Super Admin';
  },

  canManageAdmins: () => {
    return get().currentAdmin.role === 'Super Admin';
  },

  initializeAndValidateSession: async () => {
    try {
      const [rawSession, rawAdmin, savedUrl, rawDb] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEY_ADMIN_SESSION),
        AsyncStorage.getItem(STORAGE_KEY_CURRENT_ADMIN),
        AsyncStorage.getItem(STORAGE_KEY_API_URL),
        AsyncStorage.getItem(STORAGE_KEY_DB_STATE),
      ]);

      const customApiUrl = savedUrl || '';
      if (rawDb) {
        try {
          const parsedDb: PersistedDbState = JSON.parse(rawDb);
          set({
            admins: Array.isArray(parsedDb.admins) ? parsedDb.admins : [],
            vendors: Array.isArray(parsedDb.vendors) ? parsedDb.vendors : [],
            orders: Array.isArray(parsedDb.orders) ? parsedDb.orders : [],
            transactions: Array.isArray(parsedDb.transactions)
              ? parsedDb.transactions
              : [],
            modifications: parsedDb.modifications || {},
            customers: Array.isArray(parsedDb.customers)
              ? parsedDb.customers
              : [],
            inventory: Array.isArray(parsedDb.inventory)
              ? parsedDb.inventory
              : [],
            vehicles: Array.isArray(parsedDb.vehicles) ? parsedDb.vehicles : [],
            cityStates:
              Array.isArray(parsedDb.cityStates) &&
              parsedDb.cityStates.length > 0
                ? parsedDb.cityStates
                : SEED_CITY_STATES,
          });
        } catch {
          // Ignore corrupted cache; live sync will populate state
        }
      }

      set({ customApiUrl });

      // Always sync live data from Google Sheets on startup (even before login)
      get().syncWithGoogleSheet();

      if (!rawSession) {
        set({
          isInitialized: true,
          isAuthenticated: false,
          session: null,
          sessionStatusMessage: 'No active admin session. Redirecting to sign in...',
        });
        return false;
      }

      const parsedSession: AuthSession = JSON.parse(rawSession);
      const parsedAdmin: AdminUser = rawAdmin
        ? JSON.parse(rawAdmin)
        : EMPTY_ADMIN;

      const now = Date.now();
      const ageMs = now - parsedSession.issuedAt;

      if (now < parsedSession.expiresAt && ageMs < SESSION_DURATION_MS) {
        const refreshedSession: AuthSession = {
          accessToken: `at_adm_${now}`,
          refreshToken: `rt_adm_${now}`,
          issuedAt: now,
          expiresAt: now + SESSION_DURATION_MS,
        };
        await AsyncStorage.setItem(
          STORAGE_KEY_ADMIN_SESSION,
          JSON.stringify(refreshedSession)
        );
        set({
          session: refreshedSession,
          currentAdmin: parsedAdmin,
          isAuthenticated: true,
          isInitialized: true,
          sessionStatusMessage: '24h Admin Session Verified & Token Refreshed',
        });
        get().syncWithGoogleSheet();
        return true;
      } else {
        await AsyncStorage.multiRemove([
          STORAGE_KEY_ADMIN_SESSION,
          STORAGE_KEY_CURRENT_ADMIN,
        ]);
        set({
          isInitialized: true,
          isAuthenticated: false,
          session: null,
          sessionStatusMessage: '24-hour session expired. Please sign in again.',
        });
        return false;
      }
    } catch {
      set({
        isInitialized: true,
        isAuthenticated: false,
        session: null,
      });
      return false;
    }
  },

  setCustomApiUrl: async (url: string) => {
    const trimmed = url.trim();
    await AsyncStorage.setItem(STORAGE_KEY_API_URL, trimmed);
    set({ customApiUrl: trimmed });
    await get().syncWithGoogleSheet();
  },

  signInWithMobile: async (mobile: string) => {
    const cleanDigits = mobile.replace(/\D/g, '');
    if (cleanDigits.length !== 10) {
      throw new Error('Please enter a valid 10-digit registered mobile number.');
    }

    // Ensure latest live admins & vendors are loaded from Google Sheets
    if (get().admins.length === 0 && get().vendors.length === 0) {
      await get().syncWithGoogleSheet();
    }

    const { admins, vendors } = get();

    // 1. Validate against registered Admin users & roles
    const matchedAdmin = admins.find(
      a => a.mobile.replace(/\D/g, '') === cleanDigits
    );

    if (matchedAdmin) {
      if (!matchedAdmin.active) {
        throw new Error(
          'This user account is deactivated. Please contact Super Admin.'
        );
      }

      const now = Date.now();
      const session: AuthSession = {
        accessToken: `at_adm_${now}_${Math.random().toString(36).slice(2, 8)}`,
        refreshToken: `rt_adm_${now}_${Math.random().toString(36).slice(2, 10)}`,
        issuedAt: now,
        expiresAt: now + SESSION_DURATION_MS,
      };

      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEY_ADMIN_SESSION, JSON.stringify(session)),
        AsyncStorage.setItem(
          STORAGE_KEY_CURRENT_ADMIN,
          JSON.stringify(matchedAdmin)
        ),
      ]);

      set({
        currentAdmin: matchedAdmin,
        session,
        isAuthenticated: true,
        isInitialized: true,
        activePartnerPreview: null,
      });

      get().syncWithGoogleSheet();

      return {
        accountType: 'admin',
        role: matchedAdmin.role,
        name: matchedAdmin.name,
      };
    }

    // 2. Validate against registered Partner / Vendor mobile numbers
    const matchedVendor = vendors.find(
      v => v.mobile.replace(/\D/g, '') === cleanDigits
    );

    if (matchedVendor) {
      if (matchedVendor.onboarding_status === 'Pending Verification') {
        throw new Error(
          'Your onboarding application is currently pending Admin verification. Login access will be enabled once approved.'
        );
      }

      if (matchedVendor.onboarding_status === 'Correction Requested') {
        throw new Error(
          `Onboarding corrections required: ${matchedVendor.correction_remarks || 'Please submit updated documents to the Admin.'}`
        );
      }

      if (matchedVendor.onboarding_status === 'Rejected') {
        throw new Error(
          `Onboarding application was rejected. ${matchedVendor.admin_notes ? `Reason: ${matchedVendor.admin_notes}` : 'Please contact PackerSolutions admin.'}`
        );
      }

      if (!matchedVendor.active) {
        throw new Error(
          matchedVendor.login_disabled_reason
            ? `Partner login access is suspended: ${matchedVendor.login_disabled_reason}`
            : 'This Partner account has been deactivated or is awaiting activation by the Admin Portal.'
        );
      }

      const now = Date.now();
      const partnerSessionAdmin: AdminUser = {
        admin_id: matchedVendor.vendor_id,
        email: `${matchedVendor.vendor_id.toLowerCase()}@packersolutions.in`,
        mobile: matchedVendor.mobile,
        name: matchedVendor.name,
        role: 'Dispatch Manager',
        active: true,
        created_at: new Date(now).toISOString(),
      };

      const session: AuthSession = {
        accessToken: `at_ptr_${now}_${Math.random().toString(36).slice(2, 8)}`,
        refreshToken: `rt_ptr_${now}_${Math.random().toString(36).slice(2, 10)}`,
        issuedAt: now,
        expiresAt: now + SESSION_DURATION_MS,
      };

      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEY_ADMIN_SESSION, JSON.stringify(session)),
        AsyncStorage.setItem(
          STORAGE_KEY_CURRENT_ADMIN,
          JSON.stringify(partnerSessionAdmin)
        ),
      ]);

      set({
        currentAdmin: partnerSessionAdmin,
        session,
        isAuthenticated: true,
        isInitialized: true,
        activePartnerPreview: matchedVendor,
      });

      get().syncWithGoogleSheet();

      return {
        accountType: 'partner',
        role: matchedVendor.tier,
        name: matchedVendor.name,
        partnerId: matchedVendor.vendor_id,
      };
    }

    throw new Error(
      'Mobile number is not registered. Please check your 10-digit mobile number.'
    );
  },

  requestAdminOtp: async (identifier: string) => {
    const clean = identifier.trim().toLowerCase();
    const digitsOnly = identifier.replace(/\D/g, '');
    const { admins } = get();

    const matched = admins.find(
      a =>
        a.email.toLowerCase() === clean ||
        (digitsOnly.length === 10 && a.mobile.replace(/\D/g, '') === digitsOnly)
    );

    if (!matched) {
      throw new Error(
        'No Admin account found with that email or 10-digit mobile number.'
      );
    }

    if (!matched.active) {
      throw new Error(
        'This Admin account is currently deactivated. Contact a Super Admin.'
      );
    }

    const otp = '4829';
    return {
      otp,
      admin: matched,
      message: `Admin Auth OTP ${otp} dispatched for ${matched.name} (${matched.role})`,
    };
  },

  verifyAdminOtpAndSignIn: async (identifier: string, otp: string) => {
    if (otp.trim().length !== 4) {
      throw new Error('Please enter a valid 4-digit OTP.');
    }
    const clean = identifier.trim().toLowerCase();
    const digitsOnly = identifier.replace(/\D/g, '');
    const { admins } = get();

    const matched =
      admins.find(
        a =>
          a.email.toLowerCase() === clean ||
          (digitsOnly.length === 10 &&
            a.mobile.replace(/\D/g, '') === digitsOnly)
      ) || admins[0];

    const now = Date.now();
    const session: AuthSession = {
      accessToken: `at_adm_${now}_${Math.random().toString(36).slice(2, 8)}`,
      refreshToken: `rt_adm_${now}_${Math.random().toString(36).slice(2, 10)}`,
      issuedAt: now,
      expiresAt: now + SESSION_DURATION_MS,
    };

    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEY_ADMIN_SESSION, JSON.stringify(session)),
      AsyncStorage.setItem(STORAGE_KEY_CURRENT_ADMIN, JSON.stringify(matched)),
    ]);

    set({
      currentAdmin: matched,
      session,
      isAuthenticated: true,
      isInitialized: true,
      activePartnerPreview: null,
    });
  },

  switchActiveAdminRole: async (adminId: string) => {
    const target = get().admins.find(a => a.admin_id === adminId);
    if (!target) return;
    await AsyncStorage.setItem(
      STORAGE_KEY_CURRENT_ADMIN,
      JSON.stringify(target)
    );
    set({ currentAdmin: target });
  },

  syncWithGoogleSheet: async () => {
    const { customApiUrl } = get();
    set({ isSyncing: true, syncError: null });
    try {
      const payload = await fetchAdminSheetData(customApiUrl);

      const resolvedCityStates =
        Array.isArray(payload.cityStates) && payload.cityStates.length > 0
          ? payload.cityStates
          : get().cityStates.length > 0
            ? get().cityStates
            : SEED_CITY_STATES;

      const nextState: PersistedDbState = {
        admins: payload.admins,
        vendors: payload.vendors,
        orders: payload.orders,
        transactions: payload.transactions,
        modifications: payload.modifications,
        customers: payload.customers,
        inventory: payload.inventory,
        vehicles: payload.vehicles,
        cityStates: resolvedCityStates,
      };

      await persistDbState(nextState);

      const currentAdmin = get().currentAdmin;
      const refreshedAdmin =
        currentAdmin?.admin_id &&
        payload.admins.find(a => a.admin_id === currentAdmin.admin_id);
      if (refreshedAdmin) {
        AsyncStorage.setItem(
          STORAGE_KEY_CURRENT_ADMIN,
          JSON.stringify(refreshedAdmin)
        ).catch(() => {});
      }

      set({
        ...nextState,
        ...(refreshedAdmin ? { currentAdmin: refreshedAdmin } : {}),
        ...(payload.accountSettings
          ? { accountSettings: payload.accountSettings }
          : {}),
        dataSource: payload.source,
        lastSyncedAt: payload.syncedAt,
        syncError: null,
        isSyncing: false,
      });
    } catch (err: any) {
      console.warn('[AdminStore] Live Google Sheets sync failed:', err);
      set({
        isSyncing: false,
        syncError: err?.message || 'Failed to sync with Google Sheets API.',
      });
    }
  },

  saveAccountSettings: async (settings: AccountSettingsPayload) => {
    const { customApiUrl } = get();
    const updated: AccountSettingsPayload = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };
    set({ accountSettings: updated });
    return await postAdminSheetMutation(
      {
        action: 'saveAccountSettings',
        settings: {
          setting_key: 'default',
          businessName: updated.businessName,
          logoLabel: updated.logoLabel,
          address: updated.address,
          gstin: updated.gstin,
          bookingAlerts: updated.bookingAlerts,
          partnerAlerts: updated.partnerAlerts,
          deliveryAlerts: updated.deliveryAlerts,
        },
      },
      customApiUrl
    );
  },

  logout: async () => {
    await AsyncStorage.multiRemove([
      STORAGE_KEY_ADMIN_SESSION,
      STORAGE_KEY_CURRENT_ADMIN,
    ]);
    set({
      isAuthenticated: false,
      session: null,
      activePartnerPreview: null,
    });
  },

  requestPartnerLoginOtp: async (mobile: string) => {
    const clean = mobile.replace(/\D/g, '');
    if (clean.length !== 10) {
      throw new Error('Please enter a valid 10-digit Partner mobile number.');
    }
    const vendor = get().vendors.find(
      v => v.mobile.replace(/\D/g, '') === clean
    );
    if (!vendor) {
      throw new Error(
        'Mobile number is not registered. Create a Partner Profile first.'
      );
    }
    if (!vendor.active) {
      throw new Error(
        'This Partner account has been deactivated by the Admin Portal.'
      );
    }
    const otp = vendor.last_otp || '4829';
    return {
      otp,
      vendor,
      message: `SMS Retriever: Partner OTP ${otp} detected for ${vendor.name} (+91 ${clean})`,
    };
  },

  verifyPartnerLoginOtp: async (mobile: string, otp: string) => {
    const clean = mobile.replace(/\D/g, '');
    const vendor = get().vendors.find(
      v => v.mobile.replace(/\D/g, '') === clean
    );
    if (!vendor) {
      throw new Error('Partner profile not found.');
    }
    if (!vendor.active) {
      throw new Error('Partner account is inactive.');
    }
    if (otp !== (vendor.last_otp || '4829') && otp !== '4829') {
      throw new Error('Invalid Partner 4-digit OTP code.');
    }
    set({ activePartnerPreview: vendor });
    return vendor;
  },

  clearPartnerPreview: () => {
    set({ activePartnerPreview: null });
  },

  onboardPartner: async (input: OnboardPartnerInput) => {
    const cleanMobile = input.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      throw new Error('Please enter a valid 10-digit Partner mobile number.');
    }
    const {
      vendors,
      admins,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      currentAdmin,
      customApiUrl,
    } = get();

    const existing = vendors.find(
      v => v.mobile.replace(/\D/g, '') === cleanMobile
    );
    if (existing) {
      throw new Error(
        `Mobile ${cleanMobile} is already registered to ${existing.trade_name || existing.name} (${existing.vendor_id}).`
      );
    }

    const maxIdNum = vendors.reduce((max, v) => {
      const m = String(v.vendor_id || '').match(/(\d+)$/);
      const num = m ? parseInt(m[1], 10) : 0;
      return Math.max(max, Number.isFinite(num) ? num : 0);
    }, 0);
    const nextNum = String(maxIdNum + 1).padStart(3, '0');

    const enableNow = Boolean(input.enable_login_immediately);
    const initialStatus: OnboardingStatus = enableNow
      ? 'Approved'
      : input.onboarding_status || 'Pending Verification';
    const isInitiallyApproved = initialStatus === 'Approved';
    const isActive =
      input.active !== undefined ? input.active : isInitiallyApproved;

    const resolvedCoverage: VendorServiceCoverage =
      input.service_coverage ||
      getDefaultServiceCoverage(input.operating_locations);
    const resolvedOperatingLocations = deriveOperatingLocationsFromCoverage(
      resolvedCoverage,
      input.operating_locations
    );
    const nowIso = new Date().toISOString();

    const newVendor: VendorProfile = {
      vendor_id: `VND${nextNum}`,
      mobile: cleanMobile,
      name: input.name.trim(),
      legal_name: input.legal_name?.trim() || input.trade_name?.trim() || input.name.trim(),
      trade_name: input.trade_name?.trim() || input.name.trim(),
      owner_name: input.owner_name?.trim() || input.name.trim(),
      email: input.email?.trim() || undefined,
      alternate_mobile: input.alternate_mobile
        ? input.alternate_mobile.replace(/\D/g, '')
        : undefined,
      gst_number: input.gst_number?.trim().toUpperCase() || undefined,
      business_type: input.business_type || 'Sole Proprietorship',
      registered_address:
        input.registered_address?.trim() || 'Coimbatore, Tamil Nadu',
      base_city: input.base_city?.trim() || resolvedOperatingLocations[0] || undefined,
      state: input.state?.trim() || undefined,
      pincode: input.pincode?.trim() || undefined,
      operating_locations: resolvedOperatingLocations,
      service_coverage: resolvedCoverage,
      vehicle_types:
        input.vehicle_types && input.vehicle_types.length > 0
          ? input.vehicle_types
          : ['Tata Ace / 1 Ton'],
      service_types:
        input.service_types && input.service_types.length > 0
          ? input.service_types
          : ['Home Relocation'],
      crew_capacity: Number(input.crew_capacity) || 4,
      documents: input.documents || [],
      agreement_ref: input.agreement_ref?.trim() || undefined,
      agreement_status: input.agreement_status || 'Not Uploaded',
      onboarding_status: initialStatus,
      active: isActive,
      is_activated: isActive,
      tier: input.tier || 'Bronze Vendor',
      wallet_balance: Number(input.wallet_balance) || 0,
      security_deposit_required:
        Number(input.security_deposit_required) || 30000,
      security_deposit_paid: Number(input.security_deposit_paid) || 0,
      support_phone: input.support_phone?.trim() || '+918000123456',
      last_otp:
        input.initial_otp || String(Math.floor(1000 + Math.random() * 9000)),
      refresh_token: '',
      token_expires_at: '',
      reviewed_by: isInitiallyApproved
        ? currentAdmin?.name || 'Super Admin'
        : undefined,
      reviewed_at: isInitiallyApproved ? nowIso : undefined,
      login_disabled_reason: isActive
        ? undefined
        : 'Pending Admin verification',
      login_updated_by: currentAdmin?.name || 'Admin',
      login_updated_at: nowIso,
    };

    const nextVendors = [newVendor, ...vendors];
    set({ vendors: nextVendors });
    await persistDbState({
      admins,
      vendors: nextVendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
    });
    await postAdminSheetMutation(
      { action: 'upsertVendor', vendor: newVendor },
      customApiUrl
    );
    return newVendor;
  },

  reviewPartnerDocument: async (
    vendorId: string,
    docId: string,
    status: DocumentVerificationStatus,
    remarks?: string
  ) => {
    const target = get().vendors.find(v => v.vendor_id === vendorId);
    if (!target) return;
    const docs = target.documents || [];
    const targetDoc = docs.find(d => d.id === docId);
    const updatedDocs = docs.map(d =>
      d.id === docId ? { ...d, status, remarks: remarks !== undefined ? remarks : d.remarks } : d
    );
    const isAgreementDoc = Boolean(
      targetDoc && targetDoc.title.toLowerCase().includes('agreement')
    );
    const nextAgreementStatus: AgreementStatus | undefined = isAgreementDoc
      ? status === 'Verified'
        ? 'Verified'
        : status === 'Correction Needed'
          ? 'Correction Needed'
          : 'Pending Review'
      : undefined;

    await get().updatePartnerProfile(vendorId, {
      documents: updatedDocs,
      ...(nextAgreementStatus ? { agreement_status: nextAgreementStatus } : {}),
    });
  },

  approvePartner: async (
    vendorId: string,
    options?: {
      tier?: string;
      depositReq?: number;
      depositPaid?: number;
      adminNotes?: string;
    }
  ) => {
    const target = get().vendors.find(v => v.vendor_id === vendorId);
    if (!target) throw new Error('Partner not found.');

    const currentAdmin = get().currentAdmin;
    const nowIso = new Date().toISOString();
    const updates: Partial<VendorProfile> = {
      onboarding_status: 'Approved',
      active: true,
      is_activated: true,
      login_disabled_reason: '',
      tier: options?.tier || target.tier || 'Bronze Vendor',
      security_deposit_required:
        options?.depositReq !== undefined
          ? options.depositReq
          : target.security_deposit_required,
      security_deposit_paid:
        options?.depositPaid !== undefined
          ? options.depositPaid
          : target.security_deposit_paid,
      admin_notes:
        options?.adminNotes ||
        'Approved by Admin. All KYC documents, service coverage & business details verified.',
      reviewed_by: currentAdmin?.name || 'Super Admin',
      reviewed_at: nowIso,
      login_updated_by: currentAdmin?.name || 'Super Admin',
      login_updated_at: nowIso,
      last_otp: target.last_otp || '4829',
    };

    // If documents exist, mark any still pending as Verified
    if (target.documents && target.documents.length > 0) {
      updates.documents = target.documents.map(d =>
        d.status === 'Pending'
          ? { ...d, status: 'Verified' as DocumentVerificationStatus }
          : d
      );
      const hasAgreement = updates.documents.some(d =>
        d.title.toLowerCase().includes('agreement')
      );
      if (hasAgreement) {
        updates.agreement_status = 'Verified';
      }
    }

    await get().updatePartnerProfile(vendorId, updates);
    const refreshed = get().vendors.find(v => v.vendor_id === vendorId);
    return refreshed || { ...target, ...updates };
  },

  rejectPartner: async (vendorId: string, reason: string) => {
    const currentAdmin = get().currentAdmin;
    const nowIso = new Date().toISOString();
    await get().updatePartnerProfile(vendorId, {
      onboarding_status: 'Rejected',
      active: false,
      is_activated: false,
      refresh_token: '',
      token_expires_at: '',
      login_disabled_reason: reason || 'Onboarding application rejected',
      admin_notes:
        reason || 'Application does not meet onboarding compliance standards.',
      reviewed_by: currentAdmin?.name || 'Super Admin',
      reviewed_at: nowIso,
      login_updated_by: currentAdmin?.name || 'Super Admin',
      login_updated_at: nowIso,
    });
  },

  requestPartnerCorrections: async (vendorId: string, remarks: string) => {
    const currentAdmin = get().currentAdmin;
    const nowIso = new Date().toISOString();
    await get().updatePartnerProfile(vendorId, {
      onboarding_status: 'Correction Requested',
      active: false,
      is_activated: false,
      refresh_token: '',
      token_expires_at: '',
      login_disabled_reason: 'Onboarding corrections required',
      correction_remarks:
        remarks ||
        'Please upload updated and clear copies of requested documents.',
      reviewed_by: currentAdmin?.name || 'Super Admin',
      reviewed_at: nowIso,
      login_updated_by: currentAdmin?.name || 'Super Admin',
      login_updated_at: nowIso,
    });
  },

  updatePartnerProfile: async (
    vendorId: string,
    updates: Partial<VendorProfile>
  ) => {
    const {
      vendors,
      admins,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      customApiUrl,
    } = get();

    const target = vendors.find(v => v.vendor_id === vendorId);
    if (!target) return;

    const normalizedUpdates: Partial<VendorProfile> = { ...updates };

    // Validate duplicate mobile & revoke active session if login mobile changed
    if (normalizedUpdates.mobile !== undefined) {
      const cleanMobile = normalizedUpdates.mobile.replace(/\D/g, '');
      if (cleanMobile.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }
      const duplicate = vendors.find(
        v =>
          v.vendor_id !== vendorId &&
          v.mobile.replace(/\D/g, '') === cleanMobile
      );
      if (duplicate) {
        throw new Error(
          `Mobile +91 ${cleanMobile} is already assigned to ${duplicate.trade_name || duplicate.name} (${duplicate.vendor_id}).`
        );
      }
      normalizedUpdates.mobile = cleanMobile;
      if (cleanMobile !== target.mobile.replace(/\D/g, '')) {
        normalizedUpdates.refresh_token = '';
        normalizedUpdates.token_expires_at = '';
        normalizedUpdates.last_otp = String(
          Math.floor(1000 + Math.random() * 9000)
        );
      }
    }

    // Auto-sync operating_locations when service_coverage changes
    if (normalizedUpdates.service_coverage) {
      normalizedUpdates.operating_locations = deriveOperatingLocationsFromCoverage(
        normalizedUpdates.service_coverage,
        target.operating_locations
      );
    }

    const nextVendors = vendors.map(v =>
      v.vendor_id === vendorId ? { ...v, ...normalizedUpdates } : v
    );
    set({ vendors: nextVendors });
    await persistDbState({
      admins,
      vendors: nextVendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
    });
    const updated = nextVendors.find(v => v.vendor_id === vendorId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'upsertVendor', vendor: updated },
        customApiUrl
      );
    }
  },

  setPartnerLoginAccess: async (
    vendorId: string,
    enabled: boolean,
    reason?: string
  ) => {
    const target = get().vendors.find(v => v.vendor_id === vendorId);
    if (!target) return;
    const currentAdmin = get().currentAdmin;
    const nowIso = new Date().toISOString();

    const updates: Partial<VendorProfile> = {
      active: enabled,
      is_activated: enabled,
      login_disabled_reason: enabled
        ? ''
        : reason?.trim() || 'Suspended by Admin',
      login_updated_by: currentAdmin?.name || 'Admin',
      login_updated_at: nowIso,
      ...(enabled && target.onboarding_status !== 'Approved'
        ? {
            onboarding_status: 'Approved' as OnboardingStatus,
            reviewed_by: currentAdmin?.name || 'Admin',
            reviewed_at: nowIso,
          }
        : {}),
      ...(!enabled
        ? {
            refresh_token: '',
            token_expires_at: '',
          }
        : {}),
    };

    await get().updatePartnerProfile(vendorId, updates);
  },

  revokePartnerSession: async (vendorId: string) => {
    const { currentAdmin, customApiUrl } = get();
    const nowIso = new Date().toISOString();
    await get().updatePartnerProfile(vendorId, {
      refresh_token: '',
      token_expires_at: '',
      login_updated_by: currentAdmin?.name || 'Admin',
      login_updated_at: nowIso,
    });
    await postAdminSheetMutation(
      {
        action: 'revokeVendorSession',
        vendor_id: vendorId,
        updated_by: currentAdmin?.name || 'Admin',
      },
      customApiUrl
    );
  },

  togglePartnerActiveStatus: async (vendorId: string) => {
    const target = get().vendors.find(v => v.vendor_id === vendorId);
    if (!target) return;
    await get().setPartnerLoginAccess(
      vendorId,
      !target.active,
      target.active ? 'Locked by Admin' : undefined
    );
  },

  regeneratePartnerOtp: async (vendorId: string) => {
    const newOtp = String(Math.floor(1000 + Math.random() * 9000));
    await get().updatePartnerProfile(vendorId, { last_otp: newOtp });
    return newOtp;
  },

  getOrderById: (bookingId: string) => {
    return get().orders.find(o => o.booking_id === bookingId);
  },

  getModificationById: (bookingId: string) => {
    return (
      get().modifications[bookingId] || {
        booking_id: bookingId,
        items: [],
        locations: [],
        addons: [],
        shiftingTime: [],
      }
    );
  },

  getVendorById: (vendorId: string) => {
    return get().vendors.find(v => v.vendor_id === vendorId);
  },

  createOrder: async (input: CreateOrderInput) => {
    const { orders, admins, vendors, transactions, modifications, customApiUrl } =
      get();
    const randomDigits = Math.floor(10000000 + Math.random() * 90000000);
    const bookingId =
      input.booking_id && input.booking_id.trim()
        ? input.booking_id.trim()
        : `PNM0${randomDigits}`;

    const distanceKm = Number(input.distance_km) || 0;
    const orderType: OrderType = input.order_type || 'PackersAndMovers';

    const newOrder: Order = {
      booking_id: bookingId,
      vendor_id: input.vendor_id || 'UNASSIGNED',
      status: input.status || 'Upcoming',
      trip_datetime:
        input.trip_datetime?.trim() ||
        input.shifting_date?.trim() ||
        'Fri, 26 Jun 2026 09:00 am',
      package_name:
        input.package_name ||
        (orderType === 'Transport' ? `${input.vehicle_type || '14 Ft Truck'} Transport` : 'Full Shifting Service'),
      service_category: input.service_category || 'Default',
      distance_km: distanceKm,
      is_long_distance: distanceKm >= 50,
      vendor_payout:
        Number(input.vendor_payout) ||
        Number(input.total_vendor_charges) ||
        Number(input.transport_charges) ||
        0,
      quoted_amount: Number(input.quoted_amount) || 0,
      amount_to_collect: Number(input.amount_to_collect) || 0,
      supervisor_name:
        input.supervisor_name && input.supervisor_name.trim()
          ? input.supervisor_name.trim()
          : null,
      pickup_address: input.pickup_address?.trim() || '',
      pickup_meta: input.pickup_meta?.trim() || '1 | Lift Present | 20 Meters',
      drop_address: input.drop_address?.trim() || '',
      drop_meta: input.drop_meta?.trim() || '2 | Lift Present | 20 Meters',
      has_modification: false,

      // Dedicated Order Types & Enhanced Fields
      order_type: orderType,
      order_id:
        input.order_id?.trim() ||
        `PS-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      customer_id: input.customer_id,
      customer_name: input.customer_name?.trim() || 'Customer',
      customer_mobile: input.customer_mobile?.trim() || '+91 98765 43210',
      shifting_date: input.shifting_date?.trim() || input.trip_datetime || '',
      delivery_date: input.delivery_date?.trim() || '',
      total_volume_cft: Number(input.total_volume_cft) || 0,

      // Transport Specific
      vehicle_type: input.vehicle_type || '14 Ft Truck',
      vehicle_number: input.vehicle_number?.trim() || '',
      loading_contact: input.loading_contact,
      unloading_contact: input.unloading_contact,
      rate_per_km: Number(input.rate_per_km) || 0,
      transport_charges: Number(input.transport_charges) || 0,

      // Packers & Movers Specific
      survey_file_name: input.survey_file_name || 'Customer_Survey_List.pdf',
      materials_to_take: input.materials_to_take || [],
      packing_type: input.packing_type || 'Triple Layer Packing (Bubble + Cotton + Stretch)',
      addon_services: input.addon_services || [],
      packing_charges: Number(input.packing_charges) || 0,
      addon_charges: Number(input.addon_charges) || 0,
      material_charges: Number(input.material_charges) || 0,
      total_vendor_charges: Number(input.total_vendor_charges) || 0,
    };

    const nextOrders = [newOrder, ...orders];
    set({ orders: nextOrders });
    await persistDbState({
      admins,
      vendors,
      orders: nextOrders,
      transactions,
      modifications,
    });
    await postAdminSheetMutation(
      { action: 'upsertOrder', order: newOrder },
      customApiUrl
    );
    return newOrder;
  },

  updateOrder: async (bookingId: string, updates: Partial<Order>) => {
    const { orders, admins, vendors, transactions, modifications, customApiUrl } =
      get();
    const nextOrders = orders.map(o => {
      if (o.booking_id !== bookingId) return o;
      const merged = { ...o, ...updates };
      if (updates.distance_km !== undefined) {
        merged.is_long_distance = Number(updates.distance_km) >= 50;
      }
      return merged;
    });
    set({ orders: nextOrders });
    await persistDbState({
      admins,
      vendors,
      orders: nextOrders,
      transactions,
      modifications,
    });
    const updated = nextOrders.find(o => o.booking_id === bookingId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'upsertOrder', order: updated },
        customApiUrl
      );
    }
  },

  updateOrderStatus: async (bookingId: string, status: OrderStatus) => {
    await get().updateOrder(bookingId, { status });
  },

  assignOrderVendor: async (
    bookingId: string,
    vendorId: string,
    supervisorName: string | null
  ) => {
    const currentOrder = get().getOrderById(bookingId);
    const nextStatus: OrderStatus =
      vendorId === 'UNASSIGNED'
        ? 'Unassigned'
        : vendorId === 'AVAILABLE'
        ? 'Available'
        : currentOrder?.status === 'Completed'
        ? 'Completed'
        : 'Upcoming';

    await get().updateOrder(bookingId, {
      vendor_id: vendorId,
      supervisor_name: supervisorName,
      status: nextStatus,
    });
  },

  deleteOrder: async (bookingId: string) => {
    const { orders, admins, vendors, transactions, modifications, customApiUrl } =
      get();
    const nextOrders = orders.filter(o => o.booking_id !== bookingId);
    set({ orders: nextOrders });
    await persistDbState({
      admins,
      vendors,
      orders: nextOrders,
      transactions,
      modifications,
    });
    await postAdminSheetMutation(
      { action: 'deleteOrder', booking_id: bookingId },
      customApiUrl
    );
  },

  saveOrderModification: async (bookingId: string, mod: OrderModification) => {
    const { orders, admins, vendors, transactions, modifications, customApiUrl } =
      get();
    const totalEntries =
      mod.items.length +
      mod.locations.length +
      mod.addons.length +
      mod.shiftingTime.length;

    const nextModifications = {
      ...modifications,
      [bookingId]: mod,
    };

    const nextOrders = orders.map(o =>
      o.booking_id === bookingId
        ? { ...o, has_modification: totalEntries > 0 }
        : o
    );

    set({
      modifications: nextModifications,
      orders: nextOrders,
    });

    await persistDbState({
      admins,
      vendors,
      orders: nextOrders,
      transactions,
      modifications: nextModifications,
    });

    await postAdminSheetMutation(
      {
        action: 'saveOrderModification',
        booking_id: bookingId,
        modification: mod,
      },
      customApiUrl
    );
  },

  createWalletTransaction: async (input: CreateTransactionInput) => {
    const { vendors, transactions, admins, orders, modifications, customApiUrl } =
      get();
    const targetVendor =
      vendors.find(v => v.vendor_id === input.vendor_id) || vendors[0];

    const txnId = `TXN${Math.floor(1000 + Math.random() * 9000)}`;
    const rawAmount = Math.abs(Number(input.amount) || 0);
    const signedAmount = input.type === 'Debited' ? -rawAmount : rawAmount;
    const nextClosingBalance = targetVendor.wallet_balance + signedAmount;

    const defaultTitle =
      input.type === 'Debited'
        ? `VendorPenalty for ${input.booking_ref || 'GENERAL'}_${
            input.reason_code
          }_${txnId.replace('TXN', '')} Created`
        : `VendorOrderPayout for ${input.booking_ref || 'SETTLEMENT'} Settled`;

    const newTxn: WalletTransaction = {
      txn_id: txnId,
      vendor_id: targetVendor.vendor_id,
      title: input.title?.trim() || defaultTitle,
      reason_code: input.reason_code || 'Partner Order Payout',
      booking_ref: input.booking_ref || 'GENERAL',
      created_at: formatNowDisplayDate(),
      closing_balance: nextClosingBalance,
      amount: signedAmount,
      type: input.type,
    };

    const nextVendors = vendors.map(v =>
      v.vendor_id === targetVendor.vendor_id
        ? { ...v, wallet_balance: nextClosingBalance }
        : v
    );
    const nextTransactions = [newTxn, ...transactions];

    set({
      vendors: nextVendors,
      transactions: nextTransactions,
    });

    await persistDbState({
      admins,
      vendors: nextVendors,
      orders,
      transactions: nextTransactions,
      modifications,
    });

    await postAdminSheetMutation(
      {
        action: 'appSheetWebhook',
        eventType: 'appSheetDataChange',
        vendor_id: targetVendor.vendor_id,
        transaction: newTxn,
      },
      customApiUrl
    );

    return newTxn;
  },

  issueOrderDelayPenalty: async (bookingId: string) => {
    const order = get().getOrderById(bookingId);
    const vendorId =
      order && order.vendor_id !== 'UNASSIGNED' && order.vendor_id !== 'AVAILABLE'
        ? order.vendor_id
        : 'VND001';

    return get().createWalletTransaction({
      vendor_id: vendorId,
      type: 'Debited',
      amount: 500,
      reason_code: 'Delay / App not used',
      booking_ref: bookingId,
    });
  },

  settleOrderPayout: async (bookingId: string) => {
    const order = get().getOrderById(bookingId);
    const vendorId =
      order && order.vendor_id !== 'UNASSIGNED' && order.vendor_id !== 'AVAILABLE'
        ? order.vendor_id
        : 'VND001';
    const payoutAmount = order?.vendor_payout || 10940;

    return get().createWalletTransaction({
      vendor_id: vendorId,
      type: 'Credited',
      amount: payoutAmount,
      reason_code: 'Partner Order Payout',
      booking_ref: bookingId,
      title: `VendorOrderPayout for ${bookingId} Settled`,
    });
  },

  updatePartnerDeposit: async (
    vendorId: string,
    required: number,
    paid: number
  ) => {
    await get().updatePartnerProfile(vendorId, {
      security_deposit_required: Math.max(0, Number(required) || 0),
      security_deposit_paid: Math.max(0, Number(paid) || 0),
    });
  },

  createAdminUser: async (input: CreateAdminInput) => {
    if (!get().canManageAdmins()) {
      throw new Error('Only Super Admin can create admin user accounts.');
    }
    const { admins, vendors, orders, transactions, modifications, customApiUrl } =
      get();
    const cleanMobile = input.mobile.replace(/\D/g, '');
    if (cleanMobile.length !== 10) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }
    const cleanEmail = input.email.trim().toLowerCase();
    const duplicateMobile = admins.find(
      a => a.mobile.replace(/\D/g, '') === cleanMobile
    );
    if (duplicateMobile) {
      throw new Error(
        `Mobile +91 ${cleanMobile} is already registered to ${duplicateMobile.name} (${duplicateMobile.admin_id}).`
      );
    }
    if (cleanEmail) {
      const duplicateEmail = admins.find(
        a => a.email.trim().toLowerCase() === cleanEmail
      );
      if (duplicateEmail) {
        throw new Error(
          `Email ${cleanEmail} is already used by ${duplicateEmail.name} (${duplicateEmail.admin_id}).`
        );
      }
    }

    const maxNum = admins.reduce((max, a) => {
      const m = String(a.admin_id || '').match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    const nextNum = String(maxNum + 1).padStart(3, '0');
    const newAdmin: AdminUser = {
      admin_id: `ADM${nextNum}`,
      name: input.name.trim(),
      email: cleanEmail,
      mobile: cleanMobile,
      role: input.role,
      active: input.active,
      created_at: new Date().toISOString(),
    };

    const nextAdmins = [...admins, newAdmin];
    set({ admins: nextAdmins });
    await persistDbState({
      admins: nextAdmins,
      vendors,
      orders,
      transactions,
      modifications,
    });
    await postAdminSheetMutation(
      { action: 'upsertAdmin', admin: newAdmin },
      customApiUrl
    );
    return newAdmin;
  },

  updateAdminUser: async (adminId: string, updates: Partial<AdminUser>) => {
    const {
      admins,
      currentAdmin,
      vendors,
      orders,
      transactions,
      modifications,
      customApiUrl,
    } = get();
    const isSelf = currentAdmin.admin_id === adminId;
    const isSuper = get().canManageAdmins();
    const isPrivilegedUpdate =
      !isSelf ||
      updates.role !== undefined ||
      updates.active !== undefined ||
      updates.mobile !== undefined;

    if (isPrivilegedUpdate && !isSuper) {
      throw new Error('Only Super Admin can modify admin roles or accounts.');
    }

    const target = admins.find(a => a.admin_id === adminId);
    if (!target) return;

    const normalizedUpdates: Partial<AdminUser> = { ...updates };
    if (normalizedUpdates.mobile !== undefined) {
      const cleanMobile = normalizedUpdates.mobile.replace(/\D/g, '');
      if (cleanMobile.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }
      const duplicate = admins.find(
        a =>
          a.admin_id !== adminId &&
          a.mobile.replace(/\D/g, '') === cleanMobile
      );
      if (duplicate) {
        throw new Error(
          `Mobile +91 ${cleanMobile} is already assigned to ${duplicate.name} (${duplicate.admin_id}).`
        );
      }
      normalizedUpdates.mobile = cleanMobile;
    }
    if (normalizedUpdates.email !== undefined) {
      normalizedUpdates.email = normalizedUpdates.email.trim().toLowerCase();
    }
    if (normalizedUpdates.name !== undefined) {
      normalizedUpdates.name = normalizedUpdates.name.trim();
    }

    // Prevent removing the last active Super Admin
    const nextRole = normalizedUpdates.role ?? target.role;
    const nextActive = normalizedUpdates.active ?? target.active;
    if (
      target.role === 'Super Admin' &&
      target.active &&
      (nextRole !== 'Super Admin' || !nextActive)
    ) {
      const otherActiveSuperAdmins = admins.filter(
        a => a.admin_id !== adminId && a.role === 'Super Admin' && a.active
      );
      if (otherActiveSuperAdmins.length === 0) {
        throw new Error(
          'At least one active Super Admin account must remain active.'
        );
      }
    }

    const nextAdmins = admins.map(a =>
      a.admin_id === adminId ? { ...a, ...normalizedUpdates } : a
    );
    const updatedAdmin = nextAdmins.find(a => a.admin_id === adminId);
    const nextCurrentAdmin =
      currentAdmin.admin_id === adminId
        ? { ...currentAdmin, ...normalizedUpdates }
        : currentAdmin;

    set({ admins: nextAdmins, currentAdmin: nextCurrentAdmin });
    if (currentAdmin.admin_id === adminId) {
      AsyncStorage.setItem(
        STORAGE_KEY_CURRENT_ADMIN,
        JSON.stringify(nextCurrentAdmin)
      ).catch(() => {});
    }
    await persistDbState({
      admins: nextAdmins,
      vendors,
      orders,
      transactions,
      modifications,
    });
    if (updatedAdmin) {
      await postAdminSheetMutation(
        { action: 'upsertAdmin', admin: updatedAdmin },
        customApiUrl
      );
    }
  },

  toggleAdminActiveStatus: async (adminId: string) => {
    if (!get().canManageAdmins()) {
      throw new Error('Only Super Admin can change admin account status.');
    }
    if (get().currentAdmin.admin_id === adminId) {
      throw new Error('You cannot deactivate your own active session account.');
    }
    const target = get().admins.find(a => a.admin_id === adminId);
    if (!target) return;
    await get().updateAdminUser(adminId, { active: !target.active });
  },

  deleteAdminUser: async (adminId: string) => {
    if (!get().canManageAdmins()) {
      throw new Error('Only Super Admin can delete admin user accounts.');
    }
    const {
      admins,
      currentAdmin,
      vendors,
      orders,
      transactions,
      modifications,
      customApiUrl,
    } = get();
    if (currentAdmin.admin_id === adminId) {
      throw new Error('You cannot delete your own signed-in account.');
    }
    const target = admins.find(a => a.admin_id === adminId);
    if (!target) return;
    if (target.role === 'Super Admin' && target.active) {
      const otherActiveSuperAdmins = admins.filter(
        a => a.admin_id !== adminId && a.role === 'Super Admin' && a.active
      );
      if (otherActiveSuperAdmins.length === 0) {
        throw new Error('Cannot delete the last active Super Admin.');
      }
    }
    const nextAdmins = admins.filter(a => a.admin_id !== adminId);
    set({ admins: nextAdmins });
    await persistDbState({
      admins: nextAdmins,
      vendors,
      orders,
      transactions,
      modifications,
    });
    await postAdminSheetMutation(
      { action: 'deleteAdmin', admin_id: adminId },
      customApiUrl
    );
  },

  // =========================================================================
  // CUSTOMER MASTER CRUD
  // =========================================================================
  createCustomer: async (input: CreateCustomerInput) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const maxNum = customers.reduce((max, c) => {
      const m = c.customer_id.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);

    const newCustomer: CustomerMaster = {
      customer_id: `CUST${String(maxNum + 1).padStart(3, '0')}`,
      name: input.name.trim(),
      mobile: input.mobile.replace(/\D/g, ''),
      email: input.email?.trim() || undefined,
      customer_type: input.customer_type,
      company_name: input.company_name?.trim() || undefined,
      gst_number: input.gst_number?.trim().toUpperCase() || undefined,
      address: input.address.trim(),
      city: input.city.trim(),
      state: input.state?.trim() || undefined,
      pincode: input.pincode?.trim() || undefined,
      active: input.active ?? true,
      notes: input.notes?.trim() || undefined,
      created_at: new Date().toISOString(),
    };

    const nextCustomers = [newCustomer, ...customers];
    set({ customers: nextCustomers });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers: nextCustomers,
      inventory,
    });

    await postAdminSheetMutation(
      { action: 'createCustomer', customer: newCustomer },
      customApiUrl
    );

    return newCustomer;
  },

  updateCustomer: async (
    customerId: string,
    updates: Partial<CustomerMaster>
  ) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const nextCustomers = customers.map(c =>
      c.customer_id === customerId ? { ...c, ...updates } : c
    );
    set({ customers: nextCustomers });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers: nextCustomers,
      inventory,
    });

    const updated = nextCustomers.find(c => c.customer_id === customerId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'updateCustomer', customer_id: customerId, customer: updated },
        customApiUrl
      );
    }
  },

  toggleCustomerActive: async (customerId: string) => {
    const target = get().customers.find(c => c.customer_id === customerId);
    if (!target) return;
    await get().updateCustomer(customerId, { active: !target.active });
  },

  softDeleteCustomer: async (customerId: string) => {
    if (!get().canSoftDelete()) {
      throw new Error('You do not have permission to delete customers.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      currentAdmin,
      customApiUrl,
    } = get();
    const deletedAt = new Date().toISOString();
    const deletedBy = currentAdmin?.name
      ? `${currentAdmin.name} (${currentAdmin.role})`
      : 'Admin';

    const nextCustomers = customers.map(c =>
      c.customer_id === customerId
        ? { ...c, is_deleted: true, deleted_at: deletedAt, deleted_by: deletedBy }
        : c
    );
    set({ customers: nextCustomers });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers: nextCustomers,
      inventory,
    });

    const updated = nextCustomers.find(c => c.customer_id === customerId);
    if (updated) {
      await postAdminSheetMutation(
        {
          action: 'softDeleteCustomer',
          customer_id: customerId,
          deleted_at: deletedAt,
          deleted_by: deletedBy,
          customer: updated,
        },
        customApiUrl
      );
    }
  },

  restoreCustomer: async (customerId: string) => {
    if (!get().isSuperAdmin()) {
      throw new Error('Only Super Admin can restore deleted customers.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const nextCustomers = customers.map(c =>
      c.customer_id === customerId
        ? { ...c, is_deleted: false, deleted_at: undefined, deleted_by: undefined }
        : c
    );
    set({ customers: nextCustomers });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers: nextCustomers,
      inventory,
    });

    const updated = nextCustomers.find(c => c.customer_id === customerId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'restoreCustomer', customer_id: customerId, customer: updated },
        customApiUrl
      );
    }
  },

  deleteCustomer: async (customerId: string) => {
    if (!get().canHardDelete()) {
      throw new Error('Only Super Admin can permanently delete customers.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const nextCustomers = customers.filter(c => c.customer_id !== customerId);
    set({ customers: nextCustomers });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers: nextCustomers,
      inventory,
    });

    await postAdminSheetMutation(
      { action: 'deleteCustomer', customer_id: customerId, permanent: true },
      customApiUrl
    );
  },

  // =========================================================================
  // INVENTORY MASTER CRUD
  // =========================================================================
  createInventoryItem: async (input: CreateInventoryInput) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const maxNum = inventory.reduce((max, i) => {
      const m = i.item_id.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);

    const nextId = `INV${String(maxNum + 1).padStart(3, '0')}`;

    const newItem: InventoryItem = {
      item_id: nextId,
      name: input.name.trim(),
      volume_cft: Math.max(0, Number(input.volume_cft) || 0),
      active: input.active ?? true,
      updated_at: new Date().toISOString(),
    };

    const nextInventory = [newItem, ...inventory];
    set({ inventory: nextInventory });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory: nextInventory,
    });

    await postAdminSheetMutation(
      { action: 'createInventoryItem', item: newItem },
      customApiUrl
    );

    return newItem;
  },

  updateInventoryItem: async (
    itemId: string,
    updates: Partial<InventoryItem>
  ) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const nextInventory = inventory.map(i =>
      i.item_id === itemId
        ? { ...i, ...updates, updated_at: new Date().toISOString() }
        : i
    );
    set({ inventory: nextInventory });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory: nextInventory,
    });

    const updated = nextInventory.find(i => i.item_id === itemId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'updateInventoryItem', item_id: itemId, item: updated },
        customApiUrl
      );
    }
  },

  toggleInventoryActive: async (itemId: string) => {
    const target = get().inventory.find(i => i.item_id === itemId);
    if (!target) return;
    await get().updateInventoryItem(itemId, { active: !target.active });
  },

  softDeleteInventoryItem: async (itemId: string) => {
    if (!get().canSoftDelete()) {
      throw new Error('You do not have permission to delete inventory items.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      currentAdmin,
      customApiUrl,
    } = get();
    const deletedAt = new Date().toISOString();
    const deletedBy = currentAdmin?.name
      ? `${currentAdmin.name} (${currentAdmin.role})`
      : 'Admin';

    const nextInventory = inventory.map(i =>
      i.item_id === itemId
        ? {
            ...i,
            is_deleted: true,
            deleted_at: deletedAt,
            deleted_by: deletedBy,
            updated_at: deletedAt,
          }
        : i
    );
    set({ inventory: nextInventory });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory: nextInventory,
    });

    const updated = nextInventory.find(i => i.item_id === itemId);
    if (updated) {
      await postAdminSheetMutation(
        {
          action: 'softDeleteInventoryItem',
          item_id: itemId,
          deleted_at: deletedAt,
          deleted_by: deletedBy,
          item: updated,
        },
        customApiUrl
      );
    }
  },

  restoreInventoryItem: async (itemId: string) => {
    if (!get().isSuperAdmin()) {
      throw new Error('Only Super Admin can restore deleted inventory items.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const nextInventory = inventory.map(i =>
      i.item_id === itemId
        ? {
            ...i,
            is_deleted: false,
            deleted_at: undefined,
            deleted_by: undefined,
            updated_at: new Date().toISOString(),
          }
        : i
    );
    set({ inventory: nextInventory });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory: nextInventory,
    });

    const updated = nextInventory.find(i => i.item_id === itemId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'restoreInventoryItem', item_id: itemId, item: updated },
        customApiUrl
      );
    }
  },

  deleteInventoryItem: async (itemId: string) => {
    if (!get().canHardDelete()) {
      throw new Error('Only Super Admin can permanently delete inventory items.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      customApiUrl,
    } = get();

    const nextInventory = inventory.filter(i => i.item_id !== itemId);
    set({ inventory: nextInventory });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory: nextInventory,
    });

    await postAdminSheetMutation(
      { action: 'deleteInventoryItem', item_id: itemId, permanent: true },
      customApiUrl
    );
  },

  createVehicle: async (input: CreateVehicleInput) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      customApiUrl,
    } = get();

    const maxNum = vehicles.reduce((max, v) => {
      const m = v.vehicle_id.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);

    const nextId = `VEH${String(maxNum + 1).padStart(3, '0')}`;

    const newVehicle: VehicleMaster = {
      vehicle_id: nextId,
      name: input.name.trim(),
      capacity_cft: Math.max(0, Number(input.capacity_cft) || 0),
      rate_per_km: Math.max(0, Number(input.rate_per_km) || 0),
      active: input.active ?? true,
      updated_at: new Date().toISOString(),
    };

    const nextVehicles = [newVehicle, ...vehicles];
    set({ vehicles: nextVehicles });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles: nextVehicles,
    });

    await postAdminSheetMutation(
      { action: 'createVehicle', vehicle: newVehicle },
      customApiUrl
    );

    return newVehicle;
  },

  updateVehicle: async (
    vehicleId: string,
    updates: Partial<VehicleMaster>
  ) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      customApiUrl,
    } = get();

    const nextVehicles = vehicles.map(v =>
      v.vehicle_id === vehicleId
        ? { ...v, ...updates, updated_at: new Date().toISOString() }
        : v
    );
    set({ vehicles: nextVehicles });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles: nextVehicles,
    });

    const updated = nextVehicles.find(v => v.vehicle_id === vehicleId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'updateVehicle', vehicle_id: vehicleId, vehicle: updated },
        customApiUrl
      );
    }
  },

  toggleVehicleActive: async (vehicleId: string) => {
    const target = get().vehicles.find(v => v.vehicle_id === vehicleId);
    if (!target) return;
    await get().updateVehicle(vehicleId, { active: !target.active });
  },

  softDeleteVehicle: async (vehicleId: string) => {
    if (!get().canSoftDelete()) {
      throw new Error('You do not have permission to delete vehicles.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      currentAdmin,
      customApiUrl,
    } = get();
    const deletedAt = new Date().toISOString();
    const deletedBy = currentAdmin?.name
      ? `${currentAdmin.name} (${currentAdmin.role})`
      : 'Admin';

    const nextVehicles = vehicles.map(v =>
      v.vehicle_id === vehicleId
        ? {
            ...v,
            is_deleted: true,
            deleted_at: deletedAt,
            deleted_by: deletedBy,
            updated_at: deletedAt,
          }
        : v
    );
    set({ vehicles: nextVehicles });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles: nextVehicles,
    });

    const updated = nextVehicles.find(v => v.vehicle_id === vehicleId);
    if (updated) {
      await postAdminSheetMutation(
        {
          action: 'softDeleteVehicle',
          vehicle_id: vehicleId,
          deleted_at: deletedAt,
          deleted_by: deletedBy,
          vehicle: updated,
        },
        customApiUrl
      );
    }
  },

  restoreVehicle: async (vehicleId: string) => {
    if (!get().isSuperAdmin()) {
      throw new Error('Only Super Admin can restore deleted vehicles.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      customApiUrl,
    } = get();

    const nextVehicles = vehicles.map(v =>
      v.vehicle_id === vehicleId
        ? {
            ...v,
            is_deleted: false,
            deleted_at: undefined,
            deleted_by: undefined,
            updated_at: new Date().toISOString(),
          }
        : v
    );
    set({ vehicles: nextVehicles });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles: nextVehicles,
    });

    const updated = nextVehicles.find(v => v.vehicle_id === vehicleId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'restoreVehicle', vehicle_id: vehicleId, vehicle: updated },
        customApiUrl
      );
    }
  },

  deleteVehicle: async (vehicleId: string) => {
    if (!get().canHardDelete()) {
      throw new Error('Only Super Admin can permanently delete vehicles.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      customApiUrl,
    } = get();

    const nextVehicles = vehicles.filter(v => v.vehicle_id !== vehicleId);
    set({ vehicles: nextVehicles });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles: nextVehicles,
    });

    await postAdminSheetMutation(
      { action: 'deleteVehicle', vehicle_id: vehicleId, permanent: true },
      customApiUrl
    );
  },

  // =========================================================================
  // CITY-STATE MASTER CRUD
  // =========================================================================
  createCityState: async (input: CreateCityStateInput) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates,
      customApiUrl,
    } = get();

    const cleanCity = input.city.trim();
    const cleanState = input.state.trim();

    const duplicate = cityStates.find(
      c =>
        !c.is_deleted &&
        c.city.trim().toLowerCase() === cleanCity.toLowerCase()
    );
    if (duplicate) {
      throw new Error(
        `"${duplicate.city}" (${duplicate.state}) already exists in City-State Master.`
      );
    }

    const maxNum = cityStates.reduce((max, c) => {
      const m = c.city_id.match(/(\d+)$/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);

    const nextId = `CTY${String(maxNum + 1).padStart(3, '0')}`;

    const newCityState: CityStateMaster = {
      city_id: nextId,
      city: cleanCity,
      state: cleanState,
      active: input.active ?? true,
      updated_at: new Date().toISOString(),
    };

    const nextCityStates = [newCityState, ...cityStates];
    set({ cityStates: nextCityStates });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates: nextCityStates,
    });

    await postAdminSheetMutation(
      { action: 'createCityState', cityState: newCityState },
      customApiUrl
    );

    return newCityState;
  },

  updateCityState: async (
    cityId: string,
    updates: Partial<CityStateMaster>
  ) => {
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates,
      customApiUrl,
    } = get();

    if (updates.city) {
      const cleanCity = updates.city.trim().toLowerCase();
      const duplicate = cityStates.find(
        c =>
          !c.is_deleted &&
          c.city_id !== cityId &&
          c.city.trim().toLowerCase() === cleanCity
      );
      if (duplicate) {
        throw new Error(
          `"${duplicate.city}" (${duplicate.state}) already exists in City-State Master.`
        );
      }
    }

    const nextCityStates = cityStates.map(c =>
      c.city_id === cityId
        ? {
            ...c,
            ...updates,
            city: updates.city !== undefined ? updates.city.trim() : c.city,
            state: updates.state !== undefined ? updates.state.trim() : c.state,
            updated_at: new Date().toISOString(),
          }
        : c
    );
    set({ cityStates: nextCityStates });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates: nextCityStates,
    });

    const updated = nextCityStates.find(c => c.city_id === cityId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'updateCityState', city_id: cityId, cityState: updated },
        customApiUrl
      );
    }
  },

  toggleCityStateActive: async (cityId: string) => {
    const target = get().cityStates.find(c => c.city_id === cityId);
    if (!target) return;
    await get().updateCityState(cityId, { active: !target.active });
  },

  softDeleteCityState: async (cityId: string) => {
    if (!get().canSoftDelete()) {
      throw new Error('You do not have permission to delete cities.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates,
      currentAdmin,
      customApiUrl,
    } = get();
    const deletedAt = new Date().toISOString();
    const deletedBy = currentAdmin?.name
      ? `${currentAdmin.name} (${currentAdmin.role})`
      : 'Admin';

    const nextCityStates = cityStates.map(c =>
      c.city_id === cityId
        ? {
            ...c,
            is_deleted: true,
            deleted_at: deletedAt,
            deleted_by: deletedBy,
            updated_at: deletedAt,
          }
        : c
    );
    set({ cityStates: nextCityStates });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates: nextCityStates,
    });

    const updated = nextCityStates.find(c => c.city_id === cityId);
    if (updated) {
      await postAdminSheetMutation(
        {
          action: 'softDeleteCityState',
          city_id: cityId,
          deleted_at: deletedAt,
          deleted_by: deletedBy,
          cityState: updated,
        },
        customApiUrl
      );
    }
  },

  restoreCityState: async (cityId: string) => {
    if (!get().isSuperAdmin()) {
      throw new Error('Only Super Admin can restore deleted cities.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates,
      customApiUrl,
    } = get();

    const nextCityStates = cityStates.map(c =>
      c.city_id === cityId
        ? {
            ...c,
            is_deleted: false,
            deleted_at: undefined,
            deleted_by: undefined,
            updated_at: new Date().toISOString(),
          }
        : c
    );
    set({ cityStates: nextCityStates });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates: nextCityStates,
    });

    const updated = nextCityStates.find(c => c.city_id === cityId);
    if (updated) {
      await postAdminSheetMutation(
        { action: 'restoreCityState', city_id: cityId, cityState: updated },
        customApiUrl
      );
    }
  },

  deleteCityState: async (cityId: string) => {
    if (!get().canHardDelete()) {
      throw new Error('Only Super Admin can permanently delete cities.');
    }
    const {
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates,
      customApiUrl,
    } = get();

    const nextCityStates = cityStates.filter(c => c.city_id !== cityId);
    set({ cityStates: nextCityStates });

    await persistDbState({
      admins,
      vendors,
      orders,
      transactions,
      modifications,
      customers,
      inventory,
      vehicles,
      cityStates: nextCityStates,
    });

    await postAdminSheetMutation(
      { action: 'deleteCityState', city_id: cityId, permanent: true },
      customApiUrl
    );
  },
}));
