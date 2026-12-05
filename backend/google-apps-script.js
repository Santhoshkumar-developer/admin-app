/**
 * ============================================================================
 * PACKERSOLUTIONS ADMIN & PARTNER PORTAL - GOOGLE SHEETS BACKEND API
 * ============================================================================
 * Supports:
 * 1. PackerSolutions Admin App (`e:\admin-app`):
 *    - 5-Stage Partner Onboarding & Lifecycle Workflow (Business Details,
 *      Documents, Admin Verification, Admin Approval, Partner Activation)
 *    - Full CRUD for Orders, OrderModifications, Masters,
 *      and Users with Roles (`Admins`).
 * 2. PackerSolutions Partner App (`e:\vendor-app`):
 *    - 10-Digit Mobile + 4-Digit Auto-OTP verification against `Vendors` tab.
 *    - Real-time orders & modifications sync.
 *
 * How to deploy to Google Apps Script:
 * 1. Open your Google Spreadsheet (or create a new one at https://sheets.new).
 * 2. Go to Extensions -> Apps Script.
 * 3. Replace all code in `Code.gs` with the contents of this file.
 * 4. In the toolbar function dropdown, select `setupPackerSolutionsDatabase` and click Run.
 *    (If you have an existing sheet with data, you can run `upgradeVendorsSchema` to safely
 *    append new onboarding columns without disturbing existing rows).
 * 5. Click Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Copy the Web App URL into the Admin App & Partner App settings (or `.env`).
 * ============================================================================
 */

const SHEET_ADMINS = 'Admins';
const SHEET_VENDORS = 'Vendors';
const SHEET_ORDERS = 'Orders';
const SHEET_MODIFICATIONS = 'OrderModifications';
const SHEET_CUSTOMERS = 'Customers';
const SHEET_VEHICLES = 'Vehicles';
const SHEET_CITY_STATES = 'CityStates';
const SHEET_ADDONS = 'AddOns';
const SHEET_ACCOUNT_SETTINGS = 'AccountSettings';

/**
 * Google Drive Folder configuration for Partner Agreement PDF uploads.
 * Leave DRIVE_PARTNER_AGREEMENTS_FOLDER_ID empty to auto-create/use a folder named
 * DRIVE_PARTNER_AGREEMENTS_FOLDER_NAME in your Google Drive root, or paste a specific
 * Google Drive Folder ID here.
 */
const DRIVE_PARTNER_AGREEMENTS_FOLDER_ID = '';
const DRIVE_PARTNER_AGREEMENTS_FOLDER_NAME = 'PackerSolutions Partner Agreements';

function getOrCreatePartnerAgreementsFolder(customFolderId) {
  const folderId = String(customFolderId || DRIVE_PARTNER_AGREEMENTS_FOLDER_ID || '').trim();
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {
      // Fallback to named folder if ID is invalid or inaccessible
    }
  }
  const folders = DriveApp.getFoldersByName(DRIVE_PARTNER_AGREEMENTS_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(DRIVE_PARTNER_AGREEMENTS_FOLDER_NAME);
}

/**
 * Google Drive Folder configuration for Order Inventory List PDF uploads.
 * Leave DRIVE_ORDER_INVENTORY_FOLDER_ID empty to auto-create/use a folder named
 * DRIVE_ORDER_INVENTORY_FOLDER_NAME in your Google Drive root, or paste a specific
 * Google Drive Folder ID here.
 */
const DRIVE_ORDER_INVENTORY_FOLDER_ID = '';
const DRIVE_ORDER_INVENTORY_FOLDER_NAME = 'PackerSolutions Order Inventories';

function getOrCreateOrderInventoryFolder(customFolderId) {
  const folderId = String(customFolderId || DRIVE_ORDER_INVENTORY_FOLDER_ID || '').trim();
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {
      // Fallback to named folder if ID is invalid or inaccessible
    }
  }
  const folders = DriveApp.getFoldersByName(DRIVE_ORDER_INVENTORY_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(DRIVE_ORDER_INVENTORY_FOLDER_NAME);
}

const VEHICLE_HEADERS = [
  'vehicle_id',
  'name',
  'capacity_cft',
  'rate_per_km',
  'active',
  'updated_at',
  'is_deleted',
  'deleted_at',
  'deleted_by',
];

const CITY_STATE_HEADERS = [
  'city_id',
  'city',
  'state',
  'active',
  'updated_at',
  'is_deleted',
  'deleted_at',
  'deleted_by',
];

const ADDON_HEADERS = [
  'addon_id',
  'title',
  'active',
  'updated_at',
  'is_deleted',
  'deleted_at',
  'deleted_by',
];

