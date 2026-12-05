import {
  AdminUser,
  AdminRole,
  AgreementStatus,
  VendorProfile,
  VendorServiceCoverage,
  Order,
  OrderModification,
  CustomerMaster,
  CustomerType,
  VehicleMaster,
  CityStateMaster,
  AddonMaster,
} from '../types/models';
import {
  deriveOperatingLocationsFromCoverage,
  getDefaultServiceCoverage,
  MAX_AGREEMENT_PDF_BYTES,
} from '../utils/pdfUpload';

export const SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24 Hours

export interface AccountSettingsPayload {
  businessName: string;
  logoLabel: string;
  address: string;
  gstin: string;
  bookingAlerts: boolean;
  partnerAlerts: boolean;
  deliveryAlerts: boolean;
  updatedAt?: string;
}

export interface AdminSyncedPayload {
  admins: AdminUser[];
  vendors: VendorProfile[];
  orders: Order[];
  modifications: Record<string, OrderModification>;
  customers: CustomerMaster[];
  vehicles: VehicleMaster[];
  cityStates?: CityStateMaster[];
  addons: AddonMaster[];
  accountSettings?: AccountSettingsPayload;
  source: 'google_sheets_live';
  syncedAt: string;
}

const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_GOOGLE_SHEETS_API_URL || '';

function normalizeBoolean(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    if (clean === 'true' || clean === 'yes' || clean === 'y' || clean === '1') {
      return true;
    }
    if (clean === 'false' || clean === 'no' || clean === 'n' || clean === '0') {
      return false;
    }
  }
  return fallback;
}

function normalizeOrderStatus(val: unknown): Order['status'] {
  const str = String(val || '').trim();
  if (
    str === 'Available' ||
    str === 'Unassigned' ||
    str === 'Upcoming' ||
    str === 'Completed' ||
    str === 'Cancelled'
  ) {
    return str;
  }
  return 'Upcoming';
}

function parseJsonField<T>(val: unknown): T | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'object') return val as T;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function normalizeOrderType(raw: any): Order['order_type'] {
  const val = String(raw?.order_type || '').trim();
  if (val === 'Transport' || val === 'PackersAndMovers') return val;
  if (val.toLowerCase().includes('transport')) return 'Transport';
  if (val.toLowerCase().includes('packer')) return 'PackersAndMovers';
  const cat = String(raw?.service_category || '').trim().toLowerCase();
  if (cat.includes('transport')) return 'Transport';
  return 'PackersAndMovers';
}

function normalizeAdminRole(val: unknown): AdminRole {
  const str = String(val || '').trim();
  if (
    str === 'Super Admin' ||
    str === 'Admin' ||
    str === 'Dispatch Manager' ||
    str === 'Finance Admin' ||
    str === 'Supervisor'
  ) {
    return str;
  }
  return 'Admin';
}

