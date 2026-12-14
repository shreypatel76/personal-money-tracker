# Security Audit & Remediation Report (`SECURITY_AUDIT_REPORT.md`)

**Application:** Personal Finance (`personal-finance-app` v1.0.0 / `RupeeTrack`)  
**Workspace:** `c:\Users\Shrey Patel\Downloads\Personal Money`  
**Audit Date:** 2026-12-13  
**Assessment Methodology:** White-box static analysis, three-perspective manual security review (Ethical Penetration Tester, Source Code Auditor, Infrastructure Auditor), local runtime checks, automated unit/security testing, and dependency vulnerability auditing.

> **Disclaimer on Assurance:** No application can be claimed "100% secure." This report reflects only the source code, configurations, build artifacts, dependency tree, and tests observed at the time of inspection under the documented scope and testing limitations.

---

## 1. Executive Summary

A full-scope security audit was performed across the Personal Finance offline-first web/PWA client, its cryptographic synchronization layer, local LAN HTTP/Vite relay servers, Vercel serverless API endpoints, Cloudflare Worker relay, and third-party dependencies.

Before remediation, the audit confirmed **14 distinct security findings** (`5 High`, `5 Medium`, `3 Low`, `1 Informational`), including:
- Stored/export XSS and XML injection in Phone QR HTML data-URI exports (`SEC-001`)
- Prototype key collision / relay DoS via `vaultId` (`__proto__`, `constructor`, `prototype`) in Node/Vite/API relay handlers (`SEC-002`)
- Unauthenticated sync push/pull endpoints vulnerable to envelope eviction DoS and ephemeral in-memory rate-limit bypass (`SEC-003`)
- Plaintext financial snapshots persisted to `localStorage` during sync rollback preparation (`SEC-004`)
- Missing `userId` ownership enforcement in Dexie database restores, sync merges, and `FinanceContext` CRUD operations (`SEC-005`)
- Missing `Content-Security-Policy` (CSP) and `Strict-Transport-Security` (HSTS), permissive `*.local` / wildcard `*` CORS, and default `0.0.0.0` binding (`SEC-006`)
- Unvalidated pairing relay redirection via QR fragment `r=` parameter (`SEC-007`)
- Ephemeral in-memory brute-force lockout, weak 4-character password floor, non-constant-time hash check, and legacy plaintext vault secret fallback (`SEC-008`)
- CSV / Excel XML formula injection (`SEC-009`)
- Negative brokerage/fee financial input bypass (`SEC-010`)
- Dynamic `Function(...)` evaluator in QuickAdd calculator (`SEC-011`)
- Unvalidated `image/*` (including SVG) profile avatar uploads (`SEC-012`)
- 6 `npm audit` advisories (`2 Critical, 1 High, 3 Moderate`) inside test/dev dependencies (`SEC-013`)
- Hygiene improvements around SVG `dangerouslySetInnerHTML` QR sinks (`SEC-014`)

Following user approval, **Phase 7 Remediation** and **Phase 8 Verification** were executed across frontend, cryptographic, API, relay, build, and dependency layers:
- **Tests:** `7/7` test files and `48/48` tests pass (`Vitest v5.1.2`).
- **Build & Typechecks:** `tsc && vite build` compiles cleanly (`2104 modules`, `0` errors), strict TypeScript checks pass on `api/*.ts` (`0` errors), and `node --check` passes on `server.cjs`, `worker/sync-worker.js`, and `public/prepaint.js`.
- **Dependencies:** Upgrading `vitest` to `^5.1.2` cleared all dependency advisories (`npm audit`: **`0 vulnerabilities`**).

---

## 2. Application Architecture

Personal Finance uses an offline-first browser persistence model backed by an optional zero-knowledge encrypted relay:

1. **Client UI & State Layer (`src/`):** React 18 SPA bundled with Vite and PWA Service Worker (`public/sw.js`). Application state lives in `AuthContext.tsx` and `FinanceContext.tsx`.
2. **Client Database Layer (`src/db/index.ts`):** Dexie.js 4 (`PersonalFinanceDB`, versions 1–3, 18 object stores) in browser IndexedDB, plus `localStorage` / `sessionStorage` for session identity, settings preferences, wrapped vault secrets, and encrypted pre-sync rollback snapshots.
3. **Cryptographic & Sync Layer (`src/services/`):**
   - Local profile authentication via PBKDF2-SHA256 (`100,000` iterations) with native WebCrypto (`crypto.ts`) and pure-TS LAN HTTP fallback (`cryptoPolyfill.ts`).
   - E2EE cross-device synchronization using AES-256-GCM + optional `gzip` pre-compression (`syncCrypto.ts`), atomic LWW conflict resolution (`conflictEngine.ts`), deterministic ledger balance recomputation (`balanceRecomputer.ts`), QR `#p=2` PIN-wrapped key exchange (`vaultManager.ts`), and zero-server `.pfsync` file sync.
