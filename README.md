# PERSONAL FINANCE — Professional Offline-First Money Management Application

A production-quality, offline-first personal banking and wealth management application engineered for multi-decade durability (10–20+ years). Built with high-precision decimal-safe integer paise arithmetic, client-side WebCrypto encryption, Dexie.js IndexedDB persistence, and a soft neumorphic clean design system.

---

## 🌟 Key Features

1. **Design System & Visual Architecture**
   - High-end banking UI combining **Minimal Clean (Design 4)** and **Soft Neumorphic (Design 2)**.
   - Tailored soft shadows, subtle inset glows, rounded cards (`rounded-3xl`), and smooth transitions.
   - Light, Dark, and System Default themes with user preference persistence.
   - Responsive design for Desktop, Tablet, Android, and iOS.

2. **Main Dashboard (Matches Reference UI)**
   - **Hero Savings Card**: Dynamic calculation of **Total Current Savings** with 3D vector wallet, gold coins, and growth charts.
   - **Financial Summary Cards**:
     - *Total Savings* (Available liquid balance)
     - *Investments* (Current mark-to-market value)
     - *Total Profit* (Unrealized gains + realized monthly profit)
     - *Monthly Expenses* (Current calendar month outflows)
   - **Quick Actions**: Add Income, Add Expense, My Wallets, Investments.
   - **Feature Shortcuts**: Global Search, Audit History, Backup & Export, Analytics & Reports, Savings Goals.

3. **Multi-User Local Authentication & Security**
   - True multi-user profile switcher with complete data isolation.
   - Salted PBKDF2 (SHA-256 with 100,000 iterations) master password hashing via native WebCrypto API.
   - Configurable inactivity auto-lock (2m, 5m, 15m, 30m, never) with session unlock prompt.
   - No passwords or sensitive hashes stored in plaintext or unencrypted cookies.

4. **Wallets & Account Management**
   - Default accounts: SBI YONO, PhonePe, Google Pay, Cash, Paytm, FamPay + unlimited custom wallets.
   - **Wallet-to-Wallet Transfers**: Zero double-counting (transfers are strictly tracked without affecting income or expense).
   - Per-wallet transaction ledger, balance reconciliations, and archival.

5. **Savings Goals Module**
   - Unlimited savings goals with target amounts, dates, and priorities.
   - **Financial Rule**: Allocating funds from a wallet to a savings goal reserves money without counting as an expense.
   - Goal completion celebrations with confetti animations (`canvas-confetti`).

6. **Investments & Wealth Tracking**
   - Equities, ETFs, Physical & Digital Gold (24K, 22K), Silver, and Mutual Funds.
   - Multiple purchases, average cost basis calculation, and partial selling with realized profit/loss.
   - 100% offline manual market price updater.

7. **Recharge & Vehicle Management**
   - **Mobile & Wi-Fi**: SIM validity days countdown, operator tracking, customer ID, and renewal alerts.
   - **Vehicles & Fuel**: Cars, bikes, scooters, petrol/diesel fuel logs, odometer tracking, and average rate/mileage metrics.

8. **Recurring Obligations**
   - Daily, weekly, monthly, and yearly recurring bills (Netflix, Wi-Fi, rent, gym).
   - **Safety First**: Wallets are never deducted silently; execution requires explicit confirmation.

9. **Analytics & Global Search**
   - Recharts visual charts: Monthly Income vs Expense comparison, category-wise donut chart, and asset allocation.
   - Universal search across transactions, categories, wallets, notes, and dates.
   - Monthly interactive financial calendar with color-coded day markers.

10. **Audit Trail & Recycle Bin**
    - Tamper-evident immutable audit log of all creations, updates, deletions, and state diffs.
    - Soft-delete with safe wallet balance rollbacks upon deletion and re-application upon restoration.