function normalizeSheetOrder(raw: any): Order {
  const distanceKm = Number(raw?.distance_km ?? 0);
  const rawSupervisor = raw?.supervisor_name;
  const supervisorName =
    rawSupervisor === null ||
    rawSupervisor === undefined ||
    String(rawSupervisor).trim() === '' ||
    String(rawSupervisor).trim().toLowerCase() === 'null'
      ? null
      : String(rawSupervisor).trim();

  const loadingContact = parseJsonField<Order['loading_contact']>(
    raw?.loading_contact ?? raw?.loading_contact_json
  );
  const unloadingContact = parseJsonField<Order['unloading_contact']>(
    raw?.unloading_contact ?? raw?.unloading_contact_json
  );
  const materialsToTake = parseJsonField<Order['materials_to_take']>(
    raw?.materials_to_take ?? raw?.materials_to_take_json
  );
  const addonServices = parseJsonField<string[]>(
    raw?.addon_services ?? raw?.addon_services_json
  );

  return {
    booking_id: String(raw?.booking_id || ''),
    vendor_id: String(raw?.vendor_id || 'UNASSIGNED'),
    status: normalizeOrderStatus(raw?.status),
    trip_datetime: String(raw?.trip_datetime || ''),
    package_name: String(raw?.package_name || ''),
    service_category: String(raw?.service_category || 'Default'),
    distance_km: distanceKm,
    is_long_distance: normalizeBoolean(raw?.is_long_distance, distanceKm >= 50),
    vendor_payout: Number(raw?.vendor_payout ?? 0),
    quoted_amount: Number(raw?.quoted_amount ?? 0),
    amount_to_collect: Number(raw?.amount_to_collect ?? 0),
    supervisor_name: supervisorName,
    pickup_address: String(raw?.pickup_address || ''),
    pickup_meta: String(raw?.pickup_meta || ''),
    drop_address: String(raw?.drop_address || ''),
    drop_meta: String(raw?.drop_meta || ''),
    has_modification: normalizeBoolean(raw?.has_modification, false),

    // Dedicated Order Types & Enhanced Fields
    order_type: normalizeOrderType(raw),
    order_id: raw?.order_id ? String(raw.order_id) : undefined,
    customer_id: raw?.customer_id ? String(raw.customer_id) : undefined,
    customer_name: raw?.customer_name ? String(raw.customer_name) : undefined,
    customer_mobile: raw?.customer_mobile
      ? String(raw.customer_mobile)
      : undefined,
    shifting_date: raw?.shifting_date ? String(raw.shifting_date) : undefined,
    delivery_date: raw?.delivery_date ? String(raw.delivery_date) : undefined,
    total_volume_cft:
      raw?.total_volume_cft !== undefined && raw?.total_volume_cft !== ''
        ? Number(raw.total_volume_cft)
        : undefined,

    // Transport Specific
    vehicle_type: raw?.vehicle_type ? String(raw.vehicle_type) : undefined,
    vehicle_number: raw?.vehicle_number
      ? String(raw.vehicle_number)
      : undefined,
    loading_contact: loadingContact,
    unloading_contact: unloadingContact,
    rate_per_km:
      raw?.rate_per_km !== undefined && raw?.rate_per_km !== ''
        ? Number(raw.rate_per_km)
        : undefined,
    transport_charges:
      raw?.transport_charges !== undefined && raw?.transport_charges !== ''
        ? Number(raw.transport_charges)
        : undefined,

    // Packers & Movers Specific
    survey_file_name: raw?.survey_file_name
      ? String(raw.survey_file_name)
      : undefined,
    inventory_pdf_url: raw?.inventory_pdf_url
      ? String(raw.inventory_pdf_url)
      : undefined,
    inventory_pdf_drive_id: raw?.inventory_pdf_drive_id
      ? String(raw.inventory_pdf_drive_id)
      : undefined,
    inventory_pdf_folder_url: raw?.inventory_pdf_folder_url
      ? String(raw.inventory_pdf_folder_url)
      : undefined,
    inventory_pdf_size:
      raw?.inventory_pdf_size !== undefined && raw?.inventory_pdf_size !== ''
        ? Number(raw.inventory_pdf_size)
        : undefined,
    materials_to_take: Array.isArray(materialsToTake)
      ? materialsToTake
      : undefined,
    packing_type: raw?.packing_type ? String(raw.packing_type) : undefined,
    addon_services: Array.isArray(addonServices) ? addonServices : undefined,
    packing_charges:
      raw?.packing_charges !== undefined && raw?.packing_charges !== ''
        ? Number(raw.packing_charges)
        : undefined,
    addon_charges:
      raw?.addon_charges !== undefined && raw?.addon_charges !== ''
        ? Number(raw.addon_charges)
        : undefined,
    material_charges:
      raw?.material_charges !== undefined && raw?.material_charges !== ''
        ? Number(raw.material_charges)
        : undefined,
    total_vendor_charges:
      raw?.total_vendor_charges !== undefined &&
      raw?.total_vendor_charges !== ''
        ? Number(raw.total_vendor_charges)
        : undefined,
    cancellation_reason: raw?.cancellation_reason
      ? String(raw.cancellation_reason)
      : undefined,
  };
}

function normalizeCustomerType(val: unknown): CustomerType {
  const str = String(val || '').trim();
  if (str === 'Individual' || str === 'Corporate') {
    return str;
  }
  return 'Individual';
}