4. **Relay Transport Layer (Optional Multi-Device Sync):**
   - **Production (Vercel):** Serverless functions under `api/` backed by Upstash Redis / Vercel KV REST (`KV_REST_API_*` / `UPSTASH_REDIS_REST_*`).
   - **Local / Self-Hosted:** Node static + relay server (`server.cjs`), Vite dev middleware (`vite.config.ts`), or Cloudflare Worker (`worker/sync-worker.js`).

---

## 3. Technology Stack

| Layer | Technologies Identified |
|---|---|
| Frontend | React `18.3.1`, TypeScript `5.7.2`, Tailwind CSS `3.4.16`, Recharts `2.15.0`, Lucide Icons, `canvas-confetti`, Vite `6.0.3` (`6.4.6`) |
| Persistence | Dexie.js `4.0.11` (IndexedDB), `localStorage`, `sessionStorage`, PWA Cache (`personal-finance-shell-v7`) |
| Cryptography | WebCrypto (`PBKDF2`, `AES-GCM`, `SHA-256`) + pure-TS fallback (`cryptoPolyfill.ts`) |
| Cloud / API | Vercel Serverless Functions (`api/`), Upstash Redis / Vercel KV REST, Cloudflare Worker KV (`worker/sync-worker.js`) |
| Tooling | Vitest `5.1.2` (upgraded from `^2.1.8`), Node.js HTTP (`server.cjs`), PostCSS, Autoprefixer |

---

## 4. Attack-Surface Inventory

| Surface | Endpoints / Entry Points / Storage | Auth Model Before Remediation |
|---|---|---|
| **Vercel Serverless API** | `GET /api/health`, `POST /api/sync/:vaultId/push`, `GET /api/sync/:vaultId/pull` | Unauthenticated `vaultId` path token; per-instance memory rate limiting |
| **Local / LAN Servers** | `server.cjs`, `vite.config.ts` (`/__pf_network_info`, `/api/sync/:vaultId/push|pull`) | Unauthenticated relay; plain object indexing; `0.0.0.0` bind in `server.cjs` |
| **Cloudflare Worker Relay** | `worker/sync-worker.js` (`/api/sync/:vaultId/push|pull`) | Unauthenticated; `Access-Control-Allow-Origin: '*'` |
| **Client Authentication** | `AuthScreen.tsx`, `LockScreen.tsx`, `AuthContext.tsx` | Local profile PBKDF2 / Quick PIN; in-memory lockout; 4-char password minimum |
| **Database & File Imports** | `DataCenterSection.tsx` (`.json`/`.pfenc` restore), `OfflineSyncSection.tsx` (`.pfsync`), `ProfileSection.tsx` (`image/*` avatar), `FinanceContext.tsx` | Missing `userId` ownership checks on shared IndexedDB mutations & JSON restores |
| **Exports & QR Payloads** | `phoneQrExport.ts`, `excelExport.ts`, CSV export, `qrCode.ts`, `vaultManager.ts` (`#p=2` URL fragment parser) | Unescaped HTML/XML/script JSON interpolation; unescaped CSV formulas; unvalidated `r=` URL |
| **Deployment & Headers** | `vercel.json`, `index.html`, `.env.example`, `.gitignore` | No CSP/HSTS; inline boot `<script>` in `index.html`; zero hardcoded secrets |

---

## 5. Three Independent Agent Summaries

*(Note: Automated `research` subagents stopped with API `429 RESOURCE_EXHAUSTED` quota errors during Phase 2; all three independent review tracks were therefore executed directly and systematically across source code, configurations, and tests.)*