const DEFAULT_CITY_STATES = [
  // Tamil Nadu
  ['Coimbatore', 'Tamil Nadu'],
  ['Chennai', 'Tamil Nadu'],
  ['Madurai', 'Tamil Nadu'],
  ['Trichy', 'Tamil Nadu'],
  ['Salem', 'Tamil Nadu'],
  ['Tiruppur', 'Tamil Nadu'],
  ['Erode', 'Tamil Nadu'],
  ['Namakkal', 'Tamil Nadu'],
  ['Karur', 'Tamil Nadu'],
  ['Pollachi', 'Tamil Nadu'],
  ['Vellore', 'Tamil Nadu'],
  ['Hosur', 'Tamil Nadu'],
  ['Tirunelveli', 'Tamil Nadu'],
  ['Thoothukudi', 'Tamil Nadu'],
  ['Thanjavur', 'Tamil Nadu'],
  ['Dindigul', 'Tamil Nadu'],
  ['Nagercoil', 'Tamil Nadu'],
  ['Kanchipuram', 'Tamil Nadu'],
  ['Cuddalore', 'Tamil Nadu'],
  ['Kumbakonam', 'Tamil Nadu'],
  ['Sivakasi', 'Tamil Nadu'],
  ['Virudhunagar', 'Tamil Nadu'],
  ['Krishnagiri', 'Tamil Nadu'],
  ['Dharmapuri', 'Tamil Nadu'],
  ['Villupuram', 'Tamil Nadu'],
  ['Pudukkottai', 'Tamil Nadu'],
  ['Ooty', 'Tamil Nadu'],
  ['Karaikudi', 'Tamil Nadu'],
  // Karnataka
  ['Bengaluru', 'Karnataka'],
  ['Mysuru', 'Karnataka'],
  ['Mangaluru', 'Karnataka'],
  ['Hubballi-Dharwad', 'Karnataka'],
  ['Belagavi', 'Karnataka'],
  ['Kalaburagi', 'Karnataka'],
  ['Davanagere', 'Karnataka'],
  ['Ballari', 'Karnataka'],
  ['Shivamogga', 'Karnataka'],
  ['Tumakuru', 'Karnataka'],
  ['Udupi', 'Karnataka'],
  // Kerala
  ['Kochi', 'Kerala'],
  ['Thiruvananthapuram', 'Kerala'],
  ['Kozhikode', 'Kerala'],
  ['Thrissur', 'Kerala'],
  ['Kollam', 'Kerala'],
  ['Kannur', 'Kerala'],
  ['Palakkad', 'Kerala'],
  ['Alappuzha', 'Kerala'],
  ['Kottayam', 'Kerala'],
  ['Malappuram', 'Kerala'],
  // Telangana
  ['Hyderabad', 'Telangana'],
  ['Secunderabad', 'Telangana'],
  ['Warangal', 'Telangana'],
  ['Nizamabad', 'Telangana'],
  ['Karimnagar', 'Telangana'],
  ['Khammam', 'Telangana'],
  // Andhra Pradesh
  ['Visakhapatnam', 'Andhra Pradesh'],
  ['Vijayawada', 'Andhra Pradesh'],
  ['Guntur', 'Andhra Pradesh'],
  ['Tirupati', 'Andhra Pradesh'],
  ['Nellore', 'Andhra Pradesh'],
  ['Rajahmundry', 'Andhra Pradesh'],
  ['Kakinada', 'Andhra Pradesh'],
  ['Kurnool', 'Andhra Pradesh'],
  ['Anantapur', 'Andhra Pradesh'],
  ['Kadapa', 'Andhra Pradesh'],
  // Puducherry
  ['Puducherry', 'Puducherry'],
  // Maharashtra
  ['Mumbai', 'Maharashtra'],
  ['Pune', 'Maharashtra'],
  ['Nagpur', 'Maharashtra'],
  ['Nashik', 'Maharashtra'],
  ['Thane', 'Maharashtra'],
  ['Navi Mumbai', 'Maharashtra'],
  ['Aurangabad', 'Maharashtra'],
  ['Solapur', 'Maharashtra'],
  ['Kolhapur', 'Maharashtra'],
  ['Amravati', 'Maharashtra'],
  ['Sangli', 'Maharashtra'],
  // Delhi
  ['New Delhi', 'Delhi'],
  ['Delhi NCR', 'Delhi'],
  // Haryana
  ['Gurugram', 'Haryana'],
  ['Faridabad', 'Haryana'],
  ['Panipat', 'Haryana'],
  ['Ambala', 'Haryana'],
  ['Karnal', 'Haryana'],
  ['Hisar', 'Haryana'],
  ['Rohtak', 'Haryana'],
  // Uttar Pradesh
  ['Noida', 'Uttar Pradesh'],
  ['Ghaziabad', 'Uttar Pradesh'],
  ['Lucknow', 'Uttar Pradesh'],
  ['Kanpur', 'Uttar Pradesh'],
  ['Agra', 'Uttar Pradesh'],
  ['Varanasi', 'Uttar Pradesh'],
  ['Prayagraj', 'Uttar Pradesh'],
  ['Meerut', 'Uttar Pradesh'],
  ['Bareilly', 'Uttar Pradesh'],
  ['Aligarh', 'Uttar Pradesh'],
  ['Moradabad', 'Uttar Pradesh'],
  ['Gorakhpur', 'Uttar Pradesh'],
  // Gujarat
  ['Ahmedabad', 'Gujarat'],
  ['Surat', 'Gujarat'],
  ['Vadodara', 'Gujarat'],
  ['Rajkot', 'Gujarat'],
  ['Bhavnagar', 'Gujarat'],
  ['Jamnagar', 'Gujarat'],
  ['Gandhinagar', 'Gujarat'],
  ['Vapi', 'Gujarat'],
  ['Ankleshwar', 'Gujarat'],
  ['Bharuch', 'Gujarat'],
  // Rajasthan
  ['Jaipur', 'Rajasthan'],
  ['Jodhpur', 'Rajasthan'],
  ['Udaipur', 'Rajasthan'],
  ['Kota', 'Rajasthan'],
  ['Ajmer', 'Rajasthan'],
  ['Bikaner', 'Rajasthan'],
  ['Alwar', 'Rajasthan'],
  ['Bhilwara', 'Rajasthan'],
  // West Bengal
  ['Kolkata', 'West Bengal'],
  ['Howrah', 'West Bengal'],
  ['Siliguri', 'West Bengal'],
  ['Durgapur', 'West Bengal'],
  ['Asansol', 'West Bengal'],
  // Madhya Pradesh
  ['Indore', 'Madhya Pradesh'],
  ['Bhopal', 'Madhya Pradesh'],
  ['Jabalpur', 'Madhya Pradesh'],
  ['Gwalior', 'Madhya Pradesh'],
  ['Ujjain', 'Madhya Pradesh'],
  // Punjab & Chandigarh
  ['Ludhiana', 'Punjab'],
  ['Amritsar', 'Punjab'],
  ['Jalandhar', 'Punjab'],
  ['Patiala', 'Punjab'],
  ['Bathinda', 'Punjab'],
  ['Mohali', 'Punjab'],
  ['Chandigarh', 'Chandigarh'],
  // Bihar
  ['Patna', 'Bihar'],
  ['Gaya', 'Bihar'],
  ['Bhagalpur', 'Bihar'],
  ['Muzaffarpur', 'Bihar'],
  // Odisha
  ['Bhubaneswar', 'Odisha'],
  ['Cuttack', 'Odisha'],
  ['Rourkela', 'Odisha'],
  ['Puri', 'Odisha'],
  ['Sambalpur', 'Odisha'],
  // Jharkhand
  ['Ranchi', 'Jharkhand'],
  ['Jamshedpur', 'Jharkhand'],
  ['Dhanbad', 'Jharkhand'],
  ['Bokaro', 'Jharkhand'],
  // Chhattisgarh
  ['Raipur', 'Chhattisgarh'],
  ['Bhilai', 'Chhattisgarh'],
  ['Bilaspur', 'Chhattisgarh'],
  // Assam & North-East
  ['Guwahati', 'Assam'],
  ['Silchar', 'Assam'],
  ['Dibrugarh', 'Assam'],
  ['Agartala', 'Tripura'],
  ['Shillong', 'Meghalaya'],
  ['Imphal', 'Manipur'],
  ['Dimapur', 'Nagaland'],
  ['Kohima', 'Nagaland'],
  ['Aizawl', 'Mizoram'],
  ['Itanagar', 'Arunachal Pradesh'],
  ['Gangtok', 'Sikkim'],
  // Uttarakhand & Himachal Pradesh
  ['Dehradun', 'Uttarakhand'],
  ['Haridwar', 'Uttarakhand'],
  ['Roorkee', 'Uttarakhand'],
  ['Haldwani', 'Uttarakhand'],
  ['Rudrapur', 'Uttarakhand'],
  ['Shimla', 'Himachal Pradesh'],
  ['Baddi', 'Himachal Pradesh'],
  ['Dharamshala', 'Himachal Pradesh'],
  // Goa
  ['Panaji', 'Goa'],
  ['Margao', 'Goa'],
  ['Vasco da Gama', 'Goa'],
  // Jammu & Kashmir, Ladakh & Island/Coastal UTs
  ['Srinagar', 'Jammu and Kashmir'],
  ['Jammu', 'Jammu and Kashmir'],
  ['Leh', 'Ladakh'],
  ['Port Blair', 'Andaman and Nicobar Islands'],
  ['Silvassa', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['Daman', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['Kavaratti', 'Lakshadweep'],
];

const ACCOUNT_SETTINGS_HEADERS = [
  'setting_key',
  'business_name',
  'logo_label',
  'address',
  'gstin',
  'booking_alerts',
  'partner_alerts',
  'delivery_alerts',
  'updated_at',
];

const ORDER_HEADERS = [
  'booking_id',
  'vendor_id',
  'status',
  'trip_datetime',
  'package_name',
  'service_category',
  'distance_km',
  'is_long_distance',
  'vendor_payout',
  'quoted_amount',
  'amount_to_collect',
  'supervisor_name',
  'pickup_address',
  'pickup_meta',
  'drop_address',
  'drop_meta',
  'has_modification',
  'order_type',
  'order_id',
  'customer_id',
  'customer_name',
  'customer_mobile',
  'shifting_date',
  'delivery_date',
  'total_volume_cft',
  'vehicle_type',
  'vehicle_number',
  'loading_contact_json',
  'unloading_contact_json',
  'rate_per_km',
  'transport_charges',
  'survey_file_name',
  'inventory_pdf_url',
  'inventory_pdf_drive_id',
  'inventory_pdf_folder_url',
  'inventory_pdf_size',
  'materials_to_take_json',
  'packing_type',
  'addon_services_json',
  'packing_charges',
  'addon_charges',
  'material_charges',
  'total_vendor_charges',
  'cancellation_reason',
  'order_status',
  'assignment_status',
  'pickup_area',
  'drop_area',
  'additional_instructions',
  'offered_at',
  'accepted_at',
  'rejected_at',
  'rejection_reason',
  'admin_reviewed_at',
  'expires_at',
  'reoffered',
];

const CUSTOMER_HEADERS = [
  'customer_id',
  'name',
  'mobile',
  'email',
  'customer_type',
  'company_name',
  'gst_number',
  'address',
  'city',
  'state',
  'pincode',
  'active',
  'notes',
  'created_at',
  'is_deleted',
  'deleted_at',
  'deleted_by',
];

const VENDOR_HEADERS = [
  'vendor_id',
  'mobile',
  'name',
  'legal_name',
  'trade_name',
  'active',
  'tier',
  'security_deposit_required',
  'security_deposit_paid',
  'support_phone',
  'last_otp',
  'refresh_token',
  'token_expires_at',
  'owner_name',
  'business_type',
  'registered_address',
  'operating_locations',
  'vehicle_types',
  'crew_capacity',
  'service_types',
  'documents_json',
  'agreement_url',
  'onboarding_status',
  'admin_notes',
  'correction_remarks',
  'reviewed_by',
  'reviewed_at',
  'is_activated',
  'email',
  'alternate_mobile',
  'gst_number',
  'base_city',
  'state',
  'pincode',
  'service_coverage_json',
  'intra_city_cities',
  'inter_city_pickup_cities',
  'inter_city_delivery_cities',
  'agreement_ref',
  'agreement_status',
  'agreement_uploaded_at',
  'login_disabled_reason',
  'last_login_at',
  'login_updated_by',
  'login_updated_at',
];

function isTruthySheetBool(val) {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === 'true' || clean === 'yes' || clean === 'y' || clean === '1';
  }
  return false;
}

function checkVendorLoginEligibility(headers, row) {
  const activeIdx = headers.indexOf('active');
  const statusIdx = headers.indexOf('onboarding_status');
  const reasonIdx = headers.indexOf('login_disabled_reason');
  const correctionIdx = headers.indexOf('correction_remarks');
  const notesIdx = headers.indexOf('admin_notes');

  const isActive = activeIdx !== -1 ? isTruthySheetBool(row[activeIdx]) : false;
  const status = statusIdx !== -1 ? String(row[statusIdx] || '').trim() : '';
  const disabledReason = reasonIdx !== -1 ? String(row[reasonIdx] || '').trim() : '';
  const correctionRemarks = correctionIdx !== -1 ? String(row[correctionIdx] || '').trim() : '';
  const adminNotes = notesIdx !== -1 ? String(row[notesIdx] || '').trim() : '';

  if (status === 'Pending Verification') {
    return {
      allowed: false,
      error: 'Your onboarding application is pending Admin verification. Login access will be enabled once approved.',
    };
  }
  if (status === 'Correction Requested') {
    return {
      allowed: false,
      error: 'Onboarding corrections required: ' + (correctionRemarks || 'Please contact Admin to update your details.'),
    };
  }
  if (status === 'Rejected') {
    return {
      allowed: false,
      error: 'Onboarding application was rejected.' + (adminNotes ? ' Reason: ' + adminNotes : ''),
    };
  }
  if (!isActive) {
    return {
      allowed: false,
      error: disabledReason
        ? 'Your Vendor App login is suspended: ' + disabledReason
        : 'Your Vendor App login access is currently locked by Admin. Please contact support.',
    };
  }
  return { allowed: true };
}

/**
 * 1-Click Database Initializer & Migration Tool.
 * Creates/upgrades all required sheet tabs with headers only (no sample data).
 */
function setupPackerSolutionsDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Admins Sheet
  getOrCreateSheet(ss, SHEET_ADMINS, [
    'admin_id',
    'email',
    'mobile',
    'name',
    'role',
    'active',
    'created_at',
  ]);

  // 2. Vendors Sheet
  getOrCreateSheet(ss, SHEET_VENDORS, VENDOR_HEADERS);
  upgradeVendorsSchema(ss);

  // 3. Orders Sheet
  getOrCreateSheet(ss, SHEET_ORDERS, ORDER_HEADERS);
  upgradeOrdersSchema(ss);

  // 4. OrderModifications Sheet
  getOrCreateSheet(ss, SHEET_MODIFICATIONS, [
    'booking_id',
    'items_json',
    'locations_json',
    'addons_json',
    'shifting_time_json',
  ]);

  // 5. Masters & AccountSettings Sheets
  getOrCreateSheet(ss, SHEET_CUSTOMERS, CUSTOMER_HEADERS);
  getOrCreateSheet(ss, SHEET_VEHICLES, VEHICLE_HEADERS);
  ensureCityStatesSheet(ss, true);
  ensureAddOnsSheet(ss);
  upgradeMastersSchema(ss);
  getOrCreateSheet(ss, SHEET_ACCOUNT_SETTINGS, ACCOUNT_SETTINGS_HEADERS);
}