function normalizeSheetCustomer(raw: any): CustomerMaster {
  return {
    customer_id: String(raw?.customer_id || `CUST-${Date.now()}`),
    name: String(raw?.name || ''),
    mobile: String(raw?.mobile || ''),
    email: raw?.email ? String(raw.email) : undefined,
    customer_type: normalizeCustomerType(raw?.customer_type),
    company_name: raw?.company_name ? String(raw.company_name) : undefined,
    gst_number: raw?.gst_number ? String(raw.gst_number) : undefined,
    address: String(raw?.address || ''),
    city: String(raw?.city || ''),
    state: raw?.state ? String(raw.state) : undefined,
    pincode: raw?.pincode ? String(raw.pincode) : undefined,
    active: normalizeBoolean(raw?.active, true),
    notes: raw?.notes ? String(raw.notes) : undefined,
    created_at: String(raw?.created_at || new Date().toISOString()),
    is_deleted: normalizeBoolean(raw?.is_deleted, false),
    deleted_at: raw?.deleted_at ? String(raw.deleted_at) : undefined,
    deleted_by: raw?.deleted_by ? String(raw.deleted_by) : undefined,
  };
}

function normalizeSheetVehicle(raw: any): VehicleMaster {
  return {
    vehicle_id: String(raw?.vehicle_id || `VEH-${Date.now()}`),
    name: String(raw?.name || ''),
    capacity_cft: Number(raw?.capacity_cft ?? 0),
    rate_per_km: Number(raw?.rate_per_km ?? 0),
    active: normalizeBoolean(raw?.active, true),
    updated_at: String(raw?.updated_at || new Date().toISOString()),
    is_deleted: normalizeBoolean(raw?.is_deleted, false),
    deleted_at: raw?.deleted_at ? String(raw.deleted_at) : undefined,
    deleted_by: raw?.deleted_by ? String(raw.deleted_by) : undefined,
  };
}

function normalizeSheetCityState(raw: any): CityStateMaster {
  return {
    city_id: String(raw?.city_id || `CTY-${Date.now()}`),
    city: String(raw?.city || '').trim(),
    state: String(raw?.state || '').trim(),
    active: normalizeBoolean(raw?.active, true),
    updated_at: String(raw?.updated_at || new Date().toISOString()),
    is_deleted: normalizeBoolean(raw?.is_deleted, false),
    deleted_at: raw?.deleted_at ? String(raw.deleted_at) : undefined,
    deleted_by: raw?.deleted_by ? String(raw.deleted_by) : undefined,
  };
}

function normalizeSheetAddon(raw: any): AddonMaster {
  return {
    addon_id: String(raw?.addon_id || `ADN-${Date.now()}`),
    title: String(raw?.title || '').trim(),
    active: normalizeBoolean(raw?.active, true),
    updated_at: String(raw?.updated_at || new Date().toISOString()),
    is_deleted: normalizeBoolean(raw?.is_deleted, false),
    deleted_at: raw?.deleted_at ? String(raw.deleted_at) : undefined,
    deleted_by: raw?.deleted_by ? String(raw.deleted_by) : undefined,
  };
}

