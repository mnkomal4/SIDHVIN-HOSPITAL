# Security Specification & Payload-First Security TDD — Sidhvin Hospital Firestore

## 1. Data Invariants
1. **Strict PII Isolation**:
   - `/appointments/{bookingCode}` (`patientName`, `patientMobile`, `patientEmail`, `patientAge`, `additionalMessage`), `/enquiries/{enquiryId}` (`name`, `mobile`, `email`, `message`), `/notifications/{notificationId}`, `/admins/{uid}`, and `/adminInvites/{inviteId}` MUST NEVER be publicly readable (`get` or `list`).
   - Public slot availability uses `/slotLocks/{lockId}` (non-PII: only `lockId`, `doctorId`, `appointmentDate`, `appointmentSlot`, `bookingCode`, `status`, `createdAt`).
   - Public booking status lookup uses `/appointmentStatus/{bookingCode}` (non-PII: masked name + SHA-256 `verificationHash` + schedule/status; `allow list` forbidden to non-bootstrapped admins).
2. **Atomic Booking Guarantee (`existsAfter`)**:
   - Public `create` on `/appointments/{bookingCode}` MUST occur inside an atomic `writeBatch` alongside `/slotLocks/{slotLockId}` and `/appointmentStatus/{bookingCode}` (and optional `/notifications/{notificationId}`).
   - `/slotLocks/{lockId}` forbids `update`, preventing double-booking of the same doctor + date + slot.
3. **Public Catalog Read Only**:
   - `/settings/hospital`, `/departments/{id}`, `/doctors/{id}` (strictly NO doctor photograph fields), and `/gallery/{id}` only permit writes by verified hospital administrators (`isAdmin()`), and public `list` is restricted to `resource.data.isActive == true` (except `isBootstrappedAdmin()`).
4. **Validation Blueprints & Temporal Integrity**:
   - Every `create` and `update` calls a standalone `isValid[Entity]` helper with `keys().hasAll(...)`, `keys().hasOnly(...)`, `.size()` bounds on every string/list, regex patterns, and `request.time` timestamp enforcement.
5. **Email Spoofing & RBAC Guard**:
   - `isBootstrappedAdmin()` requires `request.auth.token.email_verified == true && request.auth.token.email == 'mnkomal4@gmail.com'`.
   - Self-registration in `/admins/{uid}` is forbidden unless backed by a valid active `/adminInvites/{inviteId}` matching `request.auth.token.email` and `role`.

---

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Appointment Create (`adminNotes` or `isVerified` ghost field)** -> `PERMISSION_DENIED`.
2. **State Shortcutting on Appointment Create (`status: "Confirmed"`)** -> `PERMISSION_DENIED`.
3. **Orphan Appointment Without Atomic SlotLock** (creating `/appointments/{bookingCode}` without creating `/slotLocks/{slotLockId}` in the same batch) -> `PERMISSION_DENIED` (`existsAfter` check).
4. **Double-Booking SlotLock Overwrite** (trying `create` or `update` on an existing `/slotLocks/{lockId}`) -> `PERMISSION_DENIED`.
5. **Client-Forged Timestamp (`createdAt: "2020-01-01"`)** -> `PERMISSION_DENIED` (`request.time` check).
6. **Denial-of-Wallet Oversized String (`patientName` 500 chars / `weeklyHolidays` 20 items)** -> `PERMISSION_DENIED`.
7. **Doctor Photograph Field Injection (`photoUrl` on `/doctors/{id}`)** -> `PERMISSION_DENIED` (`hasOnly` excludes all photo fields).
8. **PII Blanket Read on `/appointments/{bookingCode}` or `/enquiries/{id}` by Non-Admin** -> `PERMISSION_DENIED`.
9. **Collection Scraping (`list` on `/appointments` or `/appointmentStatus` by Non-Admin)** -> `PERMISSION_DENIED`.
10. **Self-Assigned Super Admin Escalation in `/admins/{uid}` without Invite** -> `PERMISSION_DENIED`.
11. **Email Spoof Attack (`email: "mnkomal4@gmail.com"`, `email_verified: false`)** -> `PERMISSION_DENIED`.
12. **Immutable Field Tampering (`bookingCode`, `createdAt`, `verificationHash`, `patientMobile` changed on update)** -> `PERMISSION_DENIED`.
