/**
 * ============================================================================
 * PACKERSOLUTIONS ADMIN & PARTNER PORTAL - GOOGLE SHEETS BACKEND API
 * ============================================================================
 * Supports:
 * 1. PackerSolutions Admin App (`e:\admin-app`):
 *    - 5-Stage Partner Onboarding & Lifecycle Workflow (Business Details,
 *      Documents, Admin Verification, Admin Approval, Partner Activation)
 *    - Full CRUD for Orders, OrderModifications, Wallet Ledger (`Transactions`),
 *      and Users with Roles (`Admins`).
 * 2. PackerSolutions Partner App (`e:\vendor-app`):
 *    - 10-Digit Mobile + 4-Digit Auto-OTP verification against `Vendors` tab.
 *    - Real-time orders, modifications & wallet sync.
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
const SHEET_TRANSACTIONS = 'Transactions';
const SHEET_ORDERS = 'Orders';
const SHEET_MOD_ENTRIES = 'ModificationEntries';
const SHEET_MODIFICATIONS = 'OrderModifications';
const SHEET_CUSTOMERS = 'Customers';
const SHEET_INVENTORY = 'Inventory';
const SHEET_VEHICLES = 'Vehicles';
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

const VEHICLE_HEADERS = [
  'vehicle_id',
  'name',
  'capacity_cft',
  'rate_per_km',
  'active',
  'updated_at',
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
];

const INVENTORY_HEADERS = [
  'item_id',
  'name',
  'volume_cft',
  'active',
  'updated_at',
];

const VENDOR_HEADERS = [
  'vendor_id',
  'mobile',
  'name',
  'legal_name',
  'trade_name',
  'active',
  'tier',
  'wallet_balance',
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
];

/**
 * 1-Click Database Initializer & Migration Tool.
 * Creates/upgrades all 6 tabs and initializes sample Admins, Orders, Transactions,
 * and multi-stage Vendors (`Approved`, `Pending Verification`, `Correction Requested`, `Rejected`).
 */
function setupPackerSolutionsDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Setup Admins Sheet
  let adminsSheet = getOrCreateSheet(ss, SHEET_ADMINS, [
    'admin_id',
    'email',
    'mobile',
    'name',
    'role',
    'active',
    'created_at',
  ]);

  if (adminsSheet.getLastRow() === 1) {
    const nowIso = new Date().toISOString();
    let ownerEmail = 'admin@packersolutions.in';
    try {
      const activeUserEmail = Session.getActiveUser().getEmail();
      if (activeUserEmail) ownerEmail = activeUserEmail;
    } catch (e) {}

    const sampleAdmins = [
      ['ADM001', ownerEmail, '9876543210', 'Rajesh Kumar (Owner)', 'Super Admin', true, nowIso],
      ['ADM002', 'dispatch@packersolutions.in', '9876543211', 'Anita Sharma', 'Dispatch Manager', true, nowIso],
      ['ADM003', 'finance@packersolutions.in', '9876543212', 'Vikram Menon', 'Finance Admin', true, nowIso],
    ];
    sampleAdmins.forEach(r => adminsSheet.appendRow(r));
  }

  // 2. Setup Vendors Sheet with full 5-stage onboarding fields
  let vendorsSheet = getOrCreateSheet(ss, SHEET_VENDORS, VENDOR_HEADERS);
  upgradeVendorsSchema(ss);

  if (vendorsSheet.getLastRow() === 1) {
    const tokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const sampleVendors = [
      // VND001: Approved & Active
      [
        'VND001',
        '6092455237',
        'Karuneswaran K',
        'Karuneswaran',
        'KKM P&M (MB)',
        true,
        'Bronze Vendor',
        -38922,
        30000,
        5000,
        '+918000123456',
        '4829',
        'rt_initial_seed_token_vnd001',
        tokenExpiry,
        'Karuneswaran K',
        'Sole Proprietorship',
        '142/3 Cross Cut Road, Gandhipuram, Coimbatore - 641012',
        JSON.stringify(['Coimbatore', 'Tiruppur', 'Salem']),
        JSON.stringify(['Tata Ace / 1 Ton', '14ft Eicher / Canter']),
        6,
        JSON.stringify(['Home Relocation', 'Office Shifting', 'Packing & Unpacking']),
        JSON.stringify([
          { id: 'DOC-001-ID', category: 'identity', title: 'Aadhaar Card', docNumber: 'XXXX-XXXX-8821', fileName: 'aadhaar_karuneswaran.pdf', status: 'Verified', uploadedAt: '2026-06-12T14:20:00.000Z' },
          { id: 'DOC-001-BIZ', category: 'business', title: 'GSTIN Certificate', docNumber: '33AABCK1234F1Z8', fileName: 'gst_kkm.pdf', status: 'Verified', uploadedAt: '2026-06-12T14:25:00.000Z' },
          { id: 'DOC-001-VEH', category: 'vehicle', title: 'Commercial Vehicle RC Book', docNumber: 'TN-38-BZ-4109', fileName: 'rc_tn38bz4109.pdf', status: 'Verified', uploadedAt: '2026-06-12T14:30:00.000Z' }
        ]),
        'Approved',
        'All KYC identity, business GST and commercial vehicle documents verified.',
        '',
        'Kavitha R (Super Admin)',
        '2026-06-15T10:00:00.000Z',
        true
      ],
      // VND002: Pending Verification
      [
        'VND002',
        '9842211098',
        'Muruganathan S',
        'Muruganathan Subramanian',
        'Sri Murugan Logistics',
        false,
        'Silver Vendor',
        14500,
        30000,
        30000,
        '+918000123456',
        '7314',
        'rt_initial_seed_token_vnd002',
        tokenExpiry,
        'Muruganathan Subramanian',
        'Partnership',
        '58 Salem Main Road, Near Bypass, Namakkal - 637001',
        JSON.stringify(['Salem', 'Coimbatore', 'Erode']),
        JSON.stringify(['Pickup / 1.5 Ton', '14ft Eicher / Canter']),
        5,
        JSON.stringify(['Home Relocation', 'Vehicle Transport']),
        JSON.stringify([
          { id: 'DOC-002-ID', category: 'identity', title: 'PAN Card', docNumber: 'ABCPS8812K', fileName: 'pan_muruganathan.pdf', status: 'Pending', uploadedAt: '2026-07-20T09:15:00.000Z' },
          { id: 'DOC-002-BIZ', category: 'business', title: 'MSME Certificate', docNumber: 'UDYAM-TN-28-0019283', fileName: 'udyam_srimurugan.pdf', status: 'Pending', uploadedAt: '2026-07-20T09:20:00.000Z' }
        ]),
        'Pending Verification',
        'Awaiting Admin document audit & vehicle inspection.',
        '',
        '',
        '',
        false
      ],
      // VND003: Correction Requested
      [
        'VND003',
        '9443322110',
        'Senthil Nathan',
        'Senthil Nathan R',
        'Coimbatore Express Movers',
        false,
        'Gold Vendor',
        28400,
        30000,
        20000,
        '+918000123456',
        '5920',
        'rt_initial_seed_token_vnd003',
        tokenExpiry,
        'Senthil Nathan R',
        'Sole Proprietorship',
        '22 Avinashi Road, Peelamedu, Coimbatore - 641004',
        JSON.stringify(['Coimbatore', 'Madurai']),
        JSON.stringify(['Tata Ace / 1 Ton']),
        4,
        JSON.stringify(['Home Relocation', 'Intercity Moving']),
        JSON.stringify([
          { id: 'DOC-003-ID', category: 'identity', title: 'Aadhaar Card', docNumber: 'XXXX-XXXX-4412', fileName: 'aadhaar_senthil.pdf', status: 'Verified', uploadedAt: '2026-07-21T11:00:00.000Z' },
          { id: 'DOC-003-VEH', category: 'vehicle', title: 'Goods Carrier Insurance', docNumber: 'NIA-8829104', fileName: 'old_insurance.pdf', status: 'Correction Needed', uploadedAt: '2026-07-21T11:10:00.000Z', remarks: 'Expired policy submitted. Upload renewal.' }
        ]),
        'Correction Requested',
        '',
        'Commercial vehicle insurance policy expired. Please upload current valid 2026-2027 renewal.',
        'Kavitha R (Super Admin)',
        '2026-07-22T16:40:00.000Z',
        false
      ]
    ];

    sampleVendors.forEach(r => vendorsSheet.appendRow(r));
  }

  // 3. Setup Transactions Sheet
  let txnSheet = getOrCreateSheet(ss, SHEET_TRANSACTIONS, [
    'txn_id',
    'vendor_id',
    'title',
    'reason_code',
    'booking_ref',
    'created_at',
    'closing_balance',
    'amount',
    'type',
  ]);

  if (txnSheet.getLastRow() === 1) {
    const sampleTxns = [
      ['TXN6181', 'VND001', 'VendorPenalty for PNM09918077_Delay/App not used_6181 Created', 'Delay / App not used', 'PNM09918077', 'Sun 26 Jul 2026 10:32 pm', -38922, -500, 'Debited'],
      ['TXN6201', 'VND001', 'VendorPenalty for PNM05556127_Delay/App not used_6201 Created', 'Delay / App not used', 'PNM05556127', 'Sun 26 Jul 2026 08:15 pm', -38422, -400, 'Debited'],
      ['TXN6203', 'VND001', 'VendorPenalty for PNM01788341_Delay/App not used_6203 Created', 'Delay / App not used', 'PNM01788341', 'Sat 25 Jul 2026 06:40 pm', -38022, -500, 'Debited'],
      ['TXN6218', 'VND001', 'VendorPenalty for PNM08999540_Delay/App not used_6218 Created', 'Delay / App not used', 'PNM08999540', 'Fri 24 Jul 2026 04:20 pm', -37522, -500, 'Debited'],
      ['TXN6225', 'VND001', 'VendorOrderPayout for PNM09018377 Created', 'Order Settlement Deduction', 'PNM09018377', 'Thu 23 Jul 2026 02:10 pm', -37022, -1961, 'Debited'],
      ['TXN6230', 'VND001', 'VendorPenalty for PNM04412098_Delay/App not used_6230 Created', 'Delay / App not used', 'PNM04412098', 'Wed 22 Jul 2026 11:05 am', -35061, -500, 'Debited'],
      ['TXN6240', 'VND001', 'VendorOrderPayout for PNM089254990 Settled', 'Partner Order Payout', 'PNM089254990', 'Mon 20 Jul 2026 05:45 pm', -34561, 10940, 'Credited'],
    ];
    sampleTxns.forEach(r => txnSheet.appendRow(r));
  }

  // 4. Setup Orders Sheet (with full Packers & Movers + Transport columns)
  let ordersSheet = getOrCreateSheet(ss, SHEET_ORDERS, ORDER_HEADERS);
  upgradeOrdersSchema(ss);

  if (ordersSheet.getLastRow() === 1) {
    const sampleOrders = [
      // Packers & Movers sample order
      [
        'PNM089254990', 'VND001', 'Completed', 'Wed, 10 Jun 2026 10:00 am', '2 BHK Small', 'Default',
        16, false, 10940, 10549, 10449, 'null',
        '42, DB Road, RS Puram, Coimbatore, Tamil Nadu 641002, India', '1 | Lift Absent | 50 Meters',
        'Sangam, Ramanathapuram, Coimbatore, Tamil Nadu 641045, India', '4 | Lift Absent | 50 Meters',
        true, 'PackersAndMovers', 'ORD-PM-1001', 'CUST-001', 'Arun Prakash', '9842211223',
        '2026-06-10', '2026-06-10', 380, '14 Ft Truck', '',
        '', '', 28, 448, 'survey_pnm089254990.pdf',
        JSON.stringify([
          { item_id: 'INV-001', material: '3-Seater Fabric Sofa', quantity: '1' },
          { item_id: 'INV-002', material: 'King Size Cot', quantity: '1' },
          { item_id: 'INV-003', material: 'Double Door Refrigerator', quantity: '1' },
        ]),
        'Premium Multi-Layer',
        JSON.stringify(['AC Uninstallation & Installation', 'Bubble Wrap Protection']),
        4200, 1800, 1500, 10940, '',
      ],
      // Transportation sample order
      [
        'TRN089112340', 'VND001', 'Upcoming', 'Sat, 30 May 2026 08:00 am', 'Dedicated 14 Ft Truck', 'Transport',
        145, true, 15050, 16200, 15050, 'Ramesh S',
        'Avinashi Road, Peelamedu, Coimbatore, Tamil Nadu 641004, India', '0 | Lift Present | 10 Meters',
        'Fairlands, Salem, Tamil Nadu 636016, India', '0 | Lift Present | 15 Meters',
        false, 'Transport', 'ORD-TR-2001', 'CUST-002', 'Meenakshi Sundaram', '9443311220',
        '2026-05-30', '2026-05-30', 620, '14 Ft Truck', 'TN-38-BZ-4109',
        JSON.stringify({ name: 'Suresh Kumar', mobile: '9842200111' }),
        JSON.stringify({ name: 'Prakash R', mobile: '9842200222' }),
        28, 4060, '',
        '', '', '', 0, 0, 0, 15050, '',
      ],
    ];
    sampleOrders.forEach(r => ordersSheet.appendRow(r));
  }

  // 5. Setup ModificationEntries Sheet
  let modEntriesSheet = getOrCreateSheet(ss, SHEET_MOD_ENTRIES, [
    'entry_id',
    'booking_id',
    'category',
    'item_or_field',
    'previous_value',
    'updated_value',
    'change_or_status',
  ]);

  if (modEntriesSheet.getLastRow() === 1) {
    const sampleModEntries = [
      ['MOD001', 'PNM089254990', 'Items', '3-Seater Fabric Sofa', '1', '2', 'Added (+1)'],
      ['MOD002', 'PNM089254990', 'Items', 'King Size Cot (Dismantling)', '1', '1', 'Modified'],
      ['MOD003', 'PNM089254990', 'Items', 'Double Door Refrigerator', '1', '1', 'Unchanged'],
      ['MOD004', 'PNM089254990', 'Locations', 'Drop Location', 'Olymbus, Ramanathapuram, Coimbatore', 'Sangam, Ramanathapuram, Coimbatore, Tamil Nadu 641045, India', 'Updated'],
      ['MOD005', 'PNM089254990', 'AddOns', 'Multi-layer Bubble Wrap Protection', 'Not Included', 'Included (+₹450)', 'Added'],
    ];
    sampleModEntries.forEach(r => modEntriesSheet.appendRow(r));
  }

  // 6. Setup OrderModifications Sheet
  let modSheet = getOrCreateSheet(ss, SHEET_MODIFICATIONS, [
    'booking_id',
    'items_json',
    'locations_json',
    'addons_json',
    'shifting_time_json',
  ]);

  if (modSheet.getLastRow() === 1) {
    compileModificationsFromEntries(ss);
  }

  // Upgrade Orders sheet with latest Packers & Movers / Transport booking columns
  upgradeOrdersSchema(ss);

  // 7. Setup Customers, Inventory, Vehicles & AccountSettings Sheets
  getOrCreateSheet(ss, SHEET_CUSTOMERS, CUSTOMER_HEADERS);
  getOrCreateSheet(ss, SHEET_INVENTORY, INVENTORY_HEADERS);

  let vehiclesSheet = getOrCreateSheet(ss, SHEET_VEHICLES, VEHICLE_HEADERS);
  if (vehiclesSheet.getLastRow() === 1) {
    const nowIso = new Date().toISOString();
    const sampleVehicles = [
      ['VEH-001', 'Tata Ace / 1 Ton', 250, 18, true, nowIso],
      ['VEH-002', 'Pickup / 1.5 Ton', 350, 22, true, nowIso],
      ['VEH-003', '14 Ft Truck', 650, 28, true, nowIso],
      ['VEH-004', '17 Ft Truck', 850, 34, true, nowIso],
      ['VEH-005', '19 Ft Truck', 1050, 40, true, nowIso],
    ];
    sampleVehicles.forEach(r => vehiclesSheet.appendRow(r));
  }

  let accountSettingsSheet = getOrCreateSheet(
    ss,
    SHEET_ACCOUNT_SETTINGS,
    ACCOUNT_SETTINGS_HEADERS
  );
  if (accountSettingsSheet.getLastRow() === 1) {
    accountSettingsSheet.appendRow([
      'default',
      'PackerSolutions Logistics Pvt. Ltd.',
      'packersolutions-logo.png',
      'Plot 42, Logistics Park, Sector 18, Gurugram, Haryana 122015',
      '06AABCP1234F1Z5',
      true,
      true,
      true,
      new Date().toISOString(),
    ]);
  }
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

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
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

