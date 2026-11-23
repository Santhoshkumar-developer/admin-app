# PackerSolutions Standalone Admin Portal — Google AppSheet Setup Guide

This guide walks you through turning your **PackerSolutions Vendor Backend** Google Spreadsheet into a **standalone Google AppSheet Admin Portal** (Web & Mobile App) with **dedicated Admin Login & Role Security**, while keeping the **PackerSolutions Partner App** (`vendor-app`) strictly for partners/vendors.

---

## Architecture Overview

| Application | Target Users | Login Mechanism | Underlying Sheet Tabs |
| :--- | :--- | :--- | :--- |
| **AppSheet Admin Portal** (Standalone Web & AppSheet Mobile App) | Operations Admins, Dispatch Managers, Finance Admins | Google Sign-In verified against the **`Admins`** sheet (`USEREMAIL()`) | `Admins`, `Vendors`, `Orders`, `Transactions`, `ModificationEntries` |
| **PackerSolutions Partner App** (`e:\vendor-app` React Native / Expo) | Fleet Vendors / Shifting Partners (`Karuneswaran K`, etc.) | Registered 10-Digit Mobile + 4-Digit SMS Auto-OTP (`Vendors` sheet) | Reads `Vendors`, `Orders`, `Transactions`, `OrderModifications` |

---

## Step 1: Initialize the 6-Tab Google Spreadsheet