### Agent 1 — Ethical Penetration Tester Summary
- Exploited unescaped HTML/script contexts in `phoneQrExport.ts` using `</script><script>alert(1)</script>` and `<img src=x onerror=...>` payloads.
- Demonstrated prototype property collisions (`__proto__`, `constructor`) crashing Vite relay lookup (`!store[vaultId] -> list.some`) and polluting JSON relay dictionaries.
- Identified unauthenticated `vaultId` overwrite/eviction DoS (`50` dummy pushes evicting real encrypted envelopes) and spoofable `x-forwarded-for` rate-limit bypasses.
- Proved page refresh bypassed React `useRef` brute-force throttling in `AuthContext.tsx`, and demonstrated cross-profile overwrite via shared IndexedDB `id` collisions during JSON restore or `FinanceContext` calls.
- Demonstrated Excel formula triggers (`=`, `+`, `-`, `@`) and negative brokerage charges crediting phantom proceeds in investment modals.

### Agent 2 — Source Code Security Auditor Summary
- Flagged plaintext dump of full wallets, transactions, goals, investments, and settings into `localStorage` (`pf-pre-sync-backup-${userId}`) inside `syncEngine.ts`.
- Audited `crypto.ts` (PBKDF2 100k + AES-GCM; identified non-constant-time hash comparison `===`) and `vaultManager.ts` (identified legacy plaintext fallback key `pf-vault-secret-${userId}` and unvalidated `r=` QR relay URLs).
- Identified `Function(...)` usage in `QuickAddSheet.tsx`, `accept="image/*"` accepting raw SVG uploads in `ProfileSection.tsx`, `dangerouslySetInnerHTML` QR sinks, and lack of server/service-layer numeric/ownership assertions across `FinanceContext.tsx`.
- Verified **0 hardcoded secrets, API keys, or credentials** across source and config files.

### Agent 3 — Infrastructure & Dependency Auditor Summary
- Audited `vercel.json` (found strong Edge cache controls and `nosniff`/`SAMEORIGIN`/`no-referrer`/`Permissions-Policy`, but missing `Content-Security-Policy` and `Strict-Transport-Security`).
- Audited `server.cjs` (cleartext `0.0.0.0:3000` bind, wildcard `*.local` CORS, missing CSP, prototype-unsafe JSON file load) and `worker/sync-worker.js` (`Access-Control-Allow-Origin: '*'`, unbounded KV keys).
- Ran `npm audit` and discovered **6 advisories** (`2 Critical`, `1 High`, `3 Moderate`) in dev/test tooling (`tinypool`, `@vitest/mocker`, nested `esbuild`/`vite`/`vite-node` under `vitest ^2.1.8`) and **0 advisories** in production dependencies.

---

## 6. Total Vulnerabilities Discovered & Severity Distribution

| Severity | Count | Findings |
|---|---|---|
| Critical | 0 | — |
| High | 5 | `SEC-001`, `SEC-002`, `SEC-003`, `SEC-004`, `SEC-005` |
| Medium | 5 | `SEC-006`, `SEC-007`, `SEC-008`, `SEC-009`, `SEC-010` |
| Low | 3 | `SEC-011`, `SEC-012`, `SEC-013` |
| Informational | 1 | `SEC-014` |
| **Total** | **14** | `5 High, 5 Medium, 3 Low, 1 Info` |

*(Note: While two nested test-runner dependencies carried upstream Critical advisories in `npm audit`, they were devDependencies excluded from production browser/serverless bundles and thus classified under `SEC-013 [LOW]` in application risk impact, now remediated to 0 advisories.)*

---

## 7–11. Detailed Findings, Remediation & Verification Evidence

