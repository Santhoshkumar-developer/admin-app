# PackerSolutions Google Spreadsheet & AppSheet Admin Backend Guide

This directory contains:
1. **[`google-apps-script.js`](./google-apps-script.js)** — The 1-click Google Apps Script backend that initializes all **6 Google Sheet tabs** (`Admins`, `Vendors`, `Transactions`, `Orders`, `ModificationEntries`, `OrderModifications`), compiles AppSheet child rows into Partner App JSON, syncs wallet balances, and serves the real-time JSON API for the **PackerSolutions Partner App**.
2. **[`APPSHEET_ADMIN_PORTAL_GUIDE.md`](./APPSHEET_ADMIN_PORTAL_GUIDE.md)** — The complete step-by-step guide to creating the **standalone Google AppSheet Admin Portal** (with separate Admin Login via the `Admins` tab, Dispatch Board, Vendor KYC Manager, Wallet Ledger, and Inline Order Modifications editor).

---

## 1-Click Deployment Steps (Takes < 2 Minutes)

1. **Create a Blank Google Sheet**:
   - Open [https://sheets.new](https://sheets.new) in your browser and name it `PackerSolutions Vendor Backend`.
2. **Open Apps Script**:
   - In the top menu bar, click **Extensions** → **Apps Script**.
3. **Paste the Backend Script**:
   - Copy the entire contents of [`google-apps-script.js`](./google-apps-script.js) and paste it into `Code.gs`, replacing any existing code. Click **Save** (`Ctrl+S`).
4. **Auto-Generate the 6 Sheets & Seed Data**:
   - In the Apps Script toolbar dropdown at the top, select **`setupPackerSolutionsDatabase`** and click **Run**.
   - Grant the script permission to manage your spreadsheet when prompted.
   - Switch back to your Google Sheet tab — you will see **6 automatically created and populated tabs**:
     - `Admins` (Admin accounts & roles for the standalone Google AppSheet Admin Portal: `Super Admin`, `Dispatch Manager`, `Finance Admin`)
     - `Vendors` (Vendor profile `Karuneswaran K`, mobile `6092455237`, wallet `-38922`, deposit `5000 / 30000`)
     - `Transactions` (Penalty & Order Payout ledger entries with automatic `closing_balance` & `wallet_balance` sync)
     - `Orders` (All 11 completed orders + status filters `Available`, `Unassigned`, `Upcoming`, `Completed`)
     - `ModificationEntries` (AppSheet relational child table with `IsPartOf = TRUE` under `Orders` so admins can add/edit `Items`, `Locations`, `AddOns`, and `ShiftingTime` rows without writing raw JSON)
     - `OrderModifications` (Auto-compiled JSON consumed by the Partner App)
5. **Deploy as a Web App API**:
   - Click **Deploy** (top right) → **New deployment**.
   - Select type: **Web app**.
   - Set **Execute as**: `Me`.
   - Set **Who has access**: `Anyone`.
   - Click **Deploy** and copy the generated **Web App URL** (`https://script.google.com/macros/s/.../exec`).
6. **Connect the Partner Mobile App (`vendor-app`)**:
   - On the **Login Screen** of the PackerSolutions Partner App, tap **"Google Spreadsheet API Connection"** (or set `EXPO_PUBLIC_GOOGLE_SHEETS_API_URL` in `.env`) and paste your Web App URL.
7. **Launch the Standalone AppSheet Admin Portal**:
   - In your Google Sheet, click **Extensions → AppSheet → Create an app** and follow **[`APPSHEET_ADMIN_PORTAL_GUIDE.md`](./APPSHEET_ADMIN_PORTAL_GUIDE.md)**.
