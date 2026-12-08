# CekDulu Security Specification

## 1. Data Invariants
1. **Identity Isolation (`users/{userId}`)**: A user profile can only be read, created, or updated by `request.auth.uid == userId` (or verified admin). No `list` queries are permitted on `users`.
2. **Favorites Isolation (`users/{userId}/favorites/{placeId}`)**: Only the owning user (`request.auth.uid == userId`) can read, list, create, or delete their bookmarks.
3. **Place Ownership (`places/{placeId}`)**: Any user can read/list non-PII eatery records, but only verified authenticated users (`email_verified == true`) can create a place where `incoming().ownerId == request.auth.uid`. Updates and deletes require `existing().ownerId == request.auth.uid` (or admin), and `ownerId`, `id`, and `createdAt` are immutable.
4. **Menu Master Gate (`places/{placeId}/menus/{menuId}`)**: A menu item cannot be created, updated, or deleted unless the parent `/places/{placeId}` exists and `get(.../places/$(placeId)).data.ownerId == request.auth.uid` (or admin). `placeId`, `ownerId`, and `createdAt` are immutable.
5. **Student Report Integrity (`reports/{reportId}`)**: Verified users can create reports only with `incoming().authorId == request.auth.uid` and `incoming().createdAt == request.time`. Reports cannot be forged or modified by non-authors.
6. **Strict Schema & Bounds**: Every write enforces `keys().hasAll(...)` and `keys().hasOnly(...)` (no shadow fields), string length limits, numeric range limits, and regex-checked IDs (`^[a-zA-Z0-9_\-]+$`).

## 2. The "Dirty Dozen" Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Place Create**: Creating `/places/p1` with extra field `isFeaturedSuperAdmin: true`.
2. **Owner Spoofing on Place Create**: Creating `/places/p2` as `uid_A` with `ownerId: "uid_B"`.
3. **Owner Hijack on Place Update**: `uid_B` attempting to update `/places/p1` owned by `uid_A` or change `ownerId` to `"uid_B"`.
4. **Menu Creation Without Parent Ownership**: `uid_B` attempting to create `/places/p1/menus/m1` where `/places/p1` is owned by `uid_A`.
5. **Menu Orphan Creation**: Creating `/places/nonexistent_place/menus/m1` where parent `/places/nonexistent_place` does not exist.
6. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to create a place or report.
7. **Timestamp Forgery on Report**: Submitting `/reports/r1` with `createdAt` set to a past client timestamp instead of `request.time`.
8. **Report Author Spoofing**: `uid_A` submitting `/reports/r2` with `authorId: "uid_B"`.
9. **Rating Out-of-Bounds Poisoning**: Submitting `/reports/r3` with `cleanlinessRating: 99`.
10. **PII / User List Scraping**: Any non-admin user attempting `list` on `/users`.
11. **Cross-User Profile Read/Write**: `uid_B` attempting `get` or `set` on `/users/uid_A`.
12. **ID Poisoning**: Creating `/places/invalid id with spaces and $$$` or oversized >128 char document ID.