/**
 * Safely adds any missing booking columns to an existing Orders sheet
 * without overwriting or deleting any existing records.
 */
function upgradeOrdersSchema(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_ORDERS);
  if (!sheet) return;

  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return;
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  ORDER_HEADERS.forEach(col => {
    if (currentHeaders.indexOf(col) === -1) {
      const newColIdx = sheet.getLastColumn() + 1;
      sheet.getRange(1, newColIdx).setValue(col).setFontWeight('bold');
    }
  });
}

/**
 * Safely adds any missing onboarding & lifecycle columns to an existing Vendors sheet
 * without overwriting or deleting any existing records.
 */
function upgradeVendorsSchema(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(SHEET_VENDORS);
  if (!sheet) return;

  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return;
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  VENDOR_HEADERS.forEach(col => {
    if (currentHeaders.indexOf(col) === -1) {
      const newColIdx = sheet.getLastColumn() + 1;
      sheet.getRange(1, newColIdx).setValue(col).setFontWeight('bold');
    }
  });
}

function upgradeSheetColumns(ss, sheetName, expectedHeaders) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) return;
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return;
  const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  expectedHeaders.forEach(col => {
    if (currentHeaders.indexOf(col) === -1) {
      const newColIdx = sheet.getLastColumn() + 1;
      sheet.getRange(1, newColIdx).setValue(col).setFontWeight('bold');
    }
  });
}

/**
 * Safely appends soft-delete columns (`is_deleted`, `deleted_at`, `deleted_by`)
 * to existing Customers, Vehicles, CityStates, and AddOns Master sheets.
 */
function upgradeMastersSchema(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  upgradeSheetColumns(spreadsheet, SHEET_CUSTOMERS, CUSTOMER_HEADERS);
  upgradeSheetColumns(spreadsheet, SHEET_VEHICLES, VEHICLE_HEADERS);
  upgradeSheetColumns(spreadsheet, SHEET_CITY_STATES, CITY_STATE_HEADERS);
  upgradeSheetColumns(spreadsheet, SHEET_ADDONS, ADDON_HEADERS);
}

function setMasterSoftDeleteState(ss, sheetName, expectedHeaders, idColumnName, idValue, isDeleted, deletedAt, deletedBy) {
  upgradeSheetColumns(ss, sheetName, expectedHeaders);
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return false;
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return false;
  const headers = data[0];
  const idIdx = Math.max(0, headers.indexOf(idColumnName));
  const isDeletedIdx = headers.indexOf('is_deleted');
  const deletedAtIdx = headers.indexOf('deleted_at');
  const deletedByIdx = headers.indexOf('deleted_by');
  const updatedAtIdx = headers.indexOf('updated_at');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIdx]).trim() === String(idValue).trim()) {
      const rowNum = i + 1;
      if (isDeletedIdx !== -1) {
        sheet.getRange(rowNum, isDeletedIdx + 1).setValue(Boolean(isDeleted));
      }
      if (deletedAtIdx !== -1) {
        sheet.getRange(rowNum, deletedAtIdx + 1).setValue(isDeleted ? (deletedAt || new Date().toISOString()) : '');
      }
      if (deletedByIdx !== -1) {
        sheet.getRange(rowNum, deletedByIdx + 1).setValue(isDeleted ? (deletedBy || 'Admin') : '');
      }
      if (updatedAtIdx !== -1) {
        sheet.getRange(rowNum, updatedAtIdx + 1).setValue(new Date().toISOString());
      }
      return true;
    }
  }
  return false;
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

/**
 * Ensures the separate `CityStates` Master sheet exists.
 */
function ensureCityStatesSheet(ss, seedIfEmpty) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(SHEET_CITY_STATES);
  let wasCreated = false;
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_CITY_STATES);
    sheet.appendRow(CITY_STATE_HEADERS);
    sheet.getRange(1, 1, 1, CITY_STATE_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    wasCreated = true;
  }

  if ((wasCreated || seedIfEmpty) && sheet.getLastRow() === 1) {
    const nowIso = new Date().toISOString();
    const rows = DEFAULT_CITY_STATES.map(function (pair, idx) {
      const num = String(idx + 1).padStart(3, '0');
      return ['CTY' + num, pair[0], pair[1], true, nowIso, false, '', ''];
    });
    if (rows.length > 0) {
      sheet.getRange(2, 1, rows.length, CITY_STATE_HEADERS.length).setValues(rows);
    }
  }
  return sheet;
}

function ensureAddOnsSheet(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  return getOrCreateSheet(spreadsheet, SHEET_ADDONS, ADDON_HEADERS);
}