function normalizeSheetVendor(raw: any): VendorProfile {
  let operatingLocations: string[] = ['Coimbatore'];
  if (Array.isArray(raw?.operating_locations)) {
    operatingLocations = raw.operating_locations;
  } else if (typeof raw?.operating_locations === 'string') {
    try {
      operatingLocations = JSON.parse(raw.operating_locations);
    } catch {
      operatingLocations = raw.operating_locations
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);
    }
  }

  let vehicleTypes: string[] = ['Tata Ace / 1 Ton'];
  if (Array.isArray(raw?.vehicle_types)) {
    vehicleTypes = raw.vehicle_types;
  } else if (typeof raw?.vehicle_types === 'string') {
    try {
      vehicleTypes = JSON.parse(raw.vehicle_types);
    } catch {
      vehicleTypes = raw.vehicle_types
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);
    }
  }

  let serviceTypes: string[] = ['Home Relocation'];
  if (Array.isArray(raw?.service_types)) {
    serviceTypes = raw.service_types;
  } else if (typeof raw?.service_types === 'string') {
    try {
      serviceTypes = JSON.parse(raw.service_types);
    } catch {
      serviceTypes = raw.service_types
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);
    }
  }

  let documents = raw?.documents || raw?.documents_json;
  if (typeof documents === 'string') {
    try {
      documents = JSON.parse(documents);
    } catch {
      documents = [];
    }
  }
  const normalizedDocs = Array.isArray(documents)
    ? documents.map((d: any) => ({
        ...d,
        fileUrl: d?.fileUrl || d?.driveUrl || undefined,
        driveUrl: d?.driveUrl || d?.fileUrl || undefined,
      }))
    : [];
  const rawAgreementUrl = raw?.agreement_url
    ? String(raw.agreement_url).trim()
    : normalizedDocs.find((d: any) => d?.driveUrl || d?.fileUrl)?.driveUrl;

  const rawActive = normalizeBoolean(raw?.active, true);
  const onboardingStatus =
    raw?.onboarding_status || (rawActive ? 'Approved' : 'Pending Verification');

  const parseCityList = (val: unknown): string[] => {
    if (Array.isArray(val)) return val.map(v => String(v).trim()).filter(Boolean);
    if (typeof val === 'string' && val.trim()) {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) {
          return parsed.map(v => String(v).trim()).filter(Boolean);
        }
      } catch {
        return val
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
      }
    }
    return [];
  };

  const parsedCoverageRaw = parseJsonField<Partial<VendorServiceCoverage>>(
    raw?.service_coverage ?? raw?.service_coverage_json
  );
  let serviceCoverage: VendorServiceCoverage;
  if (parsedCoverageRaw && typeof parsedCoverageRaw === 'object') {
    serviceCoverage = {
      intra_city_enabled: normalizeBoolean(
        parsedCoverageRaw.intra_city_enabled,
        true
      ),
      intra_city_cities: parseCityList(parsedCoverageRaw.intra_city_cities),
      intra_city_radius_km:
        Number(parsedCoverageRaw.intra_city_radius_km) || 30,
      inter_city_enabled: normalizeBoolean(
        parsedCoverageRaw.inter_city_enabled,
        false
      ),
      inter_city_pickup_cities: parseCityList(
        parsedCoverageRaw.inter_city_pickup_cities
      ),
      inter_city_delivery_cities: parseCityList(
        parsedCoverageRaw.inter_city_delivery_cities
      ),
      inter_city_pan_india_delivery: normalizeBoolean(
        parsedCoverageRaw.inter_city_pan_india_delivery,
        false
      ),
    };
  } else {
    const flatIntra = parseCityList(raw?.intra_city_cities);
    const flatPickup = parseCityList(raw?.inter_city_pickup_cities);
    const flatDeliveryRaw = String(raw?.inter_city_delivery_cities || '').trim();
    const isPanIndia = flatDeliveryRaw.toLowerCase() === 'pan-india';
    const flatDelivery = isPanIndia ? [] : parseCityList(flatDeliveryRaw);

    if (flatIntra.length > 0 || flatPickup.length > 0 || isPanIndia || flatDelivery.length > 0) {
      serviceCoverage = {
        intra_city_enabled: flatIntra.length > 0,
        intra_city_cities: flatIntra,
        intra_city_radius_km: 30,
        inter_city_enabled: flatPickup.length > 0 || isPanIndia || flatDelivery.length > 0,
        inter_city_pickup_cities: flatPickup,
        inter_city_delivery_cities: flatDelivery,
        inter_city_pan_india_delivery: isPanIndia,
      };
    } else {
      serviceCoverage = getDefaultServiceCoverage(operatingLocations);
    }
  }

  const syncedOperatingLocations = deriveOperatingLocationsFromCoverage(
    serviceCoverage,
    operatingLocations
  );

  const agreementDoc = normalizedDocs.find(
    (d: any) =>
      String(d?.title || '')
        .toLowerCase()
        .includes('agreement') || Boolean(d?.driveUrl || d?.fileUrl)
  );
  const rawAgreementStatus = String(raw?.agreement_status || '').trim();
  const normalizedAgreementStatus: AgreementStatus =
    rawAgreementStatus === 'Verified' ||
    rawAgreementStatus === 'Pending Review' ||
    rawAgreementStatus === 'Correction Needed' ||
    rawAgreementStatus === 'Not Uploaded'
      ? rawAgreementStatus
      : agreementDoc?.status === 'Verified'
        ? 'Verified'
        : agreementDoc?.status === 'Correction Needed'
          ? 'Correction Needed'
          : rawAgreementUrl || agreementDoc
            ? 'Pending Review'
            : 'Not Uploaded';

  return {
    vendor_id: String(raw?.vendor_id || 'VND001'),
    mobile: String(raw?.mobile || ''),
    name: String(raw?.name || ''),
    legal_name: String(raw?.legal_name || raw?.name || ''),
    trade_name: String(raw?.trade_name || ''),
    active: rawActive,
    tier: String(raw?.tier || 'Bronze Vendor'),
    security_deposit_required: Number(raw?.security_deposit_required ?? 30000),
    security_deposit_paid: Number(raw?.security_deposit_paid ?? 0),
    support_phone: String(raw?.support_phone || '+918000123456'),
    last_otp: String(raw?.last_otp || '4829'),
    refresh_token: raw?.refresh_token ? String(raw.refresh_token) : undefined,
    token_expires_at: raw?.token_expires_at
      ? String(raw.token_expires_at)
      : undefined,

    // Onboarding, Coverage, Agreement & Login Governance fields
    owner_name: String(raw?.owner_name || raw?.name || ''),
    email: raw?.email ? String(raw.email) : undefined,
    alternate_mobile: raw?.alternate_mobile
      ? String(raw.alternate_mobile)
      : undefined,
    gst_number: raw?.gst_number ? String(raw.gst_number) : undefined,
    business_type: raw?.business_type || 'Sole Proprietorship',
    registered_address: String(
      raw?.registered_address || 'Coimbatore, Tamil Nadu'
    ),
    base_city: raw?.base_city ? String(raw.base_city) : undefined,
    state: raw?.state ? String(raw.state) : undefined,
    pincode: raw?.pincode ? String(raw.pincode) : undefined,
    operating_locations: syncedOperatingLocations,
    service_coverage: serviceCoverage,
    vehicle_types: vehicleTypes,
    service_types: serviceTypes,
    crew_capacity: Number(raw?.crew_capacity || 4),
    documents: normalizedDocs,
    agreement_url: rawAgreementUrl || undefined,
    agreement_ref: raw?.agreement_ref
      ? String(raw.agreement_ref)
      : agreementDoc?.docNumber || undefined,
    agreement_file_name: agreementDoc?.fileName || undefined,
    agreement_status: normalizedAgreementStatus,
    agreement_uploaded_at: raw?.agreement_uploaded_at
      ? String(raw.agreement_uploaded_at)
      : agreementDoc?.uploadedAt || undefined,
    onboarding_status: onboardingStatus,
    admin_notes: raw?.admin_notes ? String(raw.admin_notes) : undefined,
    correction_remarks: raw?.correction_remarks
      ? String(raw.correction_remarks)
      : undefined,
    reviewed_by: raw?.reviewed_by ? String(raw.reviewed_by) : undefined,
    reviewed_at: raw?.reviewed_at ? String(raw.reviewed_at) : undefined,
    is_activated: normalizeBoolean(raw?.is_activated, rawActive),
    login_disabled_reason: raw?.login_disabled_reason
      ? String(raw.login_disabled_reason)
      : undefined,
    last_login_at: raw?.last_login_at ? String(raw.last_login_at) : undefined,
    login_updated_by: raw?.login_updated_by
      ? String(raw.login_updated_by)
      : undefined,
    login_updated_at: raw?.login_updated_at
      ? String(raw.login_updated_at)
      : undefined,
  };
}