| ID | Vulnerability & Initial Severity | Primary Affected Files / Endpoints | Recommended & Applied Remediation |
|---|---|---|---|
| `SEC-001` | **XSS & XML Injection in Phone QR Data-URI Export** (`HIGH`) | `src/utils/phoneQrExport.ts`, `src/components/settings/categories/DataCenterSection.tsx` | Added `escapeHtml`, `safeJsonForScriptTag` (`<`, `>`, `&`, line separators escaped as Unicode), client-side `escXml`/`escCsv` inside generated script, and spreadsheet formula neutralization. |
| `SEC-002` | **Prototype Key Collision & Relay DoS via `vaultId`** (`HIGH`) | `api/_lib/relayStore.ts`, `server.cjs`, `vite.config.ts`, `worker/sync-worker.js` | Blocked reserved JS prototype keys (`__proto__`, `constructor`, `prototype`, etc.) in `isValidVaultId`, replaced plain objects with null-prototype dictionaries (`Object.create(null)` + `hasOwnProperty`), and reduced LAN push cap to `2 MB`. |
| `SEC-003` | **Unauthenticated Sync Relay & Ephemeral Rate Limit Bypass** (`HIGH`) | `api/sync/[vaultId]/[action].ts`, `api/_lib/relayStore.ts`, `src/services/syncCrypto.ts`, `src/services/syncAdapter.ts`, `src/services/syncEngine.ts`, `server.cjs`, `vite.config.ts`, `worker/sync-worker.js` | Implemented deterministic zero-knowledge `deriveRelayAuthToken` + `X-Sync-Auth` header bound on first vault push (`SET ... NX EX` / `pf:auth:<vaultId>`) using constant-time SHA-256 verification; added Upstash-backed `checkDistributedRateLimit` and trusted proxy IP extraction (`x-vercel-forwarded-for`, `cf-connecting-ip`, `x-real-ip`). |
| `SEC-004` | **Plaintext Pre-Sync Financial Backup in `localStorage`** (`HIGH`) | `src/services/syncEngine.ts`, `src/context/AuthContext.tsx` | Encrypted `createPreSyncBackup` snapshots with `encryptData(..., vaultSecret)`, removed writes when `vaultSecret` is absent, and purged snapshots on `logout()`. |
| `SEC-005` | **Cross-Profile Record Overwrite & Missing `userId` Ownership Checks** (`HIGH`) | `src/context/FinanceContext.tsx`, `src/components/settings/categories/DataCenterSection.tsx`, `src/services/syncEngine.ts` | Added `assertOwnedRecord` + `sanitizePartialUpdate` across all wallet, transaction, goal, investment, recharge, vehicle, recurring, and recycle-bin mutations; stripped prototype keys, stamped `userId`, and aborted cross-profile `id` collisions via `.bulkGet()` in JSON restore and sync merge. Also stripped `passwordHash`/`salt` from `.json` backup metadata. |
| `SEC-006` | **Missing CSP / HSTS & Permissive Server/CORS Defaults** (`MEDIUM`) | `vercel.json`, `index.html`, `public/prepaint.js`, `public/sw.js`, `server.cjs`, `worker/sync-worker.js` | Extracted inline `<script>` to `/prepaint.js` (precached in SW v7); added strict `Content-Security-Policy` (`script-src 'self'`) & HSTS in `vercel.json`; added CSP + strict CORS to `server.cjs` (binding `127.0.0.1` by default unless `HOST` or `--lan`); replaced `*` CORS in `sync-worker.js` with allowlist rules. |
| `SEC-007` | **Untrusted Pairing Relay Redirection via QR `r=`** (`MEDIUM`) | `src/services/vaultManager.ts`, `src/components/modals/IncomingPairModal.tsx`, `src/components/settings/categories/OfflineSyncSection.tsx` | Added `validateRelayUrl` enforcing `https:` (HTTP restricted strictly to loopback/RFC1918 LAN/`.local`), blocking `169.254.0.0/16` metadata IPs, `0.0.0.0`, embedded credentials, and non-HTTP(S) schemes; added explicit user confirmation warning for external relays in `IncomingPairModal.tsx`. |
| `SEC-008` | **Weak Auth Controls, Plaintext Secret Fallback & Timing Check** (`MEDIUM`) | `src/services/crypto.ts`, `src/context/AuthContext.tsx`, `src/services/vaultManager.ts`, `src/pages/AuthScreen.tsx`, `src/components/settings/categories/SecuritySection.tsx` | Added `constantTimeEqual` in `verifyPassword`; persisted brute-force lockout counters across reloads (`localStorage`); removed passive legacy plaintext `localStorage` secret fallback in `getSessionVaultSecret`; raised master passphrase minimum to `8` chars (`6` preserved for auto-created paired profiles; optional 4–6 digit Quick PIN retained for UX). |
| `SEC-009` | **Spreadsheet CSV & Excel XML Formula Injection** (`MEDIUM`) | `src/utils/excelExport.ts`, `src/components/settings/categories/DataCenterSection.tsx` | Implemented shared `sanitizeSpreadsheetFormulaCell` & `escapeCsvCell` neutralizing leading `=`, `+`, `-`, `@`, `\t`, `\r` (and leading control/whitespace prefixes) across CSV and SpreadsheetML exports. |
| `SEC-010` | **Negative Investment Charges & Unchecked Financial Inputs** (`MEDIUM`) | `src/components/modals/InvestmentModal.tsx`, `src/components/modals/SellInvestmentModal.tsx`, `src/components/modals/ChangeGoalWalletModal.tsx`, `src/context/FinanceContext.tsx` | Blocked negative `chargesPaise` and excessive sell fees (`charges > gross`), rejected non-numeric/malformed goal transfer text, and enforced central `assertPositiveFinite` / `assertNonNegativeFinite` guards in `FinanceContext`. |
| `SEC-011` | **Dynamic `Function(...)` in QuickAdd Calculator** (`LOW`) | `src/ui/QuickAddSheet.tsx` | Replaced `Function(...)` with a bounded deterministic recursive-descent parser (`evaluateMathExpression`) supporting `+`, `-`, `*`, unary signs, and decimals. |
| `SEC-012` | **Unsanitized `image/*` Avatar Data-URI Upload** (`LOW`) | `src/components/settings/categories/ProfileSection.tsx` | Restricted input & MIME validation strictly to PNG, JPEG, and WebP backed by binary magic-byte header verification, rejecting SVGs and spoofed non-raster uploads. |
| `SEC-013` | **DevDependency Security Advisories** (`LOW`) | `package.json`, `package-lock.json` | Upgraded `vitest` from `^2.1.8` to `^5.1.2` (`npm audit` now reports `0 vulnerabilities`). |
| `SEC-014` | **QR SVG `dangerouslySetInnerHTML` Sink Hygiene** (`INFO`) | `src/components/QrCodeSvg.tsx`, `src/utils/qrCode.ts`, `DevicePairingModal.tsx`, `DataCenterSection.tsx` | Added declarative `<QrCodeSvg />` JSX renderer and removed both `dangerouslySetInnerHTML` calls; added hex-color validation in `generateQRCodeSVG`. |

