# Gsglobal Logistics Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: Sender/receiver phone numbers (`sphone`, `rphone`), sender name (`sender`), and delivery street address (`addr`) exist ONLY in `/shipments/{shipmentId}` and are strictly restricted to verified active staff/managers/admins. Public tracking queries `/tracking/{shipmentId}` by exact waybill ID (`get` only, never `list`).
2. **Waybill Integrity**: Every waybill ID matches `^E[0-9]{11}$`. Public online creation (`src == "online"`) must start at `status == 0` with exactly 1 event, server timestamps (`createdAt == request.time`, `updatedAt == request.time`), and atomic creation of the corresponding `/tracking/{shipmentId}` document.
3. **Immutable Audit Fields**: `id`, `src`, `created`, and `createdAt` on shipments, and `id`, `createdBy`, `createdAt` on manifests, cannot be modified after creation.
4. **RBAC Enforcement**: Roles (`staff`, `manager`, `admin`) are stored in `/staff/{staffId}` keyed by normalized lowercase email, verified only when `request.auth.token.email_verified == true`. Staff cannot escalate their own role. Only admins can add/update/remove staff or change company logo settings.
5. **Manifest State Machine**: Manifests transition `Open -> Dispatched -> Arrived`. Staff without `manager` or `admin` role cannot create or dispatch manifests.
6. **Terminal Delivery Protection**: Once a shipment reaches `status == 6` (Delivered), non-admin staff cannot regress status backward; only admins can override terminal states.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated `get` on `/shipments/E12345678901` -> **PERMISSION_DENIED** (PII protected).
2. Unauthenticated `list` on `/tracking` -> **PERMISSION_DENIED** (prevents waybill scraping).
3. Online booking creating `/shipments/E12345678901` with `status: 6` (Delivered) -> **PERMISSION_DENIED**.
4. Online booking creating `/shipments/E12345678901` with ghost field `isAdminApproved: true` -> **PERMISSION_DENIED** (`hasOnly` blocks shadow fields).
5. Online booking creating `/shipments/BAD-ID` (non-conforming ID) or 2KB ID -> **PERMISSION_DENIED**.
6. Online booking without atomic `/tracking/{shipmentId}` creation -> **PERMISSION_DENIED** (`existsAfter` check).
7. Unverified email token (`email_verified: false`) matching admin email reading `/shipments` -> **PERMISSION_DENIED**.
8. `staff` role user attempting to `create` or `update` `/manifests/TRIP-ABC` -> **PERMISSION_DENIED**.
9. `staff` role user attempting to `create` `/staff/attacker_gmail_com` with `role: "admin"` -> **PERMISSION_DENIED**.
10. `staff` role user attempting to regress a `status == 6` delivered shipment back to `status: 2` -> **PERMISSION_DENIED**.
11. `manager` role user attempting to overwrite `/settings/logo` -> **PERMISSION_DENIED**.
12. `staff` user injecting a 1.5MB string into `pod` or `addr` -> **PERMISSION_DENIED** (size caps enforced).