function normalizeSheetAdmin(raw: any): AdminUser {
  return {
    admin_id: String(raw?.admin_id || 'ADM001'),
    email: String(raw?.email || ''),
    mobile: String(raw?.mobile || ''),
    name: String(raw?.name || ''),
    role: normalizeAdminRole(raw?.role),
    active: normalizeBoolean(raw?.active, true),
    created_at: String(raw?.created_at || new Date().toISOString()),
  };
}

/**
 * Fetches full Admin + Vendor + Order + Modification + Masters dataset
 * directly from the live Google Apps Script Web App API (no mock/seed fallback).
 */
export async function fetchAdminSheetData(
  customApiUrl?: string
): Promise<AdminSyncedPayload> {
  const targetUrl = (customApiUrl || DEFAULT_API_URL).trim();

  if (!targetUrl) {
    throw new Error(
      'Google Sheets API URL is not configured. Set EXPO_PUBLIC_GOOGLE_SHEETS_API_URL in .env or Settings.'
    );
  }

  const separator = targetUrl.includes('?') ? '&' : '?';
  const url = `${targetUrl}${separator}action=allData`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Google Sheets API request failed (HTTP ${response.status}): ${errText.slice(0, 200)}`
    );
  }

  const json = await response.json();
  if (!json || !json.success) {
    throw new Error(
      json?.error || 'Google Sheets API returned an unsuccessful response.'
    );
  }

  const parsedMods: Record<string, OrderModification> = {};
  if (Array.isArray(json.modifications)) {
    json.modifications.forEach((m: any) => {
      const bookingId = String(m?.booking_id || '').trim();
      if (!bookingId) return;
      try {
        parsedMods[bookingId] = {
          booking_id: bookingId,
          items:
            typeof m.items_json === 'string'
              ? JSON.parse(m.items_json)
              : m.items_json || [],
          locations:
            typeof m.locations_json === 'string'
              ? JSON.parse(m.locations_json)
              : m.locations_json || [],
          addons:
            typeof m.addons_json === 'string'
              ? JSON.parse(m.addons_json)
              : m.addons_json || [],
          shiftingTime:
            typeof m.shifting_time_json === 'string'
              ? JSON.parse(m.shifting_time_json)
              : m.shifting_time_json || [],
        };
      } catch {
        parsedMods[bookingId] = {
          booking_id: bookingId,
          items: [],
          locations: [],
          addons: [],
          shiftingTime: [],
        };
      }
    });
  }

  let vendorsList: VendorProfile[] = [];
  if (Array.isArray(json.vendors)) {
    vendorsList = json.vendors.map(normalizeSheetVendor);
  } else if (json.vendor) {
    vendorsList = [normalizeSheetVendor(json.vendor)];
  }

  const ordersList: Order[] = Array.isArray(json.orders)
    ? json.orders.map(normalizeSheetOrder)
    : [];

  const adminsList: AdminUser[] = Array.isArray(json.admins)
    ? json.admins.map(normalizeSheetAdmin)
    : [];

  const customersList: CustomerMaster[] = Array.isArray(json.customers)
    ? json.customers.map(normalizeSheetCustomer)
    : [];

  const vehiclesList: VehicleMaster[] = Array.isArray(json.vehicles)
    ? json.vehicles.map(normalizeSheetVehicle)
    : [];

  const cityStatesList: CityStateMaster[] | undefined = Array.isArray(
    json.cityStates
  )
    ? json.cityStates
        .map(normalizeSheetCityState)
        .filter((item: CityStateMaster) => Boolean(item.city))
    : undefined;

  const addonsList: AddonMaster[] = Array.isArray(json.addons)
    ? json.addons
        .map(normalizeSheetAddon)
        .filter((item: AddonMaster) => Boolean(item.title))
    : [];

  const rawAccSettings = json.accountSettings;
  const parsedAccountSettings: AccountSettingsPayload | undefined =
    rawAccSettings && typeof rawAccSettings === 'object'
      ? {
          businessName: String(
            rawAccSettings.business_name ?? rawAccSettings.businessName ?? ''
          ),
          logoLabel: String(
            rawAccSettings.logo_label ??
              rawAccSettings.logoLabel ??
              'packersolutions-logo.png'
          ),
          address: String(rawAccSettings.address ?? ''),
          gstin: String(rawAccSettings.gstin ?? ''),
          bookingAlerts: normalizeBoolean(
            rawAccSettings.booking_alerts ?? rawAccSettings.bookingAlerts,
            true
          ),
          partnerAlerts: normalizeBoolean(
            rawAccSettings.partner_alerts ?? rawAccSettings.partnerAlerts,
            true
          ),
          deliveryAlerts: normalizeBoolean(
            rawAccSettings.delivery_alerts ?? rawAccSettings.deliveryAlerts,
            true
          ),
          updatedAt: rawAccSettings.updated_at
            ? String(rawAccSettings.updated_at)
            : undefined,
        }
      : undefined;

  return {
    admins: adminsList,
    vendors: vendorsList,
    orders: ordersList,
    modifications: parsedMods,
    customers: customersList,
    vehicles: vehiclesList,
    cityStates: cityStatesList,
    addons: addonsList,
    accountSettings: parsedAccountSettings,
    source: 'google_sheets_live',
    syncedAt: json.syncedAt || new Date().toISOString(),
  };
}

/**
 * Dispatches a POST action to the Google Spreadsheet Web App backend
 * (e.g., `appSheetWebhook` or admin mutation actions) without blocking offline usage.
 */
export async function postAdminSheetMutation(
  payload: Record<string, any>,
  customApiUrl?: string
): Promise<boolean> {
  const targetUrl = (customApiUrl || DEFAULT_API_URL).trim();
  if (!targetUrl) {
    console.warn(
      '[AdminSheetsAPI] Skipping sync: EXPO_PUBLIC_GOOGLE_SHEETS_API_URL is empty and no customApiUrl is set.'
    );
    return false;
  }

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });

    const rawText = await response.text();
    if (!response.ok) {
      console.warn(
        `[AdminSheetsAPI] Sync failed (${payload.action || 'unknown'}): HTTP ${response.status}`,
        rawText.slice(0, 300)
      );
      return false;
    }

    try {
      const data = JSON.parse(rawText);
      if (!data?.success) {
        console.warn(
          `[AdminSheetsAPI] Sheet rejected mutation (${payload.action || 'unknown'}):`,
          data?.error || data
        );
        return false;
      }
      return true;
    } catch {
      console.warn(
        `[AdminSheetsAPI] Non-JSON response from Google Apps Script (${payload.action || 'unknown'}). Check Web App deployment permissions ("Who has access: Anyone"). Response:`,
        rawText.slice(0, 300)
      );
      return false;
    }
  } catch (err) {
    console.warn(
      `[AdminSheetsAPI] Network error syncing (${payload.action || 'unknown'}):`,
      err
    );
  }
  return false;
}

export interface UploadPartnerAgreementInput {
  vendorId: string;
  vendorName: string;
  vendor?: Partial<VendorProfile>;
  docId?: string;
  docNumber: string;
  fileName: string;
  mimeType?: string;
  base64Data: string;
  fileSize?: number;
  folderId?: string;
}

export interface UploadPartnerAgreementResult {
  success: boolean;
  vendorId?: string;
  fileUrl?: string;
  driveFileId?: string;
  driveUrl?: string;
  driveFolderUrl?: string;
  folderName?: string;
  error?: string;
}

const DEFAULT_DRIVE_FOLDER_ID =
  process.env.EXPO_PUBLIC_GOOGLE_DRIVE_FOLDER_ID || '';

/**
 * Uploads a Partner Agreement PDF file (Base64 encoded) to a Google Drive folder
 * via the Google Apps Script Web App backend (`uploadPartnerDocument` action) and
 * updates the file URL in the Google Sheet (`documents_json` and `agreement_url`).
 */
export async function uploadPartnerAgreementToDrive(
  input: UploadPartnerAgreementInput,
  customApiUrl?: string
): Promise<UploadPartnerAgreementResult> {
  const targetUrl = (customApiUrl || DEFAULT_API_URL).trim();
  if (!targetUrl) {
    return {
      success: false,
      error:
        'Google Apps Script API URL is not configured. Saved locally until synced.',
    };
  }

  if (!input.base64Data) {
    return {
      success: false,
      error: 'PDF file data could not be read. Please re-select the PDF.',
    };
  }

  if (input.fileSize && input.fileSize > MAX_AGREEMENT_PDF_BYTES) {
    return {
      success: false,
      error: 'PDF file exceeds the 10 MB upload limit.',
    };
  }

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'uploadPartnerDocument',
        vendor_id: input.vendorId,
        vendor_name: input.vendorName,
        vendor: input.vendor,
        doc_id: input.docId || `DOC-AGR-${Date.now()}`,
        doc_number: input.docNumber,
        title: 'Partner Agreement',
        category: 'business',
        file_name: input.fileName,
        mime_type: input.mimeType || 'application/pdf',
        base64_data: input.base64Data,
        file_size: input.fileSize,
        folder_id: (input.folderId || DEFAULT_DRIVE_FOLDER_ID).trim() || undefined,
      }),
    });

    const rawText = await response.text();
    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status}: ${rawText.slice(0, 180)}`,
      };
    }

    let data: any = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        success: false,
        error:
          'Google Apps Script returned an unexpected response (non-JSON). Please redeploy the Web App with Drive permissions and "Who has access: Anyone".',
      };
    }
    if (!data?.success) {
      return {
        success: false,
        error: data?.error || 'Google Drive upload was rejected by server.',
      };
    }

    const resolvedUrl =
      data.fileUrl ||
      data.driveUrl ||
      data.document?.fileUrl ||
      data.document?.driveUrl;

    return {
      success: true,
      vendorId: data.vendor_id || input.vendorId,
      fileUrl: resolvedUrl,
      driveFileId: data.driveFileId || data.document?.driveFileId,
      driveUrl: resolvedUrl,
      driveFolderUrl: data.driveFolderUrl || data.document?.driveFolderUrl,
      folderName: data.folderName,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while uploading PDF to Google Drive.',
    };
  }
}