1. Open your Google Spreadsheet (or create a new one at [https://sheets.new](https://sheets.new) named **`PackerSolutions Vendor Backend`**).
2. Click **Extensions → Apps Script**.
3. Copy the entire contents of [`backend/google-apps-script.js`](./google-apps-script.js) into `Code.gs` and press **Save (`Ctrl+S`)**.
4. In the top toolbar dropdown, select **`setupPackerSolutionsDatabase`** and click **Run**.
5. Switch back to your spreadsheet — you will see **6 automatically created and populated tabs**:
   - **`Admins`**: Admin accounts (`admin_id`, `email`, `mobile`, `name`, `role`, `active`, `created_at`) — **Automatically includes your own Google account email as `ADM001` (`Super Admin`)**.
   - **`Vendors`**: Partner profiles, KYC status (`active`), tier (`Bronze Vendor`), wallet balance (`-38922`), and security deposit (`5000 / 30000`).
   - **`Transactions`**: Wallet ledger entries (`Debited` penalties and `Credited` payouts).
   - **`Orders`**: Shifting bookings (`Available`, `Unassigned`, `Upcoming`, `Completed`).
   - **`ModificationEntries`**: Normalized child rows (`Items`, `Locations`, `AddOns`, `ShiftingTime`) for editing order revisions cleanly inside AppSheet forms.
   - **`OrderModifications`**: Auto-compiled JSON consumed by the Partner Mobile App.

---

## Step 2: Generate the Standalone AppSheet Admin App

1. Inside your Google Spreadsheet, click **Extensions → AppSheet → Create an app**.
2. AppSheet will open in a new tab and automatically import your spreadsheet tables.
3. In the left sidebar of the AppSheet Editor, click **Data (cylinder icon)** and ensure these **5 tables** are added to the app:
   - `Admins` (Adds, Updates, Deletes allowed)
   - `Vendors` (Adds, Updates, Deletes allowed)
   - `Orders` (Adds, Updates, Deletes allowed)
   - `Transactions` (Adds, Updates allowed)
   - `ModificationEntries` (Adds, Updates, Deletes allowed)
   *(Note: You do not need to expose `OrderModifications` in the AppSheet UI because `google-apps-script.js` automatically compiles `ModificationEntries` into `OrderModifications` JSON!)*

---

## Step 3: Configure Separate Admin Login & Role-Based Security

Because Partners use the Expo Mobile App (`vendor-app`) and Admins use this standalone AppSheet app, lock down AppSheet so **only active Admins in the `Admins` sheet** can access it:

### 3.1 Require Sign-In
1. In the AppSheet Editor left sidebar, go to **Security (shield icon) → Require Sign-In**.
2. Turn ON **Require user signin**.

### 3.2 Apply Security Filter to Restrict Access to Registered Admins
For each table (`Vendors`, `Orders`, `Transactions`, `ModificationEntries`), expand the table under **Data → Table settings → Security → Security filter** and paste:

```text
IN(USEREMAIL(), SELECT(Admins[email], [active] = TRUE))
```

### 3.3 Role-Based Permissions (`Super Admin` vs `Dispatch Manager` vs `Finance Admin`)
In the `Admins` table, the `role` column supports three roles:
- `Super Admin` — Full access to `Admins`, `Vendors`, `Orders`, `Transactions`, and `ModificationEntries`.
- `Dispatch Manager` — Can create/edit `Orders` and `ModificationEntries`, and view `Vendors`.
- `Finance Admin` — Can create/edit `Transactions` and update `Vendors` wallet/deposit fields.

To restrict editing of the `Admins` table to `Super Admin` only, set **`Admins` → Are updates allowed?** to the expression:

```text
IF(
  LOOKUP(USEREMAIL(), "Admins", "email", "role") = "Super Admin",
  "ALL_CHANGES",
  "READ_ONLY"
)
```

---

## Step 4: Configure Table Keys, Labels, Refs & Formulas

In **Data → Columns**, configure each table as follows:

### 4.1 `Admins` Table
| Column | Type | Key? | Label? | Configuration / Formula |
| :--- | :--- | :---: | :---: | :--- |
| `admin_id` | `Text` | ✅ | | **Initial value**: `"ADM" & UPPER(LEFT(UNIQUEID(), 4))` |
| `email` | `Email` | | | Required |
| `mobile` | `Phone` | | | 10-digit mobile number |
| `name` | `Name` | | ✅ | Required |
| `role` | `Enum` | | | Values: `Super Admin`, `Dispatch Manager`, `Finance Admin` |
| `active` | `Yes/No` | | | **Initial value**: `TRUE` |
| `created_at` | `DateTime` | | | **Initial value**: `NOW()` |

### 4.2 `Vendors` Table (5-Stage Partner Onboarding & KYC Management)
| Column | Type | Key? | Label? | Configuration / Formula |
| :--- | :--- | :---: | :---: | :--- |
| `vendor_id` | `Text` | ✅ | | **Initial value**: `"VND" & UPPER(LEFT(UNIQUEID(), 4))` |
| `mobile` | `Phone` | | | Partner login mobile number (e.g., `6092455237`) |
| `name` | `Name` | | ✅ | Partner display name (e.g., `Karuneswaran K`) |
| `legal_name` | `Text` | | | KYC Legal Name |
| `trade_name` | `Text` | | | Trade / Business Name (e.g., `KKM P&M (MB)`) |
| `active` | `Yes/No` | | | **Initial value**: `FALSE` (Only `TRUE` once approved and activated by Admin) |
| `tier` | `Enum` | | | Values: `Bronze Vendor`, `Silver Vendor`, `Gold Vendor` |
| `wallet_balance` | `Price` | | | Currency symbol `₹`, **Initial value**: `0` |
| `security_deposit_required` | `Price` | | | **Initial value**: `30000` |
| `security_deposit_paid` | `Price` | | | **Initial value**: `0` |
| `support_phone` | `Phone` | | | **Initial value**: `"+918000123456"` |
| `owner_name` | `Name` | | | Owner / Managing Director Name |
| `business_type` | `Enum` | | | Values: `Sole Proprietorship`, `Partnership`, `Private Limited`, `LLP`, `Individual` |
| `registered_address` | `LongText` | | | Complete registered office address |
| `operating_locations` | `LongText` | | | JSON array or comma-separated list of operating hubs (`Coimbatore, Salem, Tiruppur`) |
| `vehicle_types` | `LongText` | | | JSON array or list of vehicles (`Tata Ace / 1 Ton, 14ft Eicher / Canter`) |
| `crew_capacity` | `Number` | | | Number of trained packers and movers (e.g. `4`, `6`) |
| `service_types` | `LongText` | | | JSON array or list of services (`Home Relocation, Office Shifting`) |
| `documents_json` | `LongText` | | | JSON string of uploaded documents with verification status |
| `onboarding_status` | `Enum` | | | Values: `Pending Verification`, `Approved`, `Correction Requested`, `Rejected` (**Initial value**: `"Pending Verification"`) |
| `admin_notes` | `LongText` | | | Internal admin audit & review notes |
| `correction_remarks` | `LongText` | | | Specific correction instructions sent to partner |
| `reviewed_by` | `Name` | | | Admin reviewer name |
| `reviewed_at` | `DateTime` | | | Timestamp of review decision |
| `is_activated` | `Yes/No` | | | **Initial value**: `FALSE` (Controls partner app order acceptance) |
| `last_otp` | `Text` | | | *Show_If*: `FALSE` (Managed by Apps Script Auth) |
| `refresh_token` | `Text` | | | *Show_If*: `FALSE` (Managed by Apps Script Auth) |
| `token_expires_at` | `Text` | | | *Show_If*: `FALSE` (Managed by Apps Script Auth) |

### 4.3 `Orders` Table (Dispatch & Order Management)
| Column | Type | Key? | Label? | Configuration / Formula |
| :--- | :--- | :---: | :---: | :--- |
| `booking_id` | `Text` | ✅ | ✅ | **Initial value**: `"PNM0" & RANDBETWEEN(10000000, 99999999)` |
| `vendor_id` | `Ref` | | | **Source table**: `Vendors` (Dropdown of Partners by Name) |
| `status` | `Enum` | | | Values: `Available`, `Unassigned`, `Upcoming`, `Completed` |
| `trip_datetime` | `Text` | | | e.g., `Wed, 10 Jun 2026 10:00 am` |
| `package_name` | `Enum` | | | Values: `Micro Shifting`, `1 BHK Small`, `1 BHK Medium`, `2 BHK Small`, `2 BHK Medium`, `3 BHK Small`, `3 BHK Medium` (Allow other values = `TRUE`) |
| `service_category` | `Enum` | | | Values: `Default`, `Premium`, `Intercity` (**Initial value**: `"Default"`) |
| `distance_km` | `Number` | | | Distance in KM |
| `is_long_distance` | `Yes/No` | | | **Initial value**: `[distance_km] >= 50` |
| `vendor_payout` | `Price` | | | Partner payout in `₹` |
| `quoted_amount` | `Price` | | | Customer quoted amount in `₹` |
| `amount_to_collect` | `Price` | | | Collectible amount on delivery in `₹` |
| `supervisor_name` | `Text` | | | Supervisor name (leave blank or `"null"` if unassigned) |
| `pickup_address` | `LongText` | | | Full pick-up address |
| `pickup_meta` | `Text` | | | Format: `1 \| Lift Absent \| 50 Meters` |
| `drop_address` | `LongText` | | | Full drop address |
| `drop_meta` | `Text` | | | Format: `4 \| Lift Absent \| 50 Meters` |
| `has_modification` | `Yes/No` | | | **Initial value**: `COUNT([Related ModificationEntries]) > 0` |

### 4.4 `ModificationEntries` Table (Inline Order Modifications Editor)
Setting `booking_id` as a `Ref` to `Orders` with **`IsPartOf = TRUE`** embeds an **"Add / Edit Modification Entries"** child table directly inside the `Orders` form in AppSheet!

| Column | Type | Key? | Label? | Configuration / Formula |
| :--- | :--- | :---: | :---: | :--- |
| `entry_id` | `Text` | ✅ | | **Initial value**: `"MOD" & UPPER(LEFT(UNIQUEID(), 5))` (*Show_If*: `FALSE`) |
| `booking_id` | `Ref` | | | **Source table**: `Orders`, **Is a part of? (`IsPartOf`)**: ✅ **`TRUE`** |
| `category` | `Enum` | | | Values: `Items`, `Locations`, `AddOns`, `ShiftingTime` |
| `item_or_field` | `Text` | | ✅ | Item name (e.g. `3-Seater Fabric Sofa`) or field name (e.g. `Drop Floor & Lift`) |
| `previous_value` | `Text` | | | Previous quantity (e.g. `1`) or previous value (e.g. `10 Boxes`) |
| `updated_value` | `Text` | | | Updated quantity (e.g. `2`) or updated value (e.g. `15 Boxes (+₹300)`) |
| `change_or_status` | `Enum` | | | Values: `Added (+1)`, `Modified`, `Unchanged`, `Updated`, `Added`, `Upgraded`, `Active`, `Rescheduled` (Allow other values = `TRUE`) |

### 4.5 `Transactions` Table (Wallet & Penalty Ledger)
| Column | Type | Key? | Label? | Configuration / Formula |
| :--- | :--- | :---: | :---: | :--- |
| `txn_id` | `Text` | ✅ | | **Initial value**: `"TXN" & RANDBETWEEN(1000, 9999)` |
| `vendor_id` | `Ref` | | | **Source table**: `Vendors` |
| `title` | `Text` | | ✅ | **Initial value**: `IF([type] = "Debited", "VendorPenalty for " & [booking_ref] & "_" & [reason_code] & "_" & [txn_id] & " Created", "VendorOrderPayout for " & [booking_ref] & " Settled")` |
| `reason_code` | `Enum` | | | Values: `Delay / App not used`, `Order Settlement Deduction`, `Partner Order Payout`, `Security Deposit Adjustment` (Allow other values = `TRUE`) |
| `booking_ref` | `Ref` | | | **Source table**: `Orders` |
| `created_at` | `Text` | | | **Initial value**: `TEXT(NOW(), "ddd dd mmm yyyy hh:mm am/pm")` |
| `type` | `Enum` | | | Values: `Debited`, `Credited` |
| `amount` | `Price` | | | Enter negative for `Debited` (e.g. `-500`) or positive for `Credited` (e.g. `10940`) |
| `closing_balance` | `Price` | | | **Initial value**: `[vendor_id].[wallet_balance] + [amount]` |

---

## Step 5: Create the 4 Primary AppSheet Admin Views

In the left sidebar, click **Views (phone/layout icon)** and create these 4 primary navigation tabs:

1. **Dispatch Board (`Orders`)**:
   - **For this data**: `Orders`
   - **View type**: `Deck` or `Table`
   - **Group by**: `status` (`Ascending`), then `trip_datetime`
   - **Primary header**: `booking_id`
   - **Secondary header**: `package_name`
   - **Summary column**: `vendor_payout`
2. **Vendors & KYC (`Vendors`)**:
   - **For this data**: `Vendors`
   - **View type**: `Deck` or `Card`
   - **Primary header**: `name`
   - **Secondary header**: `trade_name`
   - **Summary column**: `wallet_balance`
   -*(Opening any Vendor automatically shows their **Related Orders** and **Related Transactions** inline!)*
3. **Wallet Ledger (`Transactions`)**:
   - **For this data**: `Transactions`
   - **View type**: `Table`
   - **Group by**: `type` (`Debited` / `Credited`)
4. **Admin Team (`Admins`)**:
   - **For this data**: `Admins`
   - **View type**: `Table`
   - **Display → Show if**: `LOOKUP(USEREMAIL(), "Admins", "email", "role") = "Super Admin"`

---

## Step 6: Configure 1-Click Admin Actions & Wallet Sync Bot

In the left sidebar, click **Actions (lightning bolt icon)** to add 1-click buttons on orders and vendors:

### Action 1: Move Order to `Upcoming`
- **For a record of this table**: `Orders`
- **Do this**: `Data: set the values of some columns in this row`
- **Set these columns**: `status` = `"Upcoming"`
- **Only if this condition is true**: `IN([status], {"Available", "Unassigned"})`

### Action 2: Issue ₹500 Delay Penalty (from an Order)
- **For a record of this table**: `Orders`
- **Do this**: `Data: add a new row to another table using values from this row`
- **Table to add to**: `Transactions`
- **Set these columns**:
  - `txn_id` = `"TXN" & RANDBETWEEN(1000, 9999)`
  - `vendor_id` = `[vendor_id]`
  - `booking_ref` = `[booking_id]`
  - `reason_code` = `"Delay / App not used"`
  - `type` = `"Debited"`
  - `amount` = `-500`
  - `title` = `"VendorPenalty for " & [booking_id] & "_Delay/App not used Created"`
  - `created_at` = `TEXT(NOW(), "ddd dd mmm yyyy hh:mm am/pm")`

### Action 3: Settle Order Payout (Credit Vendor Wallet)
- **For a record of this table**: `Orders`
- **Do this**: `Data: add a new row to another table using values from this row`
- **Table to add to**: `Transactions`
- **Set these columns**:
  - `txn_id` = `"TXN" & RANDBETWEEN(1000, 9999)`
  - `vendor_id` = `[vendor_id]`
  - `booking_ref` = `[booking_id]`
  - `reason_code` = `"Partner Order Payout"`
  - `type` = `"Credited"`
  - `amount` = `[vendor_payout]`
  - `title` = `"VendorOrderPayout for " & [booking_id] & " Settled"`
  - `created_at` = `TEXT(NOW(), "ddd dd mmm yyyy hh:mm am/pm")`

### Automation Bot: Instant Partner App Sync (`appSheetWebhook`)
While `google-apps-script.js` automatically compiles `ModificationEntries` and recalculates `Vendors.wallet_balance` whenever the Partner App fetches data (`doGet`), you can also add an AppSheet Bot for instant spreadsheet updates:
1. Go to **Automation (robot icon) → Bots → + New Bot**.
2. **Event**: `Data change` on `Transactions` or `ModificationEntries` (`All changes`).
3. **Step → Run a task → Call a webhook**:
   - **URL**: Paste your deployed Google Apps Script Web App URL (`https://script.google.com/macros/s/.../exec`)
   - **HTTP Verb**: `POST`
   - **HTTP Content Type**: `JSON`
   - **Body**:
     ```json
     {
       "action": "appSheetWebhook",
       "eventType": "appSheetDataChange"
     }
     ```