11. **Backup, Export & Multi-Decade Portability**
    - Full unencrypted JSON database export.
    - Password-protected **AES-256-GCM encrypted backup files** (`.pfenc`).
    - Schema-validated database restore with safety confirmation dialog.
    - CSV exports for spreadsheets (Excel / Google Sheets).
    - Formatted printable PDF financial statements.

---

## 🚀 Installation & Local Setup

### Prerequisites
- Node.js (v18.0.0 or higher)
- npm or pnpm

### Quick Start
```bash
# 1. Clone or navigate to the project directory
cd "c:/Users/Shrey Patel/Downloads/Personal Money"

# 2. Install dependencies
npm install

# 3. Run development server
npm run dev

# 4. Open in your browser
# Navigate to http://localhost:3000
```

---

## 🧪 Running Unit Tests

The test suite validates financial calculation precision, Indian numbering system currency formatting, and floating-point paise conversions:

```bash
npm run test
```

---

## 🔒 Backup & Restore Workflow

### Creating a Backup
1. Navigate to **Backup & Export** from the sidebar or dashboard.
2. For an unencrypted backup, click **Download Full Database (.json)**.
3. For maximum privacy, enter a passphrase under **AES-256 Encrypted Backup** and click **Download Encrypted Backup (.pfenc)**.
4. Save the file to an external drive, USB key, or cloud storage.

### Restoring on Another Device
1. Open the application on the new device.
2. Navigate to **Backup & Export**.
3. Under **Restore Database**, select your `.json` or `.pfenc` backup file.
4. If encrypted, provide the master passphrase.
5. Confirm the restore in the dialog. All accounts, goals, and history will be loaded instantly.

---

## 📱 Offline PWA Usage
- You can add this web app to your home screen on Android (via Chrome menu -> "Install App") or iOS (via Safari Share -> "Add to Home Screen").
- The application stores all data locally in your browser's IndexedDB and functions completely without an internet connection.

---

## ☁️ Deploying to Vercel for Thousands of Users ($0 / Free Tier)

This app is engineered so **thousands of users can use it on Vercel Hobby at $0/month** without hitting server or database paywalls:

1. **Zero-Server Core Ledger**: Every user's wallets, transactions, investments, budgets, and encrypted backups live locally in their browser's IndexedDB (`Dexie.js`). Normal daily usage triggers **0 serverless function invocations** and **0 database queries**.
2. **Code-Split Bundles + Immutable Edge Cache (`vercel.json` + `public/sw.js`)**:
   - Vendor chunks (`react`, `dexie`, `recharts`, `lucide-react`, `date-fns`) and secondary routes are lazy-loaded and cached with `immutable` 1-year headers + Service Worker Cache-First (`0` repeat-visit asset requests), staying well inside Vercel Hobby's **100 GB/month bandwidth** and **1M edge requests/month** limits.
3. **Optional Free-Tier E2EE Cloud Sync (`api/sync/[vaultId]/[action].ts`)**:
   - Deploy immediately to Vercel with zero database configuration (**Local-First + Zero-Server `.pfsync` Encrypted File Sync**), OR attach a free **Upstash Redis** store via Vercel Marketplace (`KV_REST_API_URL` & `KV_REST_API_TOKEN`) for online multi-device sync.
   - Sync payloads are **gzip-compressed + AES-256-GCM encrypted** client-side, capped at 512 KB / 50 envelopes per vault with a 14-day TTL, and stored in 1 Redis list per vault (`LRANGE` / `RPUSH`) to minimize command usage.
4. **Automatic Quota Guard & Limit Fallback**:
   - Background sync throttles polls (5-min visible interval, 2-min focus cooldown, debounced push on edit) and uses `BroadcastChannel` for instant multi-tab sync at zero server cost.
   - If the free-tier relay hits rate or daily command limits (`429` / `503`), a circuit breaker pauses background requests automatically and users can keep syncing anytime via **Zero-Server `.pfsync` Encrypted Files** or a custom relay URL.
