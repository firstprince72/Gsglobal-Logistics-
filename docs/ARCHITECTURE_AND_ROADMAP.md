# Gsglobal Logistics: Cross-Platform Architecture, Roadmap & Unified CI/CD Plan

## 1. Cross-Platform Technical Architecture
To ship simultaneously across **Web**, **iOS**, and **Android** with a single shared domain model and real-time PostgreSQL persistence:

### Layer 1: Shared Backend & Relational Core (Cloud Run + Cloud SQL PostgreSQL)
- **API Tier**: Express.js (`server.ts`) exposing REST endpoints (`/api/tracking/:id`, `/api/shipments`, `/api/manifests`, `/api/users`, `/api/intel/route`).
- **Database Tier**: Cloud SQL for PostgreSQL managed via Drizzle ORM (`src/db/schema.ts`), storing `shipments`, `shipment_events`, `manifests`, `manifest_shipments`, `staff_members`, `users`, and `app_settings`.
- **Identity & RBAC**: Firebase Authentication (Google Sign-In) issuing short-lived JWT ID tokens verified server-side via `firebase-admin` (`src/middleware/auth.ts`). Roles (`staff`, `manager`, `admin`) are enforced in PostgreSQL.
- **Search Grounding**: Server-side `@google/genai` (`gemini-4-hydrogen`) with `{ googleSearch: {} }` powering `/api/intel/route` so dispatchers and customers receive live highway corridor advisories without ever exposing `GEMINI_API_KEY` to mobile or web clients.

### Layer 2: Cross-Platform Client Strategy (PWA + React Native / Flutter Parity)
- **Immediate Simultaneous Launch (Installed PWA)**: `vite-plugin-pwa` with Workbox precaching, iOS `apple-touch-icon.png` + `viewport-fit=cover`, Android `maskable` 512x512 icon, and in-app install guidance (`usePWAInstall`).
- **Native Store Packaging Path**:
  - **Option A — React Native (Expo EAS)**: Share TypeScript types (`src/types/logistics.ts`), LGA dataset (`src/data/nigeriaLgas.ts`), fee logic, and `platformConfig.ts` in a monorepo `packages/shared`, rendering native screens in `apps/mobile` (`expo-camera` for barcode/POD capture, `expo-secure-store` for token storage, `react-native-web` or Vite for Web).
  - **Option B — Flutter**: Single Dart codebase (`lib/`) compiling to iOS IPA, Android AAB, and Web WASM/JS, consuming the exact same `/api/*` REST contract, Firebase Auth SDK (`firebase_auth`), and `mobile_scanner` + `image_picker` plugins.

---

## 2. Delivery Roadmap (4 Phases)
1. **Phase 1 — Core Web & Installable PWA (Complete in Current Build)**:
   - Cloud SQL PostgreSQL schema & Drizzle repository
   - Public shipment tracking, booking, Code-39 waybill generator, and 774 LGA coverage
   - Google Search-grounded route intelligence
   - Staff operations console (Overview, Scanner, Shipments, Manifests, RBAC Users, Logo Settings)
   - iOS/Android/Web PWA installability & offline indicator
2. **Phase 2 — Native Hardware & Store Packaging (Weeks 1–2)**:
   - Wrap with Capacitor or Expo/Flutter shell for native App Store & Play Store distribution
   - Native camera barcode scanning (`AVCaptureMetadataOutput` / ML Kit) and background push notifications (FCM/APNs) for delivery milestones
3. **Phase 3 — Offline Sync Queue & Driver Mode (Weeks 3–4)**:
   - IndexedDB / SQLite local write queue for rural LGA deliveries without cellular coverage, reconciling automatically upon reconnect
4. **Phase 4 — Payment & Automated Dispatch Webhooks (Weeks 5–6)**:
   - Server-verified Nigerian payment gateway webhooks (Paystack/Flutterwave) tied atomically to `shipments.fee` and automated SMS/WhatsApp waybill notifications.

---

## 3. Clean Configuration Management System
All configuration is strictly partitioned by **Trust Boundary** and **Platform Target** (see `src/config/platformConfig.ts`):

| Layer | Examples | Storage & Injection | Included in Client Binary? |
| :--- | :--- | :--- | :--- |
| **Build-Time Public Config** | `VITE_API_BASE_URL`, `VITE_APP_ENV` | `.env.staging`, `.env.production`, CI/CD build args | Yes (safe public metadata) |
| **Scoped Identity Client Config** | `firebase-applet-config.json` (`GoogleService-Info.plist` on iOS, `google-services.json` on Android) | Platform build resources | Yes (restricted by bundle ID / domain) |
| **Server-Only Secrets** | `GEMINI_API_KEY`, `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD` | GCP Secret Manager / Cloud Run env vars | **Never** (isolated to `server.ts`) |
| **CI/CD Signing & Store Keys** | Apple `.p12` / App Store Connect API `.p8`, Android Keystore `.jks`, Play Store JSON, Vercel/Netlify token | GitHub Actions Encrypted Secrets | **Never** |

---

## 4. Unified CI/CD Pipeline Setup (App Store + Play Store + Vercel/Netlify)
See `.github/workflows/unified-deploy.yml` for the ready-to-use multi-target workflow:
1. **Quality Gate (`validate`)**: Runs `npm ci`, TypeScript check (`npm run lint`), Drizzle schema check, and `npm run build`.
2. **Web Deploy (`deploy-web`)**: Pushes `dist/` to **Vercel** (`amondnet/vercel-action`) or **Netlify** (`nwtgck/actions-netlify`) and deploys the API server to Cloud Run.
3. **iOS Release (`build-ios`)**: Runs on `macos-15`, injects `GoogleService-Info.plist` and public env vars, builds signed `.ipa` with Fastlane `gym` / Xcode, and uploads to **Apple App Store Connect / TestFlight** via App Store Connect API Key (`APP_STORE_KEY_ID`, `APP_STORE_ISSUER_ID`, `APP_STORE_PRIVATE_KEY`).
4. **Android Release (`build-android`)**: Runs on `ubuntu-latest` with JDK 17, decodes the upload keystore (`ANDROID_KEYSTORE_BASE64`), runs `./gradlew bundleRelease` (or `eas build --platform android`), and publishes the signed `.aab` to **Google Play Console** (`r0adkll/upload-google-play`) on the `internal` or `production` track.