---

## 12. Files Modified & Created

### Modified Files
- `api/_lib/relayStore.ts`
- `api/sync/[vaultId]/[action].ts`
- `index.html`
- `package.json`, `package-lock.json`
- `public/sw.js`
- `server.cjs`
- `src/components/modals/ChangeGoalWalletModal.tsx`
- `src/components/modals/DevicePairingModal.tsx`
- `src/components/modals/IncomingPairModal.tsx`
- `src/components/modals/InvestmentModal.tsx`
- `src/components/modals/SellInvestmentModal.tsx`
- `src/components/settings/categories/DataCenterSection.tsx`
- `src/components/settings/categories/OfflineSyncSection.tsx`
- `src/components/settings/categories/ProfileSection.tsx`
- `src/components/settings/categories/SecuritySection.tsx`
- `src/context/AuthContext.tsx`
- `src/context/FinanceContext.tsx`
- `src/pages/AuthScreen.tsx`
- `src/services/crypto.ts`
- `src/services/syncAdapter.ts`
- `src/services/syncCrypto.ts`
- `src/services/syncEngine.ts`
- `src/services/vaultManager.ts`
- `src/services/vercelSync.test.ts`
- `src/ui/QuickAddSheet.tsx`
- `src/utils/excelExport.ts`, `src/utils/excelExport.test.ts`
- `src/utils/phoneQrExport.ts`, `src/utils/phoneQrExport.test.ts`
- `src/utils/qrCode.ts`
- `vercel.json`
- `vite.config.ts`
- `worker/sync-worker.js`

### Created Files
- `public/prepaint.js`
- `src/components/QrCodeSvg.tsx`
- `src/services/securityControls.test.ts`
- `SECURITY_AUDIT_REPORT.md`

---

## 13. Tests & Verification Commands Executed (Post-Final-Edit)

| Check / Command | Scope | Result |
|---|---|---|
| `npm.cmd test -- --run` (`Vitest v5.1.2`) | Unit, crypto, sync convergence, export sanitization, relay auth, URL & math parser tests | **7 test files passed, 48/48 tests passed** (`3.36s`) |
| `npm.cmd run build` (`tsc && vite build`, `Vite v6.4.6`) | Frontend TypeScript strict check & production bundle | **Passed (`0` errors, `2104 modules`, `11.90s`)** |
| `npx.cmd tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --strict --skipLibCheck api/health.ts api/_lib/relayStore.ts "api/sync/[vaultId]/[action].ts"` | Strict TypeScript verification on Vercel API endpoints | **Passed (`0` errors)** |
| `node --check server.cjs; node --check worker/sync-worker.js; node --check public/prepaint.js` | Syntax check on local server, Cloudflare Worker, and CSP prepaint script | **Passed (`0` errors)** |
| `Select-String` static sink scan (`src/`, `api/`, `worker/`, `public/`) | Confirm removal of `dangerouslySetInnerHTML` and `Function(...)` | **Passed (`0` active DOM/eval sinks)** |
| `npm.cmd audit` | Dependency advisory scan (`201 packages` audited) | **Passed (`found 0 vulnerabilities`)** |

