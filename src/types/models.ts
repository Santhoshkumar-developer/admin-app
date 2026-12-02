export type OrderStatus =
  | 'Available'
  | 'Unassigned'
  | 'Upcoming'
  | 'Completed'
  | 'Cancelled';

export type AdminRole =
  | 'Super Admin'
  | 'Admin'
  | 'Dispatch Manager'
  | 'Finance Admin';

export interface SoftDeletable {
  is_deleted?: boolean;
  deleted_at?: string;
  deleted_by?: string;
}

export type VendorTier = 'Bronze Vendor' | 'Silver Vendor' | 'Gold Vendor';

export type PartnerBusinessType =
  | 'Sole Proprietorship'
  | 'Partnership'
  | 'Private Limited'
  | 'LLP'
  | 'Individual';

export type OnboardingStatus =
  | 'Draft'
  | 'Pending Verification'
  | 'Correction Requested'
  | 'Approved'
  | 'Rejected';

export type PartnerDocumentCategory = 'identity' | 'business' | 'vehicle';

export type DocumentVerificationStatus = 'Pending' | 'Verified' | 'Correction Needed';

export type AgreementStatus =
  | 'Not Uploaded'
  | 'Pending Review'
  | 'Verified'
  | 'Correction Needed';

export interface VendorServiceCoverage {
  intra_city_enabled: boolean;
  intra_city_cities: string[];
  intra_city_radius_km?: number;
  inter_city_enabled: boolean;
  inter_city_pickup_cities: string[];
  inter_city_delivery_cities: string[];
  inter_city_pan_india_delivery?: boolean;
}

export interface PartnerDocument {
  id: string;
  category: PartnerDocumentCategory;
  title: string;
  docNumber: string;
  fileName: string;
  status: DocumentVerificationStatus;
  uploadedAt: string;
  remarks?: string;
  fileUrl?: string;
  driveFileId?: string;
  driveUrl?: string;
  driveFolderUrl?: string;
  mimeType?: string;
  fileSize?: number;
}

export interface AdminUser {
  admin_id: string;
  email: string;
  mobile: string;
  name: string;
  role: AdminRole;
  active: boolean;
  created_at: string;
}

export interface VendorProfile {
  vendor_id: string;
  mobile: string;
  name: string;
  legal_name: string;
  trade_name: string;
  active: boolean;
  tier: string;
  wallet_balance: number;
  security_deposit_required: number;
  security_deposit_paid: number;
  support_phone: string;
  last_otp?: string;
  refresh_token?: string;
  token_expires_at?: string;

  // Enhanced Onboarding, Coverage, Agreement & Login Access Fields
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
  agreement_url?: string;
  agreement_ref?: string;
  agreement_file_name?: string;
  agreement_status?: AgreementStatus;
  agreement_uploaded_at?: string;
  onboarding_status?: OnboardingStatus;
  admin_notes?: string;
  correction_remarks?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  is_activated?: boolean;
  login_disabled_reason?: string;
  last_login_at?: string;
  login_updated_by?: string;
  login_updated_at?: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  issuedAt: number;
  expiresAt: number; // issuedAt + 24 hours (86,400,000 ms)
}

export interface WalletTransaction {
  txn_id: string;
  vendor_id: string;
  title: string;
  reason_code: string;
  booking_ref: string;
  created_at: string;
  closing_balance: number;
  amount: number;
  type: 'Debited' | 'Credited';
}

export type OrderType = 'Transport' | 'PackersAndMovers';

export interface ContactPerson {
  name: string;
  mobile: string;
}

export interface MaterialToTake {
  item_id?: string;
  material: string;
  quantity: string;
}

export type CustomerType =
  | 'Individual'
  | 'Corporate'
  | 'Broker'
  | 'Relocation Partner';

export interface CustomerMaster extends SoftDeletable {
  customer_id: string;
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
  active: boolean;
  notes?: string;
  created_at: string;
}

export interface InventoryItem extends SoftDeletable {
  item_id: string;
  name: string;
  volume_cft: number;
  active: boolean;
  updated_at: string;
}

export interface VehicleMaster extends SoftDeletable {
  vehicle_id: string;
  name: string;
  capacity_cft: number;
  rate_per_km: number;
  active: boolean;
  updated_at: string;
}

export interface CityStateMaster extends SoftDeletable {
  city_id: string;
  city: string;
  state: string;
  active: boolean;
  updated_at: string;
}

export interface Order {
  booking_id: string;
  vendor_id: string;
  status: OrderStatus;
  trip_datetime: string;
  package_name: string;
  service_category: string;
  distance_km: number;
  is_long_distance: boolean;
  vendor_payout: number;
  quoted_amount: number;
  amount_to_collect: number;
  supervisor_name: string | null;
  pickup_address: string;
  pickup_meta: string; // e.g., "1 | Lift Absent | 50 Meters"
  drop_address: string;
  drop_meta: string;   // e.g., "4 | Lift Absent | 50 Meters"
  has_modification: boolean;

  // Dedicated Order Types & Enhanced Fields (Screenshots 1 & 2)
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
  cancellation_reason?: string;
}

export interface ModifiedItemEntry {
  item: string;
  previousQty: number;
  updatedQty: number;
  changeType: string;
}

export interface ModifiedLocationEntry {
  field: string;
  previous: string;
  updated: string;
}

export interface ModifiedAddOnEntry {
  name: string;
  previous: string;
  updated: string;
  status: string;
}

export interface ModifiedShiftingTimeEntry {
  field: string;
  previous: string;
  updated: string;
}

export interface OrderModification {
  booking_id: string;
  items: ModifiedItemEntry[];
  locations: ModifiedLocationEntry[];
  addons: ModifiedAddOnEntry[];
  shiftingTime: ModifiedShiftingTimeEntry[];
}