function sheetToObjects(sheetName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'allData';
  const rawMobile = (e && e.parameter && e.parameter.mobile) ? String(e.parameter.mobile).replace(/\D/g, '') : '';
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  try {
    upgradeVendorsSchema(ss);
    upgradeOrdersSchema(ss);
    ensureCityStatesSheet(ss, false);
    ensureAddOnsSheet(ss);
    upgradeMastersSchema(ss);
  } catch (syncErr) {}

  const admins = sheetToObjects(SHEET_ADMINS);
  const vendors = sheetToObjects(SHEET_VENDORS);
  const vendor = rawMobile
    ? (vendors.find(v => String(v.mobile || '').replace(/\D/g, '') === rawMobile) || null)
    : (vendors[0] || null);

  if (action === 'allData') {
    const orders = sheetToObjects(SHEET_ORDERS);
    const modifications = sheetToObjects(SHEET_MODIFICATIONS);
    const customers = sheetToObjects(SHEET_CUSTOMERS);
    const vehicles = sheetToObjects(SHEET_VEHICLES);
    const cityStates = sheetToObjects(SHEET_CITY_STATES);
    const addons = sheetToObjects(SHEET_ADDONS);
    const accountSettingsRows = sheetToObjects(SHEET_ACCOUNT_SETTINGS);

    return jsonResponse({
      success: true,
      admins: admins,
      vendors: vendors,
      vendor: vendor,
      orders: orders,
      modifications: modifications,
      customers: customers,
      vehicles: vehicles,
      cityStates: cityStates,
      addons: addons,
      accountSettings: accountSettingsRows[0] || null,
      syncedAt: new Date().toISOString(),
    });
  }

  return jsonResponse({ success: true, vendor: vendor, vendors: vendors, admins: admins });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

    // -------------------------------------------------------------
    // ACTION: requestOtp (Partner App 10-Digit Mobile OTP Generation)
    // -------------------------------------------------------------
    if (action === 'requestOtp') {
      upgradeVendorsSchema(ss);
      const cleanMobile = String(body.mobile || '').replace(/\D/g, '');
      if (cleanMobile.length !== 10) {
        return jsonResponse({ success: false, error: 'Please enter a valid 10-digit registered mobile number.' });
      }
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      if (!sheet) {
        return jsonResponse({ success: false, error: 'Vendors sheet not initialized.' });
      }
      const data = sheet.getDataRange().getValues();
      const headers = data[0];
      const mobileIdx = headers.indexOf('mobile');
      const otpIdx = headers.indexOf('last_otp');

      for (let i = 1; i < data.length; i++) {
        const rowMobile = String(data[i][mobileIdx] || '').replace(/\D/g, '');
        if (rowMobile === cleanMobile) {
          const eligibility = checkVendorLoginEligibility(headers, data[i]);
          if (!eligibility.allowed) {
            return jsonResponse({ success: false, error: eligibility.error });
          }
          const generatedOtp = String(Math.floor(1000 + Math.random() * 9000));
          if (otpIdx !== -1) {
            sheet.getRange(i + 1, otpIdx + 1).setValue(generatedOtp);
          }
          return jsonResponse({
            success: true,
            otp: generatedOtp,
            message: 'OTP sent via Google Sheet Auth Service for +91 ' + cleanMobile,
          });
        }
      }
      return jsonResponse({
        success: false,
        error: 'Mobile number +91 ' + cleanMobile + ' is not registered as a partner.',
      });
    }

    // -------------------------------------------------------------
    // ACTION: verifyOtp (Partner App OTP Verification & 24h Session)
    // -------------------------------------------------------------
    if (action === 'verifyOtp') {
      upgradeVendorsSchema(ss);
      const cleanMobile = String(body.mobile || '').replace(/\D/g, '');
      const submittedOtp = String(body.otp || '').trim();
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      if (!sheet) {
        return jsonResponse({ success: false, error: 'Vendors sheet not initialized.' });
      }
      const data = sheet.getDataRange().getValues();
      const headers = data[0];
      const mobileIdx = headers.indexOf('mobile');
      const otpIdx = headers.indexOf('last_otp');
      const tokenIdx = headers.indexOf('refresh_token');
      const expiryIdx = headers.indexOf('token_expires_at');
      const lastLoginIdx = headers.indexOf('last_login_at');

      for (let i = 1; i < data.length; i++) {
        const rowMobile = String(data[i][mobileIdx] || '').replace(/\D/g, '');
        if (rowMobile === cleanMobile) {
          const eligibility = checkVendorLoginEligibility(headers, data[i]);
          if (!eligibility.allowed) {
            return jsonResponse({ success: false, error: eligibility.error });
          }

          const savedOtp = otpIdx !== -1 ? String(data[i][otpIdx] || '').trim() : '';
          if (!submittedOtp || submittedOtp.length !== 4 || (savedOtp && savedOtp !== submittedOtp)) {
            return jsonResponse({ success: false, error: 'Invalid 4-digit OTP. Please try again.' });
          }

          const now = Date.now();
          const nowIso = new Date(now).toISOString();
          const expiresAt = now + SESSION_DURATION_MS;
          const accessToken = 'at_ps_' + now + '_' + Utilities.getUuid().slice(0, 8);
          const refreshToken = 'rt_ps_' + now + '_' + Utilities.getUuid().slice(0, 12);

          if (tokenIdx !== -1) {
            sheet.getRange(i + 1, tokenIdx + 1).setValue(refreshToken);
          }
          if (expiryIdx !== -1) {
            sheet.getRange(i + 1, expiryIdx + 1).setValue(new Date(expiresAt).toISOString());
          }
          if (lastLoginIdx !== -1) {
            sheet.getRange(i + 1, lastLoginIdx + 1).setValue(nowIso);
          }

          const vendorObj = {};
          headers.forEach((h, idx) => {
            vendorObj[h] = data[i][idx];
          });
          vendorObj.refresh_token = refreshToken;
          vendorObj.token_expires_at = new Date(expiresAt).toISOString();
          vendorObj.last_login_at = nowIso;

          return jsonResponse({
            success: true,
            vendor: vendorObj,
            session: {
              accessToken: accessToken,
              refreshToken: refreshToken,
              issuedAt: now,
              expiresAt: expiresAt,
            },
          });
        }
      }
      return jsonResponse({ success: false, error: 'Registered partner account not found.' });
    }

    // -------------------------------------------------------------
    // ACTION: refreshToken (Partner App 24h Rolling Session Refresh)
    // -------------------------------------------------------------
    if (action === 'refreshToken') {
      upgradeVendorsSchema(ss);
      const cleanMobile = String(body.mobile || '').replace(/\D/g, '');
      const incomingRefresh = String(body.refreshToken || '').trim();
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      if (!sheet) {
        return jsonResponse({ success: false, error: 'Vendors sheet not initialized.' });
      }
      const data = sheet.getDataRange().getValues();
      const headers = data[0];
      const mobileIdx = headers.indexOf('mobile');
      const tokenIdx = headers.indexOf('refresh_token');
      const expiryIdx = headers.indexOf('token_expires_at');

      for (let i = 1; i < data.length; i++) {
        const rowMobile = String(data[i][mobileIdx] || '').replace(/\D/g, '');
        if (rowMobile === cleanMobile) {
          const eligibility = checkVendorLoginEligibility(headers, data[i]);
          if (!eligibility.allowed) {
            return jsonResponse({ success: false, error: eligibility.error });
          }

          const savedToken = tokenIdx !== -1 ? String(data[i][tokenIdx] || '').trim() : '';
          if (!savedToken || (incomingRefresh && savedToken !== incomingRefresh)) {
            return jsonResponse({ success: false, error: 'Session expired or revoked by Admin. Please sign in again.' });
          }

          const now = Date.now();
          const expiresAt = now + SESSION_DURATION_MS;
          const accessToken = 'at_ps_ref_' + now + '_' + Utilities.getUuid().slice(0, 8);
          const refreshToken = 'rt_ps_ref_' + now + '_' + Utilities.getUuid().slice(0, 12);

          if (tokenIdx !== -1) {
            sheet.getRange(i + 1, tokenIdx + 1).setValue(refreshToken);
          }
          if (expiryIdx !== -1) {
            sheet.getRange(i + 1, expiryIdx + 1).setValue(new Date(expiresAt).toISOString());
          }

          return jsonResponse({
            success: true,
            session: {
              accessToken: accessToken,
              refreshToken: refreshToken,
              issuedAt: now,
              expiresAt: expiresAt,
            },
          });
        }
      }
      return jsonResponse({ success: false, error: 'Partner account not found for token refresh.' });
    }

    // -------------------------------------------------------------
    // ACTION: acceptOrder (Partner App Accepts Offered Order)
    // -------------------------------------------------------------
    if (action === 'acceptOrder' && body.booking_id) {
      upgradeOrdersSchema(ss);
      const sheet = ss.getSheetByName(SHEET_ORDERS);
      if (!sheet) {
        return jsonResponse({ success: false, error: 'Orders sheet not found.' });
      }
      const data = sheet.getDataRange().getValues();
      const headers = data[0];
      const idIdx = Math.max(0, headers.indexOf('booking_id'));
      const vendorIdx = headers.indexOf('vendor_id');
      const statusIdx = headers.indexOf('status');
      const assignIdx = headers.indexOf('assignment_status');
      const acceptedAtIdx = headers.indexOf('accepted_at');

      for (let i = 1; i < data.length; i++) {
        if (String(data[i][idIdx]).trim() === String(body.booking_id).trim()) {
          const rowNum = i + 1;
          if (vendorIdx !== -1 && body.vendor_id) {
            sheet.getRange(rowNum, vendorIdx + 1).setValue(String(body.vendor_id));
          }
          if (statusIdx !== -1) {
            sheet.getRange(rowNum, statusIdx + 1).setValue('Unassigned');
          }
          if (assignIdx !== -1) {
            sheet.getRange(rowNum, assignIdx + 1).setValue(body.assignment_status || 'ACCEPTED');
          }
          if (acceptedAtIdx !== -1) {
            sheet.getRange(rowNum, acceptedAtIdx + 1).setValue(body.accepted_at || new Date().toISOString());
          }
          return jsonResponse({ success: true, booking_id: body.booking_id, assignment_status: 'ACCEPTED' });
        }
      }
      return jsonResponse({ success: false, error: 'Order not found.' });
    }

    // -------------------------------------------------------------
    // ACTION: rejectOrder (Partner App Rejects Offered Order)
    // -------------------------------------------------------------
    if (action === 'rejectOrder' && body.booking_id) {
      upgradeOrdersSchema(ss);
      const sheet = ss.getSheetByName(SHEET_ORDERS);
      if (!sheet) {
        return jsonResponse({ success: false, error: 'Orders sheet not found.' });
      }
      const data = sheet.getDataRange().getValues();
      const headers = data[0];
      const idIdx = Math.max(0, headers.indexOf('booking_id'));
      const assignIdx = headers.indexOf('assignment_status');
      const rejectedAtIdx = headers.indexOf('rejected_at');
      const reasonIdx = headers.indexOf('rejection_reason');
      const reofferedIdx = headers.indexOf('reoffered');

      for (let i = 1; i < data.length; i++) {
        if (String(data[i][idIdx]).trim() === String(body.booking_id).trim()) {
          const rowNum = i + 1;
          if (assignIdx !== -1) {
            sheet.getRange(rowNum, assignIdx + 1).setValue(body.assignment_status || 'REJECTED_BY_PARTNER');
          }
          if (rejectedAtIdx !== -1) {
            sheet.getRange(rowNum, rejectedAtIdx + 1).setValue(body.rejected_at || new Date().toISOString());
          }
          if (reasonIdx !== -1) {
            sheet.getRange(rowNum, reasonIdx + 1).setValue(body.reason || '');
          }
          if (reofferedIdx !== -1) {
            sheet.getRange(rowNum, reofferedIdx + 1).setValue(false);
          }
          return jsonResponse({ success: true, booking_id: body.booking_id, assignment_status: 'REJECTED_BY_PARTNER' });
        }
      }
      return jsonResponse({ success: false, error: 'Order not found.' });
    }

    // -------------------------------------------------------------
    // ACTION: upsertVendor (Supports 5-Stage Onboarding & KYC)
    // -------------------------------------------------------------
    if (action === 'upsertVendor' && body.vendor) {
      const sheet = getOrCreateSheet(ss, SHEET_VENDORS, VENDOR_HEADERS);
      upgradeVendorsSchema(ss);
      const v = body.vendor;
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();

      let rowIdx = -1;
      const vIdColIdx = headers.indexOf('vendor_id');
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][vIdColIdx !== -1 ? vIdColIdx : 0]).trim() === String(v.vendor_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }

      // Map row values dynamically to header columns
      const rowValues = headers.map(header => {
        switch (header) {
          case 'vendor_id': return v.vendor_id || '';
          case 'mobile': return String(v.mobile || '').replace(/\D/g, '');
          case 'name': return v.name || '';
          case 'legal_name': return v.legal_name || v.name || '';
          case 'trade_name': return v.trade_name || v.name || '';
          case 'active': return Boolean(v.active);
          case 'tier': return v.tier || 'Bronze Vendor';
          case 'security_deposit_required': return Number(v.security_deposit_required) || 30000;
          case 'security_deposit_paid': return Number(v.security_deposit_paid) || 0;
          case 'support_phone': return v.support_phone || '+918000123456';
          case 'last_otp': return v.last_otp || '4829';
          case 'refresh_token': return v.refresh_token || '';
          case 'token_expires_at': return v.token_expires_at || '';
          case 'owner_name': return v.owner_name || v.name || '';
          case 'business_type': return v.business_type || 'Sole Proprietorship';
          case 'registered_address': return v.registered_address || 'Coimbatore, Tamil Nadu';
          case 'operating_locations':
            return Array.isArray(v.operating_locations)
              ? JSON.stringify(v.operating_locations)
              : (v.operating_locations || '["Coimbatore"]');
          case 'vehicle_types':
            return Array.isArray(v.vehicle_types)
              ? JSON.stringify(v.vehicle_types)
              : (v.vehicle_types || '["Tata Ace / 1 Ton"]');
          case 'crew_capacity': return Number(v.crew_capacity) || 4;
          case 'service_types':
            return Array.isArray(v.service_types)
              ? JSON.stringify(v.service_types)
              : (v.service_types || '["Home Relocation"]');
          case 'documents_json':
            return Array.isArray(v.documents)
              ? JSON.stringify(v.documents)
              : (v.documents_json || (typeof v.documents === 'string' ? v.documents : '[]'));
          case 'agreement_url': {
            if (v.agreement_url) return v.agreement_url;
            if (Array.isArray(v.documents)) {
              const docWithUrl = v.documents.find(
                d => d && (d.driveUrl || d.fileUrl)
              );
              if (docWithUrl) return docWithUrl.driveUrl || docWithUrl.fileUrl || '';
            }
            return '';
          }
          case 'onboarding_status':
            return v.onboarding_status || (v.active ? 'Approved' : 'Pending Verification');
          case 'admin_notes': return v.admin_notes || '';
          case 'correction_remarks': return v.correction_remarks || '';
          case 'reviewed_by': return v.reviewed_by || '';
          case 'reviewed_at': return v.reviewed_at || '';
          case 'is_activated': return Boolean(v.is_activated !== undefined ? v.is_activated : v.active);
          case 'email': return v.email || '';
          case 'alternate_mobile': return v.alternate_mobile ? String(v.alternate_mobile).replace(/\D/g, '') : '';
          case 'gst_number': return v.gst_number || '';
          case 'base_city': return v.base_city || '';
          case 'state': return v.state || '';
          case 'pincode': return v.pincode || '';
          case 'service_coverage_json':
            return v.service_coverage
              ? (typeof v.service_coverage === 'string' ? v.service_coverage : JSON.stringify(v.service_coverage))
              : (v.service_coverage_json || '');
          case 'intra_city_cities': {
            const cov = v.service_coverage;
            if (cov && cov.intra_city_enabled && Array.isArray(cov.intra_city_cities)) {
              return cov.intra_city_cities.join(', ');
            }
            return v.intra_city_cities || '';
          }
          case 'inter_city_pickup_cities': {
            const cov = v.service_coverage;
            if (cov && cov.inter_city_enabled && Array.isArray(cov.inter_city_pickup_cities)) {
              return cov.inter_city_pickup_cities.join(', ');
            }
            return v.inter_city_pickup_cities || '';
          }
          case 'inter_city_delivery_cities': {
            const cov = v.service_coverage;
            if (cov && cov.inter_city_enabled) {
              if (cov.inter_city_pan_india_delivery) return 'Pan-India';
              if (Array.isArray(cov.inter_city_delivery_cities)) {
                return cov.inter_city_delivery_cities.join(', ');
              }
            }
            return v.inter_city_delivery_cities || '';
          }
          case 'agreement_ref': return v.agreement_ref || '';
          case 'agreement_status': return v.agreement_status || (v.agreement_url ? 'Pending Review' : 'Not Uploaded');
          case 'agreement_uploaded_at': return v.agreement_uploaded_at || '';
          case 'login_disabled_reason': return v.login_disabled_reason || '';
          case 'last_login_at': return v.last_login_at || '';
          case 'login_updated_by': return v.login_updated_by || '';
          case 'login_updated_at': return v.login_updated_at || '';
          default: return v[header] !== undefined ? v[header] : '';
        }
      });

      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, vendor: v });
    }

    // -------------------------------------------------------------
    // ACTION: revokeVendorSession (Force-logout Vendor App)
    // -------------------------------------------------------------
    if (action === 'revokeVendorSession' && body.vendor_id) {
      upgradeVendorsSchema(ss);
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      if (!sheet) {
        return jsonResponse({ success: false, error: 'Vendors sheet not found.' });
      }
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();
      const vIdColIdx = headers.indexOf('vendor_id');
      const tokenIdx = headers.indexOf('refresh_token');
      const expiryIdx = headers.indexOf('token_expires_at');
      const updatedByIdx = headers.indexOf('login_updated_by');
      const updatedAtIdx = headers.indexOf('login_updated_at');

      for (let i = 1; i < data.length; i++) {
        if (String(data[i][vIdColIdx !== -1 ? vIdColIdx : 0]).trim() === String(body.vendor_id).trim()) {
          const rowNum = i + 1;
          if (tokenIdx !== -1) sheet.getRange(rowNum, tokenIdx + 1).setValue('');
          if (expiryIdx !== -1) sheet.getRange(rowNum, expiryIdx + 1).setValue('');
          if (updatedByIdx !== -1 && body.updated_by) sheet.getRange(rowNum, updatedByIdx + 1).setValue(body.updated_by);
          if (updatedAtIdx !== -1) sheet.getRange(rowNum, updatedAtIdx + 1).setValue(new Date().toISOString());
          return jsonResponse({ success: true, vendor_id: body.vendor_id, revoked: true });
        }
      }
      return jsonResponse({ success: false, error: 'Vendor not found.' });
    }

    // -------------------------------------------------------------
    // ACTION: approvePartner
    // -------------------------------------------------------------
    if (action === 'approvePartner' && body.vendor_id) {
      upgradeVendorsSchema(ss);
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();
      const vIdColIdx = headers.indexOf('vendor_id');

      for (let i = 1; i < data.length; i++) {
        if (String(data[i][vIdColIdx !== -1 ? vIdColIdx : 0]).trim() === String(body.vendor_id).trim()) {
          const rowNum = i + 1;
          const statusIdx = headers.indexOf('onboarding_status');
          const activeIdx = headers.indexOf('active');
          const activatedIdx = headers.indexOf('is_activated');
          const reviewedByIdx = headers.indexOf('reviewed_by');
          const reviewedAtIdx = headers.indexOf('reviewed_at');
          const notesIdx = headers.indexOf('admin_notes');

          if (statusIdx !== -1) sheet.getRange(rowNum, statusIdx + 1).setValue('Approved');
          if (activeIdx !== -1) sheet.getRange(rowNum, activeIdx + 1).setValue(true);
          if (activatedIdx !== -1) sheet.getRange(rowNum, activatedIdx + 1).setValue(true);
          if (reviewedByIdx !== -1) sheet.getRange(rowNum, reviewedByIdx + 1).setValue(body.reviewed_by || 'Admin');
          if (reviewedAtIdx !== -1) sheet.getRange(rowNum, reviewedAtIdx + 1).setValue(new Date().toISOString());
          if (notesIdx !== -1 && body.admin_notes) sheet.getRange(rowNum, notesIdx + 1).setValue(body.admin_notes);

          return jsonResponse({ success: true, vendor_id: body.vendor_id, status: 'Approved' });
        }
      }
      return jsonResponse({ success: false, error: 'Vendor not found' });
    }

    // -------------------------------------------------------------
    // ACTION: rejectPartner
    // -------------------------------------------------------------
    if (action === 'rejectPartner' && body.vendor_id) {
      upgradeVendorsSchema(ss);
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();
      const vIdColIdx = headers.indexOf('vendor_id');

      for (let i = 1; i < data.length; i++) {
        if (String(data[i][vIdColIdx !== -1 ? vIdColIdx : 0]).trim() === String(body.vendor_id).trim()) {
          const rowNum = i + 1;
          const statusIdx = headers.indexOf('onboarding_status');
          const activeIdx = headers.indexOf('active');
          const activatedIdx = headers.indexOf('is_activated');
          const notesIdx = headers.indexOf('admin_notes');

          if (statusIdx !== -1) sheet.getRange(rowNum, statusIdx + 1).setValue('Rejected');
          if (activeIdx !== -1) sheet.getRange(rowNum, activeIdx + 1).setValue(false);
          if (activatedIdx !== -1) sheet.getRange(rowNum, activatedIdx + 1).setValue(false);
          if (notesIdx !== -1) sheet.getRange(rowNum, notesIdx + 1).setValue(body.reason || 'Rejected by Admin');

          return jsonResponse({ success: true, vendor_id: body.vendor_id, status: 'Rejected' });
        }
      }
      return jsonResponse({ success: false, error: 'Vendor not found' });
    }

    // -------------------------------------------------------------
    // ACTION: requestPartnerCorrections
    // -------------------------------------------------------------
    if (action === 'requestPartnerCorrections' && body.vendor_id) {
      upgradeVendorsSchema(ss);
      const sheet = ss.getSheetByName(SHEET_VENDORS);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();
      const vIdColIdx = headers.indexOf('vendor_id');

      for (let i = 1; i < data.length; i++) {
        if (String(data[i][vIdColIdx !== -1 ? vIdColIdx : 0]).trim() === String(body.vendor_id).trim()) {
          const rowNum = i + 1;
          const statusIdx = headers.indexOf('onboarding_status');
          const activeIdx = headers.indexOf('active');
          const activatedIdx = headers.indexOf('is_activated');
          const remarksIdx = headers.indexOf('correction_remarks');

          if (statusIdx !== -1) sheet.getRange(rowNum, statusIdx + 1).setValue('Correction Requested');
          if (activeIdx !== -1) sheet.getRange(rowNum, activeIdx + 1).setValue(false);
          if (activatedIdx !== -1) sheet.getRange(rowNum, activatedIdx + 1).setValue(false);
          if (remarksIdx !== -1) sheet.getRange(rowNum, remarksIdx + 1).setValue(body.remarks || '');

          return jsonResponse({ success: true, vendor_id: body.vendor_id, status: 'Correction Requested' });
        }
      }
      return jsonResponse({ success: false, error: 'Vendor not found' });
    }

    // -------------------------------------------------------------
    // ACTION: uploadPartnerDocument (Creates/uses vendor_id, stores PDF in Drive folder & updates file URL in Sheet)
    // -------------------------------------------------------------
    if (action === 'uploadPartnerDocument' && body.base64_data) {
      const sheet = getOrCreateSheet(ss, SHEET_VENDORS, VENDOR_HEADERS);
      upgradeVendorsSchema(ss);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();
      const vIdColIdx = headers.indexOf('vendor_id');

      // Use provided vendor_id or generate a new vendor_id (e.g. VND005) while uploading
      let vendorId = String(body.vendor_id || (body.vendor && body.vendor.vendor_id) || '').trim();
      if (!vendorId) {
        const nextNum = String(Math.max(1, data.length)).padStart(3, '0');
        vendorId = 'VND' + nextNum;
      }

      const vendorName = String(
        body.vendor_name ||
          (body.vendor && (body.vendor.trade_name || body.vendor.name)) ||
          vendorId
      )
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .replace(/_+/g, '_');
      const rawFileName = String(body.file_name || 'partner_agreement.pdf').trim();
      const safeFileName = rawFileName.toLowerCase().endsWith('.pdf')
        ? rawFileName
        : rawFileName + '.pdf';
      const driveFileName = vendorId + '_' + vendorName + '_' + safeFileName;
      const mimeType = String(body.mime_type || 'application/pdf');

      // Strip data URL prefix if present (e.g. "data:application/pdf;base64,...")
      const cleanBase64 = String(body.base64_data).replace(/^data:[^;]+;base64,/, '');
      const decodedBytes = Utilities.base64Decode(cleanBase64);
      const blob = Utilities.newBlob(decodedBytes, mimeType, driveFileName);

      const folder = getOrCreatePartnerAgreementsFolder(body.folder_id);
      const driveFile = folder.createFile(blob);
      driveFile.setDescription(
        'Partner Agreement for ' +
          (body.vendor_name || vendorId) +
          ' (' +
          vendorId +
          ') - Ref: ' +
          (body.doc_number || '')
      );
      try {
        driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        // Ignore if workspace policy restricts link sharing
      }

      const driveFileId = driveFile.getId();
      const driveUrl = driveFile.getUrl();
      const driveFolderUrl = folder.getUrl();
      const uploadedAt = new Date().toISOString();

      const newDoc = {
        id: body.doc_id || 'DOC-AGR-' + Date.now(),
        category: body.category || 'business',
        title: body.title || 'Partner Agreement',
        docNumber:
          body.doc_number || 'AGR-' + Math.floor(100000 + Math.random() * 900000),
        fileName: safeFileName,
        status: 'Pending',
        uploadedAt: uploadedAt,
        fileUrl: driveUrl,
        driveFileId: driveFileId,
        driveUrl: driveUrl,
        driveFolderUrl: driveFolderUrl,
        mimeType: mimeType,
        fileSize: Number(body.file_size) || decodedBytes.length,
      };

      // Update or create the vendor row in Vendors sheet with the Drive file URL in documents_json & agreement_url
      const docsColIdx = headers.indexOf('documents_json');
      const agreementUrlColIdx = headers.indexOf('agreement_url');
      const agreementRefColIdx = headers.indexOf('agreement_ref');
      const agreementStatusColIdx = headers.indexOf('agreement_status');
      const agreementUploadedAtColIdx = headers.indexOf('agreement_uploaded_at');
      let foundRowNum = -1;

      for (let i = 1; i < data.length; i++) {
        if (
          String(data[i][vIdColIdx !== -1 ? vIdColIdx : 0]).trim() === vendorId
        ) {
          foundRowNum = i + 1;
          break;
        }
      }

      if (foundRowNum !== -1) {
        if (docsColIdx !== -1) {
          let existingDocs = [];
          try {
            const rawDocs = data[foundRowNum - 1][docsColIdx];
            if (rawDocs) {
              existingDocs =
                typeof rawDocs === 'string' ? JSON.parse(rawDocs) : rawDocs;
            }
          } catch (e) {
            existingDocs = [];
          }
          if (!Array.isArray(existingDocs)) existingDocs = [];
          const filteredDocs = existingDocs.filter(
            d => d && d.title !== newDoc.title
          );
          const updatedDocs = [newDoc, ...filteredDocs];
          sheet
            .getRange(foundRowNum, docsColIdx + 1)
            .setValue(JSON.stringify(updatedDocs));
        }
        if (agreementUrlColIdx !== -1) {
          sheet.getRange(foundRowNum, agreementUrlColIdx + 1).setValue(driveUrl);
        }
        if (agreementRefColIdx !== -1) {
          sheet.getRange(foundRowNum, agreementRefColIdx + 1).setValue(newDoc.docNumber);
        }
        if (agreementStatusColIdx !== -1) {
          sheet.getRange(foundRowNum, agreementStatusColIdx + 1).setValue('Pending Review');
        }
        if (agreementUploadedAtColIdx !== -1) {
          sheet.getRange(foundRowNum, agreementUploadedAtColIdx + 1).setValue(uploadedAt);
        }
      } else {
        // Vendor row does not exist yet -> create the vendor row with vendor_id and the uploaded file URL
        const v = body.vendor || {};
        const newRow = headers.map(header => {
          switch (header) {
            case 'vendor_id': return vendorId;
            case 'mobile': return String(v.mobile || '').replace(/\D/g, '');
            case 'name': return v.name || body.vendor_name || '';
            case 'legal_name': return v.legal_name || v.name || body.vendor_name || '';
            case 'trade_name': return v.trade_name || v.name || body.vendor_name || '';
            case 'active': return Boolean(v.active);
            case 'tier': return v.tier || 'Bronze Vendor';
            case 'security_deposit_required': return Number(v.security_deposit_required) || 30000;
            case 'security_deposit_paid': return Number(v.security_deposit_paid) || 0;
            case 'support_phone': return v.support_phone || '+918000123456';
            case 'last_otp': return v.last_otp || '4829';
            case 'owner_name': return v.owner_name || v.name || body.vendor_name || '';
            case 'business_type': return v.business_type || 'Sole Proprietorship';
            case 'registered_address': return v.registered_address || 'Coimbatore, Tamil Nadu';
            case 'operating_locations':
              return Array.isArray(v.operating_locations)
                ? JSON.stringify(v.operating_locations)
                : '["Coimbatore"]';
            case 'vehicle_types':
              return Array.isArray(v.vehicle_types)
                ? JSON.stringify(v.vehicle_types)
                : '["Tata Ace / 1 Ton"]';
            case 'crew_capacity': return Number(v.crew_capacity) || 4;
            case 'service_types':
              return Array.isArray(v.service_types)
                ? JSON.stringify(v.service_types)
                : '["Home Relocation"]';
            case 'documents_json': return JSON.stringify([newDoc]);
            case 'agreement_url': return driveUrl;
            case 'onboarding_status': return v.onboarding_status || 'Pending Verification';
            case 'is_activated': return Boolean(v.is_activated);
            default: return v[header] !== undefined ? v[header] : '';
          }
        });
        sheet.appendRow(newRow);
      }

      return jsonResponse({
        success: true,
        vendor_id: vendorId,
        document: newDoc,
        fileUrl: driveUrl,
        driveFileId: driveFileId,
        driveUrl: driveUrl,
        driveFolderUrl: driveFolderUrl,
        folderName: folder.getName(),
      });
    }

    // -------------------------------------------------------------
    // ACTION: uploadOrderInventoryPdf (Stores Order Inventory PDF in Google Drive)
    // -------------------------------------------------------------
    if (action === 'uploadOrderInventoryPdf' && body.base64_data) {
      const rawFileName = String(body.file_name || 'inventory_list.pdf').trim();
      const safeFileName = rawFileName.toLowerCase().endsWith('.pdf')
        ? rawFileName
        : rawFileName + '.pdf';
      const orderRef = String(body.order_ref || body.booking_id || 'ORD-' + Date.now())
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .replace(/_+/g, '_');
      const driveFileName = orderRef + '_' + safeFileName;
      const mimeType = String(body.mime_type || 'application/pdf');

      const cleanBase64 = String(body.base64_data).replace(/^data:[^;]+;base64,/, '');
      const decodedBytes = Utilities.base64Decode(cleanBase64);
      const blob = Utilities.newBlob(decodedBytes, mimeType, driveFileName);

      const folder = getOrCreateOrderInventoryFolder(body.folder_id);
      const driveFile = folder.createFile(blob);
      driveFile.setDescription(
        'Inventory List PDF for ' +
          (body.customer_name || 'Order') +
          ' (' +
          orderRef +
          ')'
      );
      try {
        driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        // Ignore if workspace policy restricts link sharing
      }

      const driveFileId = driveFile.getId();
      const driveUrl = driveFile.getUrl();
      const driveFolderUrl = folder.getUrl();

      return jsonResponse({
        success: true,
        fileName: safeFileName,
        fileUrl: driveUrl,
        driveFileId: driveFileId,
        driveUrl: driveUrl,
        driveFolderUrl: driveFolderUrl,
        fileSize: Number(body.file_size) || decodedBytes.length,
        folderName: folder.getName(),
      });
    }

    // -------------------------------------------------------------
    // ACTION: upsertOrder (Supports Packers & Movers + Transport fields)
    // -------------------------------------------------------------
    if (action === 'upsertOrder' && body.order) {
      const sheet = getOrCreateSheet(ss, SHEET_ORDERS, ORDER_HEADERS);
      upgradeOrdersSchema(ss);
      const o = body.order;
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      const idColIdx = Math.max(0, headers.indexOf('booking_id'));
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][idColIdx]).trim() === String(o.booking_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = headers.map(col => {
        switch (col) {
          case 'booking_id': return o.booking_id || '';
          case 'vendor_id': return o.vendor_id || '';
          case 'status': return o.status || 'Available';
          case 'trip_datetime': return o.trip_datetime || '';
          case 'package_name': return o.package_name || '';
          case 'service_category': return o.service_category || 'Default';
          case 'distance_km': return Number(o.distance_km) || 0;
          case 'is_long_distance': return Boolean(o.is_long_distance);
          case 'vendor_payout': return Number(o.vendor_payout) || 0;
          case 'quoted_amount': return Number(o.quoted_amount) || 0;
          case 'amount_to_collect': return Number(o.amount_to_collect) || 0;
          case 'supervisor_name': return o.supervisor_name || 'null';
          case 'pickup_address': return o.pickup_address || '';
          case 'pickup_meta': return o.pickup_meta || '';
          case 'drop_address': return o.drop_address || '';
          case 'drop_meta': return o.drop_meta || '';
          case 'has_modification': return Boolean(o.has_modification);
          case 'order_type': return o.order_type || '';
          case 'order_id': return o.order_id || '';
          case 'customer_id': return o.customer_id || '';
          case 'customer_name': return o.customer_name || '';
          case 'customer_mobile': return o.customer_mobile || '';
          case 'shifting_date': return o.shifting_date || '';
          case 'delivery_date': return o.delivery_date || '';
          case 'total_volume_cft': return Number(o.total_volume_cft) || 0;
          case 'vehicle_type': return o.vehicle_type || '';
          case 'vehicle_number': return o.vehicle_number || '';
          case 'loading_contact_json':
            return o.loading_contact
              ? (typeof o.loading_contact === 'string' ? o.loading_contact : JSON.stringify(o.loading_contact))
              : '';
          case 'unloading_contact_json':
            return o.unloading_contact
              ? (typeof o.unloading_contact === 'string' ? o.unloading_contact : JSON.stringify(o.unloading_contact))
              : '';
          case 'rate_per_km': return Number(o.rate_per_km) || 0;
          case 'transport_charges': return Number(o.transport_charges) || 0;
          case 'survey_file_name': return o.survey_file_name || '';
          case 'inventory_pdf_url': return o.inventory_pdf_url || '';
          case 'inventory_pdf_drive_id': return o.inventory_pdf_drive_id || '';
          case 'inventory_pdf_folder_url': return o.inventory_pdf_folder_url || '';
          case 'inventory_pdf_size': return Number(o.inventory_pdf_size) || 0;
          case 'materials_to_take_json':
            return Array.isArray(o.materials_to_take)
              ? JSON.stringify(o.materials_to_take)
              : (o.materials_to_take || '');
          case 'packing_type': return o.packing_type || '';
          case 'addon_services_json':
            return Array.isArray(o.addon_services)
              ? JSON.stringify(o.addon_services)
              : (o.addon_services || '');
          case 'packing_charges': return Number(o.packing_charges) || 0;
          case 'addon_charges': return Number(o.addon_charges) || 0;
          case 'material_charges': return Number(o.material_charges) || 0;
          case 'total_vendor_charges': return Number(o.total_vendor_charges) || 0;
          case 'cancellation_reason': return o.cancellation_reason || '';
          default: return o[col] !== undefined ? o[col] : '';
        }
      });
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, order: o });
    }

    // -------------------------------------------------------------
    // ACTION: deleteOrder
    // -------------------------------------------------------------
    if (action === 'deleteOrder' && body.booking_id) {
      const sheet = ss.getSheetByName(SHEET_ORDERS);
      if (sheet) {
        const data = sheet.getDataRange().getValues();
        for (let i = 1; i < data.length; i++) {
          if (String(data[i][0]).trim() === String(body.booking_id).trim()) {
            sheet.deleteRow(i + 1);
            break;
          }
        }
      }
      return jsonResponse({ success: true, booking_id: body.booking_id });
    }

    // -------------------------------------------------------------
    // ACTION: saveOrderModification
    // -------------------------------------------------------------
    if (action === 'saveOrderModification' && body.booking_id && body.modification) {
      const bookingId = String(body.booking_id).trim();
      const mod = body.modification;
      const modSheet = getOrCreateSheet(ss, SHEET_MODIFICATIONS, [
        'booking_id',
        'items_json',
        'locations_json',
        'addons_json',
        'shifting_time_json',
      ]);
      const modData = modSheet.getDataRange().getValues();
      const rowValues = [
        bookingId,
        JSON.stringify(mod.items || []),
        JSON.stringify(mod.locations || []),
        JSON.stringify(mod.addons || []),
        JSON.stringify(mod.shiftingTime || []),
      ];
      let rowIdx = -1;
      for (let i = 1; i < modData.length; i++) {
        if (String(modData[i][0]).trim() === bookingId) {
          rowIdx = i + 1;
          break;
        }
      }
      if (rowIdx > 0) {
        modSheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        modSheet.appendRow(rowValues);
      }

      const totalEntries =
        (mod.items ? mod.items.length : 0) +
        (mod.locations ? mod.locations.length : 0) +
        (mod.addons ? mod.addons.length : 0) +
        (mod.shiftingTime ? mod.shiftingTime.length : 0);

      const ordersSheet = ss.getSheetByName(SHEET_ORDERS);
      if (ordersSheet) {
        const ordersData = ordersSheet.getDataRange().getValues();
        const headers = ordersData[0].map(h => String(h).trim());
        const hasModCol = headers.indexOf('has_modification');
        if (hasModCol !== -1) {
          for (let i = 1; i < ordersData.length; i++) {
            if (String(ordersData[i][0]).trim() === bookingId) {
              ordersSheet.getRange(i + 1, hasModCol + 1).setValue(totalEntries > 0);
              break;
            }
          }
        }
      }
      return jsonResponse({ success: true, booking_id: bookingId });
    }

    // -------------------------------------------------------------
    // ACTION: Customer Master CRUD (create, update, softDelete, restore, permanent delete)
    // -------------------------------------------------------------
    if ((action === 'createCustomer' || action === 'updateCustomer') && body.customer) {
      const c = body.customer;
      const sheet = getOrCreateSheet(ss, SHEET_CUSTOMERS, CUSTOMER_HEADERS);
      upgradeSheetColumns(ss, SHEET_CUSTOMERS, CUSTOMER_HEADERS);
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(c.customer_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        c.customer_id,
        c.name || '',
        c.mobile || '',
        c.email || '',
        c.customer_type || 'Individual',
        c.company_name || '',
        c.gst_number || '',
        c.address || '',
        c.city || '',
        c.state || '',
        c.pincode || '',
        Boolean(c.active !== false),
        c.notes || '',
        c.created_at || new Date().toISOString(),
        Boolean(c.is_deleted === true),
        c.deleted_at || '',
        c.deleted_by || '',
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, customer: c });
    }

    if (action === 'softDeleteCustomer' && body.customer_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_CUSTOMERS,
        CUSTOMER_HEADERS,
        'customer_id',
        body.customer_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.customer_id });
    }

    if (action === 'restoreCustomer' && body.customer_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_CUSTOMERS,
        CUSTOMER_HEADERS,
        'customer_id',
        body.customer_id,
        false,
        '',
        ''
      );
      return jsonResponse({ success: true, restored_id: body.customer_id });
    }

    if (action === 'deleteCustomer' && body.customer_id) {
      if (body.permanent === true) {
        const sheet = ss.getSheetByName(SHEET_CUSTOMERS);
        if (sheet) {
          const data = sheet.getDataRange().getValues();
          for (let i = 1; i < data.length; i++) {
            if (String(data[i][0]).trim() === String(body.customer_id).trim()) {
              sheet.deleteRow(i + 1);
              break;
            }
          }
        }
        return jsonResponse({ success: true, deleted_id: body.customer_id, permanent: true });
      }
      setMasterSoftDeleteState(
        ss,
        SHEET_CUSTOMERS,
        CUSTOMER_HEADERS,
        'customer_id',
        body.customer_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.customer_id });
    }

    // -------------------------------------------------------------
    // ACTION: Vehicle Master CRUD (create, update, softDelete, restore, permanent delete)
    // -------------------------------------------------------------
    if ((action === 'createVehicle' || action === 'updateVehicle') && body.vehicle) {
      const vh = body.vehicle;
      const sheet = getOrCreateSheet(ss, SHEET_VEHICLES, VEHICLE_HEADERS);
      upgradeSheetColumns(ss, SHEET_VEHICLES, VEHICLE_HEADERS);
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(vh.vehicle_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        vh.vehicle_id,
        vh.name || '',
        Number(vh.capacity_cft) || 0,
        Number(vh.rate_per_km) || 0,
        Boolean(vh.active !== false),
        vh.updated_at || new Date().toISOString(),
        Boolean(vh.is_deleted === true),
        vh.deleted_at || '',
        vh.deleted_by || '',
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, vehicle: vh });
    }

    if (action === 'softDeleteVehicle' && body.vehicle_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_VEHICLES,
        VEHICLE_HEADERS,
        'vehicle_id',
        body.vehicle_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.vehicle_id });
    }

    if (action === 'restoreVehicle' && body.vehicle_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_VEHICLES,
        VEHICLE_HEADERS,
        'vehicle_id',
        body.vehicle_id,
        false,
        '',
        ''
      );
      return jsonResponse({ success: true, restored_id: body.vehicle_id });
    }

    if (action === 'deleteVehicle' && body.vehicle_id) {
      if (body.permanent === true) {
        const sheet = ss.getSheetByName(SHEET_VEHICLES);
        if (sheet) {
          const data = sheet.getDataRange().getValues();
          for (let i = 1; i < data.length; i++) {
            if (String(data[i][0]).trim() === String(body.vehicle_id).trim()) {
              sheet.deleteRow(i + 1);
              break;
            }
          }
        }
        return jsonResponse({ success: true, deleted_id: body.vehicle_id, permanent: true });
      }
      setMasterSoftDeleteState(
        ss,
        SHEET_VEHICLES,
        VEHICLE_HEADERS,
        'vehicle_id',
        body.vehicle_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.vehicle_id });
    }

    // -------------------------------------------------------------
    // ACTION: City-State Master CRUD (create, update, softDelete, restore, permanent delete, seed)
    // -------------------------------------------------------------
    if ((action === 'createCityState' || action === 'updateCityState') && body.cityState) {
      const cs = body.cityState;
      const sheet = ensureCityStatesSheet(ss, false);
      upgradeSheetColumns(ss, SHEET_CITY_STATES, CITY_STATE_HEADERS);
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(cs.city_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        cs.city_id,
        String(cs.city || '').trim(),
        String(cs.state || '').trim(),
        Boolean(cs.active !== false),
        cs.updated_at || new Date().toISOString(),
        Boolean(cs.is_deleted === true),
        cs.deleted_at || '',
        cs.deleted_by || '',
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, cityState: cs });
    }

    if (action === 'softDeleteCityState' && body.city_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_CITY_STATES,
        CITY_STATE_HEADERS,
        'city_id',
        body.city_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.city_id });
    }

    if (action === 'restoreCityState' && body.city_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_CITY_STATES,
        CITY_STATE_HEADERS,
        'city_id',
        body.city_id,
        false,
        '',
        ''
      );
      return jsonResponse({ success: true, restored_id: body.city_id });
    }

    if (action === 'deleteCityState' && body.city_id) {
      if (body.permanent === true) {
        const sheet = ss.getSheetByName(SHEET_CITY_STATES);
        if (sheet) {
          const data = sheet.getDataRange().getValues();
          for (let i = 1; i < data.length; i++) {
            if (String(data[i][0]).trim() === String(body.city_id).trim()) {
              sheet.deleteRow(i + 1);
              break;
            }
          }
        }
        return jsonResponse({ success: true, deleted_id: body.city_id, permanent: true });
      }
      setMasterSoftDeleteState(
        ss,
        SHEET_CITY_STATES,
        CITY_STATE_HEADERS,
        'city_id',
        body.city_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.city_id });
    }

    // -------------------------------------------------------------
    // ACTION: AddOns Master CRUD (create, update, softDelete, restore, permanent delete)
    // -------------------------------------------------------------
    if ((action === 'createAddon' || action === 'updateAddon') && body.addon) {
      const ad = body.addon;
      const sheet = ensureAddOnsSheet(ss);
      upgradeSheetColumns(ss, SHEET_ADDONS, ADDON_HEADERS);
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(ad.addon_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        ad.addon_id,
        String(ad.title || '').trim(),
        Boolean(ad.active !== false),
        ad.updated_at || new Date().toISOString(),
        Boolean(ad.is_deleted === true),
        ad.deleted_at || '',
        ad.deleted_by || '',
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, addon: ad });
    }

    if (action === 'softDeleteAddon' && body.addon_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_ADDONS,
        ADDON_HEADERS,
        'addon_id',
        body.addon_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.addon_id });
    }

    if (action === 'restoreAddon' && body.addon_id) {
      setMasterSoftDeleteState(
        ss,
        SHEET_ADDONS,
        ADDON_HEADERS,
        'addon_id',
        body.addon_id,
        false,
        '',
        ''
      );
      return jsonResponse({ success: true, restored_id: body.addon_id });
    }

    if (action === 'deleteAddon' && body.addon_id) {
      if (body.permanent === true) {
        const sheet = ss.getSheetByName(SHEET_ADDONS);
        if (sheet) {
          const data = sheet.getDataRange().getValues();
          for (let i = 1; i < data.length; i++) {
            if (String(data[i][0]).trim() === String(body.addon_id).trim()) {
              sheet.deleteRow(i + 1);
              break;
            }
          }
        }
        return jsonResponse({ success: true, deleted_id: body.addon_id, permanent: true });
      }
      setMasterSoftDeleteState(
        ss,
        SHEET_ADDONS,
        ADDON_HEADERS,
        'addon_id',
        body.addon_id,
        true,
        body.deleted_at,
        body.deleted_by
      );
      return jsonResponse({ success: true, soft_deleted_id: body.addon_id });
    }

    // -------------------------------------------------------------
    // ACTION: upsertAdmin (Account Personal Details & Admin Profile Sync)
    // -------------------------------------------------------------
    if (action === 'upsertAdmin' && body.admin) {
      const adm = body.admin;
      const sheet = getOrCreateSheet(ss, SHEET_ADMINS, [
        'admin_id',
        'email',
        'mobile',
        'name',
        'role',
        'active',
        'created_at',
      ]);
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(adm.admin_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        adm.admin_id,
        adm.email || '',
        String(adm.mobile || '').replace(/\D/g, ''),
        adm.name || '',
        adm.role || 'Super Admin',
        Boolean(adm.active !== false),
        adm.created_at || new Date().toISOString(),
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, admin: adm });
    }

    // -------------------------------------------------------------
    // ACTION: deleteAdmin (Super Admin removes an admin user account)
    // -------------------------------------------------------------
    if (action === 'deleteAdmin' && body.admin_id) {
      const sheet = ss.getSheetByName(SHEET_ADMINS);
      if (sheet) {
        const data = sheet.getDataRange().getValues();
        for (let i = 1; i < data.length; i++) {
          if (String(data[i][0]).trim() === String(body.admin_id).trim()) {
            sheet.deleteRow(i + 1);
            break;
          }
        }
      }
      return jsonResponse({ success: true, deleted_id: body.admin_id });
    }

    // -------------------------------------------------------------
    // ACTION: saveAccountSettings (Business Details & Notification Preferences)
    // -------------------------------------------------------------
    if (action === 'saveAccountSettings' && body.settings) {
      const s = body.settings;
      const key = s.setting_key || 'default';
      const sheet = getOrCreateSheet(
        ss,
        SHEET_ACCOUNT_SETTINGS,
        ACCOUNT_SETTINGS_HEADERS
      );
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(key).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        key,
        s.businessName || s.business_name || '',
        s.logoLabel || s.logo_label || '',
        s.address || '',
        s.gstin || '',
        Boolean(s.bookingAlerts !== undefined ? s.bookingAlerts : s.booking_alerts),
        Boolean(s.partnerAlerts !== undefined ? s.partnerAlerts : s.partner_alerts),
        Boolean(s.deliveryAlerts !== undefined ? s.deliveryAlerts : s.delivery_alerts),
        new Date().toISOString(),
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, settings: s });
    }

    return jsonResponse({ success: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse({ success: false, error: err.message });
  }
}