---

## 14. Retest Results Matrix

| ID | Status | Verification Evidence |
|---|---|---|
| `SEC-001` | **FIXED AND VERIFIED** | `src/utils/phoneQrExport.test.ts` (`4/4` passing, testing script breakout `<img src=x>` & XML/script escaping) + Vite build |
| `SEC-002` | **FIXED AND VERIFIED** | `vercelSync.test.ts` & `securityControls.test.ts` verify `400 INVALID_VAULT_ID` for `__proto__`, `constructor`, `prototype`, `hasOwnProperty`; API `tsc` + `node --check` passed |
| `SEC-003` | **FIXED AND VERIFIED** | `vercelSync.test.ts` verifies `401 UNAUTHORIZED` on missing/mismatched `X-Sync-Auth` and tests `HttpSyncAdapter` header injection against mocked Upstash KV |
| `SEC-004` | **FIXED BUT NOT VERIFIED** | Source code encrypts via `encryptData` and clears on `logout()`, and `encryptData`/`decryptData` round-trips cleanly in `securityControls.test.ts`; live browser `localStorage`/IndexedDB E2E flow not executed |
| `SEC-005` | **FIXED BUT NOT VERIFIED** | Ownership & collision guards implemented across `FinanceContext.tsx`, `DataCenterSection.tsx`, `syncEngine.ts` and compiled cleanly via `tsc`; multi-profile browser Dexie E2E integration tests not present/executed |
| `SEC-006` | **FIXED AND VERIFIED** | Inspected `vercel.json`, `index.html`, `public/prepaint.js`, `public/sw.js`, `server.cjs`, `worker/sync-worker.js` + syntax & build verification passed (live Vercel HTTP header check untested) |
| `SEC-007` | **FIXED AND VERIFIED** | `securityControls.test.ts` verifies SSRF/metadata/protocol rejections (`169.254.169.254`, `javascript:`, public `http://`) and external relay flagging |
| `SEC-008` | **PARTIALLY FIXED** | `constantTimeEqual` / `verifyPassword` verified in `securityControls.test.ts`; persistent lockout + 8-char passphrase minimum + plaintext secret fallback removal compiled cleanly; optional 4–6 digit Quick PIN retained for UX, and browser `AuthContext` reload lockout test not run |
| `SEC-009` | **FIXED AND VERIFIED** | `excelExport.test.ts` (`5/5` passing) & `phoneQrExport.test.ts` verify `=`, `+`, `-`, `@`, `\t` neutralization |
| `SEC-010` | **FIXED BUT NOT VERIFIED** | Negative charges & non-finite guards implemented in investment/goal modals and `FinanceContext.tsx` and compiled via `tsc`; React UI/Dexie E2E form submission tests not executed |
| `SEC-011` | **FIXED AND VERIFIED** | `securityControls.test.ts` tests arithmetic evaluation and static scan confirms `0` `Function(` calls remain |
| `SEC-012` | **FIXED BUT NOT VERIFIED** | Magic-byte raster validation implemented in `ProfileSection.tsx` and compiled via `tsc`; browser file upload test not executed |
| `SEC-013` | **FIXED AND VERIFIED** | `npm.cmd audit` executed post-upgrade returns **`found 0 vulnerabilities`** |
| `SEC-014` | **FIXED AND VERIFIED** | Static `Select-String` confirms `0` `dangerouslySetInnerHTML` usages remain; `QrCodeSvg.tsx` compiles cleanly |

---

## 15. Remaining Risks & Accepted Architectural Trade-offs