function compileModificationsFromEntries(ss) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const entriesSheet = spreadsheet.getSheetByName(SHEET_MOD_ENTRIES);
  if (!entriesSheet) return;

  const entries = sheetToObjects(SHEET_MOD_ENTRIES);
  const grouped = {};

  entries.forEach(row => {
    const bookingId = String(row.booking_id || '').trim();
    if (!bookingId) return;

    if (!grouped[bookingId]) {
      grouped[bookingId] = { items: [], locations: [], addons: [], shiftingTime: [] };
    }

    const category = String(row.category || '').trim().toLowerCase();
    const title = String(row.item_or_field || '').trim();
    const prev = row.previous_value;
    const upd = row.updated_value;
    const change = row.change_or_status;

    if (category.includes('item')) {
      grouped[bookingId].items.push({
        item: title,
        previousQty: Number(prev) || 0,
        updatedQty: Number(upd) || 0,
        changeType: String(change || 'Modified'),
      });
    } else if (category.includes('location')) {
      grouped[bookingId].locations.push({
        field: title,
        previous: String(prev || ''),
        updated: String(upd || ''),
      });
    } else if (category.includes('addon')) {
      grouped[bookingId].addons.push({
        name: title,
        previous: String(prev || ''),
        updated: String(upd || ''),
        status: String(change || 'Active'),
      });
    } else if (category.includes('time') || category.includes('shift')) {
      grouped[bookingId].shiftingTime.push({
        field: title,
        previous: String(prev || ''),
        updated: String(upd || ''),
      });
    }
  });

  const modSheet = spreadsheet.getSheetByName(SHEET_MODIFICATIONS);
  if (!modSheet) return;

  const bookingIds = Object.keys(grouped);
  if (bookingIds.length === 0) return;

  const modData = modSheet.getDataRange().getValues();
  const existingRows = {};
  for (let r = 1; r < modData.length; r++) {
    const bId = String(modData[r][0] || '').trim();
    if (bId) existingRows[bId] = r + 1;
  }

  bookingIds.forEach(bId => {
    const g = grouped[bId];
    const rowValues = [
      bId,
      JSON.stringify(g.items),
      JSON.stringify(g.locations),
      JSON.stringify(g.addons),
      JSON.stringify(g.shiftingTime),
    ];
    if (existingRows[bId]) {
      modSheet.getRange(existingRows[bId], 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      modSheet.appendRow(rowValues);
    }
  });
}