export interface UploadOrderInventoryPdfInput {
  orderRef?: string;
  bookingId?: string;
  customerName?: string;
  fileName: string;
  mimeType?: string;
  base64Data: string;
  fileSize?: number;
  folderId?: string;
}

export interface UploadOrderInventoryPdfResult {
  success: boolean;
  fileName?: string;
  fileUrl?: string;
  driveFileId?: string;
  driveUrl?: string;
  driveFolderUrl?: string;
  fileSize?: number;
  error?: string;
}

/**
 * Uploads an Order Inventory List PDF (Base64 encoded) to Google Drive
 * via the Google Apps Script Web App backend (`uploadOrderInventoryPdf` action).
 */
export async function uploadOrderInventoryPdfToDrive(
  input: UploadOrderInventoryPdfInput,
  customApiUrl?: string
): Promise<UploadOrderInventoryPdfResult> {
  const targetUrl = (customApiUrl || DEFAULT_API_URL).trim();
  if (!targetUrl) {
    return {
      success: false,
      error:
        'Google Apps Script API URL is not configured. Please set the API URL in Masters/Settings.',
    };
  }

  if (!input.base64Data) {
    return {
      success: false,
      error: 'PDF file data could not be read. Please re-select the PDF.',
    };
  }

  if (input.fileSize && input.fileSize > MAX_AGREEMENT_PDF_BYTES) {
    return {
      success: false,
      error: 'PDF file exceeds the 10 MB upload limit.',
    };
  }

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'uploadOrderInventoryPdf',
        order_ref: input.orderRef,
        booking_id: input.bookingId,
        customer_name: input.customerName,
        file_name: input.fileName,
        mime_type: input.mimeType || 'application/pdf',
        base64_data: input.base64Data,
        file_size: input.fileSize,
        folder_id: (input.folderId || DEFAULT_DRIVE_FOLDER_ID).trim() || undefined,
      }),
    });

    const rawText = await response.text();
    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status}: ${rawText.slice(0, 180)}`,
      };
    }

    let data: any = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        success: false,
        error:
          'Google Apps Script returned an unexpected response (non-JSON). Please redeploy the Web App with Drive permissions and "Who has access: Anyone".',
      };
    }
    if (!data?.success) {
      return {
        success: false,
        error: data?.error || 'Google Drive upload was rejected by server.',
      };
    }

    const resolvedUrl = data.fileUrl || data.driveUrl;
    return {
      success: true,
      fileName: data.fileName || input.fileName,
      fileUrl: resolvedUrl,
      driveFileId: data.driveFileId,
      driveUrl: resolvedUrl,
      driveFolderUrl: data.driveFolderUrl,
      fileSize: data.fileSize ?? input.fileSize,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while uploading inventory PDF to Google Drive.',
    };
  }
}