1. **Client-Side Browser Trust Model:** Because Personal Finance operates offline-first with user credentials verified locally against browser storage, a local attacker with unrestricted access to an unlocked OS session or browser DevTools can inspect IndexedDB or unlocked `sessionStorage` (`active_user_id`, unlocked session vault secret while unlocked). Locking (`LockScreen`) or signing out (`logout`) mitigates session secret exposure.
2. **Optional 4–6 Digit Quick Numeric PIN:** Retained intentionally when enabled by the user in Settings for Lock Screen convenience (`SEC-008`); protected by persisted exponential backoff throttling (`15s` up to `300s` after 5 failed attempts).
3. **TOFU (Trust-On-First-Use) Sync Auth Model:** The first push for a brand-new random UUID `vaultId` claims its `X-Sync-Auth` SHA-256 hash on the relay. An attacker cannot hijack an active vault once initialized, though using high-entropy UUIDv4 vault IDs remains essential.
4. **LAN Pairing over Cleartext HTTP (`--lan`):** Phone QR syncing on a local home Wi-Fi IP (`server.cjs --lan` / Vite dev server) operates over `http://` when TLS certificates are unavailable on LAN, though vault secrets in QR links use `#p=2` URL fragments (not sent in HTTP requests) wrapped with an ephemeral PIN and AES-256-GCM encrypted change batches.

---

## 16. Untested Components

- Live deployed Vercel production environment (live edge CDN headers, TLS termination, and live Upstash Redis REST pipeline calls).
- Live Cloudflare Worker KV execution (`worker/sync-worker.js`).
- End-to-end headless browser tests (Playwright/jsdom with full IndexedDB `PersonalFinanceDB` runtime) exercising `AuthContext` reload lockout, `FinanceContext` multi-profile IDOR rejection, and `ProfileSection` binary avatar file upload.
- Dynamic SAST/DAST external binaries (`semgrep`, `gitleaks`, `trivy`, `nmap`, `owasp-zap`), which were not installed in the assessment environment.

---

## 17. Heuristic Security Assessment Score & Production Readiness

**Heuristic Security Score:** **84 / 100** *(Pre-remediation heuristic baseline: ~52 / 100)*

**Scoring Methodology (Explicitly Defined, Not a Guarantee):**
- Cryptography & Key Management (`20/25`): AES-256-GCM + 100k PBKDF2 + PIN-wrapped `#p=2` pairing + constant-time comparisons + encrypted rollback snapshots (`-5` due to client-side local storage trust boundaries & optional 4–6 digit Quick PIN).
- Input Validation, XSS & Output Encoding (`18/20`): Strict CSP, JSX QR rendering, script-safe JSON encoding, HTML/XML/CSV escaping, recursive-descent calculator (`-2` lacking automated browser DOM E2E suite).
- Relay & API Security (`18/20`): `X-Sync-Auth` SHA-256 TOFU protection, prototype-key rejection, distributed rate limiting, tightened CORS (`-2` pending live Upstash/Vercel E2E probe).
- Profile Isolation & Financial Logic (`15/20`): Central ownership checks, restore/sync collision checks, non-negative charge validation (`-5` pending runtime Dexie integration test suite).
- Dependencies & Headers (`13/15`): `0` npm audit advisories, HSTS + strict CSP + `no-cache`/`no-store` (`-2` external LAN `http://` pairing fallback when explicitly enabled).

**Coverage Limitations:** Score is derived from static source audit, TypeScript compilation, production bundle build, `npm audit`, and `48` unit/security tests (including mocked Upstash KV responses); dynamic browser E2E and live cloud pentesting were not conducted.

**Production Readiness Recommendation:**  
**READY FOR CONTROLLED PRODUCTION DEPLOYMENT ON VERCEL** (with Upstash Redis environment variables configured via Vercel dashboard or zero-server `.pfsync` mode), provided:
1. Run `vercel.json` CSP/HSTS verification against the deployed preview URL before promoting to production.
2. When using local LAN syncing via `server.cjs`, enable `--lan` only on trusted private Wi-Fi networks and keep default loopback binding (`127.0.0.1`) otherwise.
3. Add a browser E2E test suite (e.g., Playwright) in future iterations to continuously verify IndexedDB multi-profile isolation and CSP compliance.

---

## Continuous Security Monitoring Protocol (Phase 10)

Whenever adding features, packages, API endpoints, auth logic, IndexedDB tables, environment variables, or deployment headers:
1. Re-run `npm test -- --run`, `npm run build`, and `npm audit`.
2. Re-verify strict API types (`tsc --noEmit` on `api/`), `X-Sync-Auth` coverage on new relay routes, `assertOwnedRecord` / `userId` scoping on new Dexie mutations, and absence of unsafe DOM sinks (`dangerouslySetInnerHTML`, raw inline `<script>`, unescaped HTML/CSV/XML exports).
