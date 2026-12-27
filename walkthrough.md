# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Self-Service Privilege Escalation | `src/screens/TeachersAdminScreen.tsx` & `src/context/AppContext.tsx` | 117 / 737 | Any signed-in user could click a role switcher button to elevate their local session to `admin`. | High | Fixed | Removed the role switcher from the UI, locked `setCurrentUserRole` to `owner` only, forced all self-registration to `teacher`, and introduced a one-time CSPRNG admin bootstrap flow. |
| Weak Hashing & Static Demo Credentials | `src/utils/authUtils.ts` & `src/context/AppContext.tsx` | 311 / 412 | Passwords used a single-pass SHA-256 digest and weak passwords (including `"123"`) could be reused or registered cleanly. | High | Fixed | Upgraded password storage to salted `PBKDF2-SHA256` (120,000 iterations) with automatic rehash on login, enforced password complexity rules everywhere except Dev-only sandbox seeding (which enforces immediate mandatory rotation via `ForcePasswordChangeGate`), and blocked default weak activation in Production builds (`import.meta.env.PROD`). |
| Missing Brute-Force & Session Expiry Controls | `src/utils/authUtils.ts` & `src/context/AppContext.tsx` | 479 / 380 | Login attempts were unthrottled and active sessions never expired on TTL or inactivity. | Medium | Fixed | Added per-identifier lockout (5 failed attempts -> 5-minute cooldown) and session lifecycle validation (12-hour TTL and 2-hour inactivity expiration with activity touch updates). |
| Sandbox Test Accounts Reading/Mutating Real Data | `src/context/AppContext.tsx`, `src/screens/SupervisionScreen.tsx`, `src/screens/SchoolPortalScreen.tsx` | 1580 / 28 / 18 | Sandbox test users shared the default collections without explicit school/record boundary enforcement. | Medium | Fixed | Confined `test_teacher` and `admin_tester` exclusively to `school_test_sandbox` across reads, saves, version restores, deletions, supervision reviews, and school portal actions, plus a scoped sandbox-only reset action. |
| Secret & Credential Leakage in Backups / Diagnostics | `src/db/indexedDb.ts` & `src/utils/authUtils.ts` | 164 / 540 | Full JSON exports and diagnostic logs risked retaining `passwordHash`, `passwordSalt`, `resetCodeHint`, or `firebaseConfig.apiKey`. | High | Fixed | Stripped credential hashes/salts/hints and `firebaseConfig.apiKey` from backup exports, preserved local credentials non-destructively on import, added `sanitizeUserForDisplay`, and applied `redactSecrets` to all diagnostic logs. |
| Partial Export Crash & Weak Re-auth / Firestore Profile Fields | `src/utils/exportUtils.ts`, `src/screens/TeachersAdminScreen.tsx`, `firestore.rules` | 214 / 93 / 35 | Privileged actions lacked a current-password confirmation check, partial/legacy records could fail DOCX export if optional arrays were missing, and Firestore user schema omitted safe display fields while maintaining strict anti-escalation rules. | Medium | Fixed | Added `reauthenticateCurrentUser` before any role/permission/activation/rotation mutation, added safe array/string defaults in `buildLessonPrepDocxBlob`, and kept `firestore.rules` user roles strictly server-locked (`teacher` on create, immutable on update) while disallowing secret fields. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| One-Time Privileged Bootstrap | `src/context/AppContext.tsx` & `src/screens/LoginScreen.tsx` | Generates 3 distinct 18-character CSPRNG passwords (`owner`, `developer`, `admin_tester`), hashes each with a unique salt via PBKDF2-SHA256, shows credentials once in memory, and locks `adminBootstrapFinalized` permanently. |
| Production Sandbox Gate | `src/context/AppContext.tsx` & `src/screens/LoginScreen.tsx` | In Production builds (`import.meta.env.PROD`), `test_teacher` is seeded disabled (`isActive: false`) with an unreachable CSPRNG digest and Dev hints are tree-shaken out of `dist/`; activation requires `owner` re-authentication and a new strong password. |
| Developer Least Privilege | `src/utils/authUtils.ts` & `src/screens/TeachersAdminScreen.tsx` | `developer` holds `dev_diagnostics` and redacted log access, never receives `manage_users` or `manage_ownership`, and sees no user hashes, salts, or secrets. |
| Cloud Security Rules | `firestore.rules` | Default-deny root rule, strict `ownerUid`/`isOwner` scoping, email-verification checks on writes, immutable `auditLogs`, and strict user field allowlists (`hasOnly`) preventing storage of hashes or role escalation. |
| Non-Destructive Persistence | `src/db/indexedDb.ts` | Maintains IndexedDB `v3` across 22 stores untouched; pre-audit archive verified at `.backups/pre-audit-backup-2026-12-27.tar.gz`. |

