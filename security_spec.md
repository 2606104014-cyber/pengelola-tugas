# Security Specification — TugasKu Firestore Rules

## 1. Data Invariants
1. Every task document lives at `/users/{userId}/tasks/{taskId}` and belongs strictly to `{userId}`.
2. `ownerId` MUST equal both `request.auth.uid` and the path `{userId}` on create, and is immutable on update.
3. All write operations require a signed-in user with `request.auth.token.email_verified == true`.
4. Only exact schema keys are permitted (no shadow fields).
5. `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on both create and update.
6. Document IDs (`userId`, `taskId`) must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
7. Strings obey strict bounds (`title`: 1..120, `category`: 1..40, `notes`: 0..500, `deadlineAt`: 16..32 matching ISO datetime regex, `completedAt`: 0..32).
8. `priority` must be one of `high`, `medium`, `low`.
9. `completed` must be a boolean; when `false`, `completedAt` must be empty string `""`; when `true`, `completedAt` must be non-empty (`size() >= 16`).
10. Cross-user reads, lists, updates, and deletes are strictly denied.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated read/write**: No `request.auth` on `/users/u1/tasks/t1`. → `PERMISSION_DENIED`
2. **Unverified email write**: `email_verified: false` creating a task. → `PERMISSION_DENIED`
3. **Cross-user get/list**: User `u2` reading `/users/u1/tasks` or `/users/u1/tasks/t1`. → `PERMISSION_DENIED`
4. **Owner spoofing on create**: User `u1` creating `/users/u1/tasks/t1` with `ownerId: "u2"`. → `PERMISSION_DENIED`
5. **Shadow field injection**: Adding `isAdmin: true` or `extra: "hack"` on create or update. → `PERMISSION_DENIED`
6. **ID poisoning**: Document ID longer than 128 chars or containing special chars (`../bad`). → `PERMISSION_DENIED`
7. **Oversized title**: `title` of 500 characters (`> 120`). → `PERMISSION_DENIED`
8. **Oversized notes**: `notes` of 1000 characters (`> 500`). → `PERMISSION_DENIED`
9. **Invalid priority enum**: `priority: "urgent"`. → `PERMISSION_DENIED`
10. **Invalid deadline format**: `deadlineAt: "besok sore"`. → `PERMISSION_DENIED`
11. **Client-forged timestamp**: `createdAt` or `updatedAt` != `request.time`. → `PERMISSION_DENIED`
12. **Immutable field mutation**: Updating `ownerId` or `createdAt` on an existing task. → `PERMISSION_DENIED`
