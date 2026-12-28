# REACT Philippines backend handoff

This document is for the backend agent expanding the current REACT Pulangi portal into a Philippines-wide member network.

## Product direction

The product is now positioned as **REACT Philippines**. Pulangi remains a historical project/repository name and may remain in database/table names for migration safety, but user-facing content should describe a national network of chapters, regional coordinators, responders, and administrators.

The regional seed migration creates one provisional signup chapter for each of the 17 active Philippine regions. These entries are clearly marked as provisional and do not assert that a local chapter or coordinator has been verified.

The frontend already contains:

- a callsign/password member login;
- session persistence in `sessionStorage`;
- a member announcement feed with unread state;
- Admin-only publish, pin, and delete actions;
- a mobile-first installable PWA shell;
- national landing-page context for Luzon, Visayas, and Mindanao.

The backend agent must preserve the current API contract while adding regional data. Do not make the frontend depend on an unimplemented route.

## Current backend contract

The API is `src/server/index.ts`, exposed under `/api` through the Neon Function. The browser client is `src/portal-api.ts`.

### Authentication

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | Public | Create a callsign/password account and request access to an active chapter. Body: `{ callsign, password, chapterId }`. |
| `POST` | `/api/auth/login` | Public | Return `{ token, expiresAt }`. Body: `{ callsign, password }`. |
| `POST` | `/api/auth/logout` | Bearer token | Revoke the current session. |
| `GET` | `/api/me` | Active member | Return `{ member: { id, callsign, role } }`. |
| `GET` | `/api/admin/pending-accounts` | Admin or chapter admin | List pending signups; chapter admins only see their assigned chapters. |
| `POST` | `/api/admin/pending-accounts/approve` | Admin or chapter admin | Approve a pending signup with `{ callsign, memberId }`; chapter admins can approve only their assigned chapters. |

Callsigns are normalized to uppercase and must pass `src/callsign.ts`. Passwords use the scrypt helpers in `src/server/auth-crypto.ts`. Session tokens are random values; only their SHA-256 hashes are stored.

Login currently rate-limits failed attempts to five attempts per 15-minute window. Keep the generic failure response to avoid account enumeration.

### Announcements

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/announcements` | Active member | Return up to 100 announcements, ordered pinned first then newest, with member-specific `unread`. |
| `POST` | `/api/announcements/read-all` | Active member | Mark all current announcements read for the member. |
| `POST` | `/api/announcements` | Admin | Create `{ title, body, priority }`. |
| `PATCH` | `/api/announcements/:id/pin` | Admin | Update `{ pinned: boolean }`. |
| `DELETE` | `/api/announcements/:id` | Admin | Remove an announcement. |

Roles are `Admin`, `ChapterAdmin`, and `Responder`. Only global Admin can publish, pin, or delete announcements. Chapter admins can approve pending members assigned to their chapters. Keep these authorization checks on the server.

## Existing schema

The current tables are in `src/server/db/schema.ts` and migrations are in `drizzle/`:

- `pulangi_accounts`: callsign credentials;
- `pulangi_sessions`: hashed bearer sessions;
- `pulangi_auth_attempts`: login throttling;
- `pulangi_members`: active member profile and role;
- `chapter_admins`: chapter-scoped admin permissions, separate from member affiliations;
- `announcements`: title, body, priority, author, pinned, created time;
- `announcement_reads`: per-member read state.

`pulangi_accounts.requested_chapter_id` stores a signup's selected chapter until approval. Approval creates the active member and chapter assignment transactionally. Keep these tables compatible during the expansion. A later migration can rename `pulangi_*` tables, but only after a staged migration and a compatibility period.

## Required national expansion

### 1. Chapters and regions

Add a normalized chapter model rather than storing a region string on every announcement:

```text
regions
  id, code, name, island_group, active

chapters
  id, region_id, code, name, description, coordinator_callsign,
  contact_url, active, created_at, updated_at

member_chapters
  member_user_id, chapter_id, is_primary, joined_at