---

## PoC Verification

### 1. Self-Service Admin Role Escalation Blocked

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authorization / Privilege Escalation |
| Impact | High |
| Affected File | `src/context/AppContext.tsx:737` & `src/screens/TeachersAdminScreen.tsx:96` |
| Test Scenario | A signed-in `teacher` or `developer` attempts to invoke `setCurrentUserRole('admin')` or call `ownerManageAccount` targeting `user_owner_root`. |

#### How It Was Fixed
Removed the unguarded 3-button role selector from `TeachersAdminScreen.tsx`, restricted `setCurrentUserRole` to authenticated `owner` accounts only, forced self-registration (`registerAccount`) to assign `role: 'teacher'`, and enforced `isCurrentOwner` + re-authentication inside `ownerManageAccount`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-owner invokes `setCurrentUserRole('admin')` | Request enters `AppContext.tsx:737` |
| 2 | Guard checks `currentUser.role !== 'owner'` at `AppContext.tsx:739` | Escalation rejected and security diagnostic logged |
| 3 | Teacher attempts `hasPermission(teacher, 'manage_users')` or `ownerManageAccount` on privileged slot | Blocked by `authUtils.ts:97` & `AppContext.tsx:1013` |

#### Conclusion
**Fix Verified** - Standard users and developers cannot escalate themselves or others into `owner` or `admin` roles.

---

### 2. Weak Default Credential Rejected Outside Dev Sandbox Seed

#### Summary
| Field | Value |
|---|---|
| Issue Type | Weak Credential / Production Default Password Exposure |
| Impact | High |
| Affected File | `src/utils/authUtils.ts:166` & `src/context/AppContext.tsx:1032` |
| Test Scenario | Attempting to register, rotate, change password, or enable `test_teacher` in Production using `"123"`. |

#### How It Was Fixed
Added `WEAK_DENY_LIST` and complexity enforcement inside `validatePasswordPolicy`, enforced `isActive: false` with a random CSPRNG hash for `test_teacher` when `import.meta.env.PROD` is true, and enforced `ForcePasswordChangeGate` immediately upon Dev sign-in with `test_teacher`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Input `"123"` passed to `validatePasswordPolicy('123', { isPrivileged: false })` | Enters `authUtils.ts:166` |
| 2 | Matched against `WEAK_DENY_LIST` at `authUtils.ts:174` without `allowDevSeed123` | Returns `{ ok: false }` immediately |
| 3 | Dev-only `test_teacher` hint in `LoginScreen.tsx` wrapped in `!import.meta.env.PROD` | Dead-code eliminated during `vite build`, verified absent from `dist/assets/index-*.js` |

#### Conclusion
**Fix Verified** - Weak password `"123"` cannot be used for registration, rotation, or active Production login.

---

### 3. Secret Redaction & Backup Sanitization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Credential & API Key Exposure |
| Impact | High |
| Affected File | `src/db/indexedDb.ts:164` & `src/utils/authUtils.ts:540` |
| Test Scenario | Diagnostic logger receives an error string containing an API key prefix, Bearer token, PBKDF2 digest, and `password="SuperSecret123!"`, or user runs JSON backup export. |

#### How It Was Fixed
Implemented `redactSecrets()` on all diagnostic entries before storage/display and stripped `passwordHash`, `passwordSalt`, `resetCodeHint`, lockout metadata, and `firebaseConfig.apiKey` inside `exportFullBackupPayload()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Raw string passes into `appendDiagnosticLog` -> `redactSecrets` (`authUtils.ts:540`) | Regex filters mask keys, tokens, hashes, and passwords |
| 2 | Backup passes `users` and `settings` through `exportFullBackupPayload` (`indexedDb.ts:164`) | Credential hashes, salts, hints, and API keys are deleted before serialization |
| 3 | Result stored/exported | Verified zero secret tokens appear in backup payload or diagnostic storage |

#### Conclusion
**Fix Verified** - Neither JSON exports nor diagnostic logs expose user credential digests or API keys.