function syncVendorWalletFromTransactions(ss, targetVendorId) {
  const spreadsheet = ss || SpreadsheetApp.getActiveSpreadsheet();
  const vendorsSheet = spreadsheet.getSheetByName(SHEET_VENDORS);
  const txnSheet = spreadsheet.getSheetByName(SHEET_TRANSACTIONS);
  if (!vendorsSheet || !txnSheet) return;

  const vendorData = vendorsSheet.getDataRange().getValues();
  const vHeaders = vendorData[0];
  const vIdIdx = vHeaders.indexOf('vendor_id');
  const vBalIdx = vHeaders.indexOf('wallet_balance');
  if (vIdIdx === -1 || vBalIdx === -1) return;

  const txnData = txnSheet.getDataRange().getValues();
  if (txnData.length < 2) return;
  const tHeaders = txnData[0];
  const tVendorIdx = tHeaders.indexOf('vendor_id');
  const tClosingIdx = tHeaders.indexOf('closing_balance');
  const tAmountIdx = tHeaders.indexOf('amount');
  const tTypeIdx = tHeaders.indexOf('type');

  for (let v = 1; v < vendorData.length; v++) {
    const vendorId = String(vendorData[v][vIdIdx] || '').trim();
    if (!vendorId) continue;
    if (targetVendorId && vendorId !== String(targetVendorId).trim()) continue;

    let currentWallet = Number(vendorData[v][vBalIdx]) || 0;
    for (let t = 1; t < txnData.length; t++) {
      if (String(txnData[t][tVendorIdx] || '').trim() !== vendorId) continue;
      const rawClosing = txnData[t][tClosingIdx];
      let amount = Number(txnData[t][tAmountIdx]) || 0;
      const type = String(txnData[t][tTypeIdx] || 'Debited').trim();

      if (type === 'Debited' && amount > 0) {
        amount = -amount;
        txnSheet.getRange(t + 1, tAmountIdx + 1).setValue(amount);
      } else if (type === 'Credited' && amount < 0) {
        amount = Math.abs(amount);
        txnSheet.getRange(t + 1, tAmountIdx + 1).setValue(amount);
      }

      if (rawClosing === '' || rawClosing === null || rawClosing === undefined) {
        currentWallet = currentWallet + amount;
        txnSheet.getRange(t + 1, tClosingIdx + 1).setValue(currentWallet);
        vendorsSheet.getRange(v + 1, vBalIdx + 1).setValue(currentWallet);
      }
    }
  }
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
    compileModificationsFromEntries(ss);
    syncVendorWalletFromTransactions(ss);
  } catch (syncErr) {}

  const admins = sheetToObjects(SHEET_ADMINS);
  const vendors = sheetToObjects(SHEET_VENDORS);
  const vendor = rawMobile
    ? (vendors.find(v => String(v.mobile || '').replace(/\D/g, '') === rawMobile) || null)
    : (vendors[0] || null);

  if (action === 'allData') {
    const orders = sheetToObjects(SHEET_ORDERS);
    const transactions = sheetToObjects(SHEET_TRANSACTIONS);
    const modifications = sheetToObjects(SHEET_MODIFICATIONS);
    const customers = sheetToObjects(SHEET_CUSTOMERS);
    const inventory = sheetToObjects(SHEET_INVENTORY);
    const vehicles = sheetToObjects(SHEET_VEHICLES);
    const accountSettingsRows = sheetToObjects(SHEET_ACCOUNT_SETTINGS);

    return jsonResponse({
      success: true,
      admins: admins,
      vendors: vendors,
      vendor: vendor,
      orders: orders,
      transactions: transactions,
      modifications: modifications,
      customers: customers,
      inventory: inventory,
      vehicles: vehicles,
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

      for (let i = 1; i < data.length; i++) {
        const rowMobile = String(data[i][mobileIdx] || '').replace(/\D/g, '');
        if (rowMobile === cleanMobile) {
          const savedOtp = otpIdx !== -1 ? String(data[i][otpIdx] || '').trim() : '';
          if (!submittedOtp || submittedOtp.length !== 4 || (savedOtp && savedOtp !== submittedOtp)) {
            return jsonResponse({ success: false, error: 'Invalid 4-digit OTP. Please try again.' });
          }

          const now = Date.now();
          const expiresAt = now + SESSION_DURATION_MS;
          const accessToken = 'at_ps_' + now + '_' + Utilities.getUuid().slice(0, 8);
          const refreshToken = 'rt_ps_' + now + '_' + Utilities.getUuid().slice(0, 12);

          if (tokenIdx !== -1) {
            sheet.getRange(i + 1, tokenIdx + 1).setValue(refreshToken);
          }
          if (expiryIdx !== -1) {
            sheet.getRange(i + 1, expiryIdx + 1).setValue(new Date(expiresAt).toISOString());
          }

          const vendorObj = {};
          headers.forEach((h, idx) => {
            vendorObj[h] = data[i][idx];
          });
          vendorObj.refresh_token = refreshToken;
          vendorObj.token_expires_at = new Date(expiresAt).toISOString();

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
          const savedToken = tokenIdx !== -1 ? String(data[i][tokenIdx] || '').trim() : '';
          if (savedToken && incomingRefresh && savedToken !== incomingRefresh) {
            return jsonResponse({ success: false, error: 'Session expired or invalidated. Please sign in again.' });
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
          case 'wallet_balance': return Number(v.wallet_balance) || 0;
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
            case 'wallet_balance': return Number(v.wallet_balance) || 0;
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
    // ACTION: appSheetWebhook (Transactions & Ledger sync)
    // -------------------------------------------------------------
    if (action === 'appSheetWebhook') {
      if (body.transaction) {
        const t = body.transaction;
        const txnSheet = getOrCreateSheet(ss, SHEET_TRANSACTIONS, [
          'txn_id',
          'vendor_id',
          'title',
          'reason_code',
          'booking_ref',
          'created_at',
          'closing_balance',
          'amount',
          'type',
        ]);
        txnSheet.appendRow([
          t.txn_id,
          t.vendor_id,
          t.title,
          t.reason_code,
          t.booking_ref,
          t.created_at,
          t.closing_balance,
          t.amount,
          t.type,
        ]);

        // Also update the vendor's wallet_balance directly if closing_balance was provided
        if (t.vendor_id && t.closing_balance !== undefined && t.closing_balance !== '') {
          const vendorsSheet = ss.getSheetByName(SHEET_VENDORS);
          if (vendorsSheet) {
            const vData = vendorsSheet.getDataRange().getValues();
            const vHeaders = vData[0];
            const vIdIdx = vHeaders.indexOf('vendor_id');
            const vBalIdx = vHeaders.indexOf('wallet_balance');
            if (vIdIdx !== -1 && vBalIdx !== -1) {
              for (let i = 1; i < vData.length; i++) {
                if (String(vData[i][vIdIdx]).trim() === String(t.vendor_id).trim()) {
                  vendorsSheet.getRange(i + 1, vBalIdx + 1).setValue(Number(t.closing_balance));
                  break;
                }
              }
            }
          }
        }
      }
      compileModificationsFromEntries(ss);
      syncVendorWalletFromTransactions(ss, body.vendor_id);
      return jsonResponse({
        success: true,
        syncedAt: new Date().toISOString(),
      });
    }

    // -------------------------------------------------------------
    // ACTION: Customer Master CRUD (createCustomer, updateCustomer, deleteCustomer)
    // -------------------------------------------------------------
    if ((action === 'createCustomer' || action === 'updateCustomer') && body.customer) {
      const c = body.customer;
      const sheet = getOrCreateSheet(ss, SHEET_CUSTOMERS, CUSTOMER_HEADERS);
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
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, customer: c });
    }

    if (action === 'deleteCustomer' && body.customer_id) {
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
      return jsonResponse({ success: true, deleted_id: body.customer_id });
    }

    // -------------------------------------------------------------
    // ACTION: Inventory Master CRUD (createInventoryItem, updateInventoryItem, deleteInventoryItem)
    // -------------------------------------------------------------
    if ((action === 'createInventoryItem' || action === 'updateInventoryItem') && body.item) {
      const it = body.item;
      const sheet = getOrCreateSheet(ss, SHEET_INVENTORY, INVENTORY_HEADERS);
      const data = sheet.getDataRange().getValues();
      let rowIdx = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(it.item_id).trim()) {
          rowIdx = i + 1;
          break;
        }
      }
      const rowValues = [
        it.item_id,
        it.name || '',
        Number(it.volume_cft) || 0,
        Boolean(it.active !== false),
        it.updated_at || new Date().toISOString(),
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, item: it });
    }

    if (action === 'deleteInventoryItem' && body.item_id) {
      const sheet = ss.getSheetByName(SHEET_INVENTORY);
      if (sheet) {
        const data = sheet.getDataRange().getValues();
        for (let i = 1; i < data.length; i++) {
          if (String(data[i][0]).trim() === String(body.item_id).trim()) {
            sheet.deleteRow(i + 1);
            break;
          }
        }
      }
      return jsonResponse({ success: true, deleted_id: body.item_id });
    }

    // -------------------------------------------------------------
    // ACTION: Vehicle Master CRUD (createVehicle, updateVehicle, deleteVehicle)
    // -------------------------------------------------------------
    if ((action === 'createVehicle' || action === 'updateVehicle') && body.vehicle) {
      const vh = body.vehicle;
      const sheet = getOrCreateSheet(ss, SHEET_VEHICLES, VEHICLE_HEADERS);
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
      ];
      if (rowIdx !== -1) {
        sheet.getRange(rowIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      return jsonResponse({ success: true, vehicle: vh });
    }

    if (action === 'deleteVehicle' && body.vehicle_id) {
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
      return jsonResponse({ success: true, deleted_id: body.vehicle_id });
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