```

Recommended initial region codes are `NCR`, `CAR`, `I`, `II`, `III`, `CALABARZON`, `MIMAROPA`, `V`, `VI`, `VII`, `VIII`, `IX`, `X`, `XI`, `XII`, `XIII`, and `BARMM`. Treat these as data, not frontend constants.

Add `chapter_id` to `announcements` as nullable for migration compatibility. `NULL` means a national announcement. A chapter announcement is visible to members assigned to that chapter; national announcements are visible to every active member.

### 2. Regional feed filtering

Add these routes after the tables exist:

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/regions` | List active regions and chapter counts. |
| `GET` | `/api/chapters?region=NCR` | List active chapters, safe for public browsing. |
| `GET` | `/api/me/chapters` | Return the signed-in member's chapter assignments. |
| `PATCH` | `/api/me/chapters` | Let a member request/update a primary chapter; require approval if policy needs it. |
| `GET` | `/api/announcements?scope=all\|national\|chapter&region=NCR` | Filter the feed server-side. |

Never rely on a client-only region filter for authorization. The SQL query must apply member chapter visibility before returning rows.

### 3. Incident and operational updates

Add an `incident_reports` table for structured operational information instead of overloading announcements:

```text
incident_reports
  id, chapter_id nullable, title, status, severity, summary,
  location_text, latitude nullable, longitude nullable,
  reported_by, verified_by nullable, published_at nullable,
  created_at, updated_at
```

Use statuses such as `Draft`, `Monitoring`, `Active`, `Resolved`. Only Admins should publish or resolve a report. Responders can submit a draft report if the product later enables that workflow.

Suggested routes:

- `GET /api/incidents` for active member-visible reports;
- `POST /api/incidents` for Admin creation;
- `PATCH /api/incidents/:id` for Admin status/severity updates;
- `POST /api/incidents/:id/acknowledge` for member acknowledgement.

### 4. Push notifications

The PWA service worker at `public/sw.js` can display a push payload, but delivery is not complete until the backend exists.

Implement:

- `push_subscriptions` table keyed by member and endpoint;
- `POST /api/push/subscriptions` to upsert the browser subscription;
- `DELETE /api/push/subscriptions` to remove it;
- an Admin-only publish path that sends urgent announcements to the relevant chapter or all members;
- VAPID private/public keys stored only as deployment secrets.

The frontend expects the subscription API to accept a body shaped like:

```json
{
  "memberId": "RPH-001",
  "subscription": {
    "endpoint": "...",
    "expirationTime": null,
    "keys": { "p256dh": "...", "auth": "..." }
  }
}
```

Do not put the VAPID private key in Vite variables. Only a public key may be exposed to the browser.

## API implementation rules

1. Validate every JSON body with Zod and use strict objects.
2. Keep CORS restricted to `PULANGI_ALLOWED_ORIGINS`.
3. Use generic login errors and preserve rate limiting.
4. Return ISO timestamps from API responses.
5. Return `401` for invalid/expired sessions, `403` for valid users without permission, `404` for missing resources, `409` for uniqueness conflicts, and `422` for semantically invalid input where appropriate.
6. Apply authorization in middleware and route handlers; UI role checks are only presentation.
7. Add indexes for chapter filters, announcement creation time, incident status, and push subscription endpoint.
8. Use transactions for multi-row read-state updates, chapter assignment changes, and announcement publication plus notification fan-out.
9. Do not log passwords, bearer tokens, push private keys, or full push subscription secrets.

## Deployment checklist

Before production:

1. Claim and link the Neon project.
2. Run `npm run db:migrate` against the intended branch.
3. Set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` only in the API environment.
4. Set `PULANGI_ALLOWED_ORIGINS` to the exact production Vercel origin(s).
5. Deploy the Neon Function and set `VITE_PULANGI_API_URL` in Vercel to its invocation URL.
6. Configure VAPID secrets for the push worker/API.
7. Create the first callsign account, then grant it `Admin` access with `npm run member:grant`.
8. Run `npm test` and `npm run build` with the production API URL present.
9. Verify national announcements, chapter-scoped announcements, Admin authorization, read state, logout, and push subscription removal from a mobile device.

## Safe implementation order

1. Add region/chapter migrations and seed data.
2. Add chapter assignment and visibility queries.
3. Add `/api/regions`, `/api/chapters`, and `/api/me/chapters`.
4. Add nullable `chapter_id` to announcements and update feed filtering.
5. Add incident reports and tests.
6. Add push subscription storage and notification delivery.
7. Update `src/portal-api.ts` and the UI only after each backend contract is deployed and tested.
