# REACT Philippines

The member portal uses callsign/password accounts stored in Lakebase Postgres,
a Neon Function for the member API, and per-member announcement read state.
Passwords are stored as scrypt hashes; session tokens are random and only their
SHA-256 hashes are stored in the database.

## Local development

1. Link or claim the Pulangi Neon project and pull its branch environment:

   ```sh
   neon env pull
   ```

   Keep `.env.local` private. It contains database credentials.

2. Apply the schema migrations:

   ```sh
   npm run db:migrate
   ```

   Migration SQL is stored in `drizzle/` and applied with the direct
   `DATABASE_URL_UNPOOLED` connection.

3. In one terminal, run the API Function locally:

   ```sh
   npm run dev:api
   ```

4. In another terminal, run the Vite app:

   ```sh
   npm run dev
   ```

   Vite proxies `/api` requests to the local Function at port `8787`.

Run the API boundary tests with `npm test`.

## Member access

Members create accounts with a unique 2–10 character callsign and a password
of at least 8 characters, and select an active chapter; no name or email is
collected. Account creation does not grant portal access. Chapter admins see
and approve only signup requests for their assigned chapters from the member
dashboard's **Admin tools**. Approval requires a unique member ID, assigns the
member to the requested chapter, and grants the `Responder` role. A global
`Admin` can approve requests across all chapters. Existing operator grants
remain available from the command line:

```sh
npm run member:grant -- --callsign ABC-1 --member-id RPH-001 --role Admin
npm run member:grant -- --callsign ABC-2 --member-id RPH-002
npm run member:grant -- --callsign ABC-3 --member-id RPH-003 --role ChapterAdmin --chapter-id CHAPTER-UUID
```

The first global Admin grant must be performed by the project owner after
creating their callsign account. Assign a chapter admin only after creating
the chapter and account. The command validates the chapter assignment and
records a separate chapter-admin permission without changing the member's
chapter memberships. Command-line grants require the private
`DATABASE_URL_UNPOOLED` connection string. Never put that value in browser code
or commit it. Since accounts have no email address, a project operator resets a
forgotten password in a private terminal:

```sh
npm run member:reset-password -- --callsign ABC-2
```

The new password is entered without echoing to the terminal, and all of that
member's existing sessions are revoked.

## Chapters, announcements, and incidents

The migrations seed the 17 Philippine administrative regions and create one
clearly labeled provisional signup chapter per region. These placeholders let
members select a region while local chapter details and coordinators are being
verified. Replace them with confirmed chapter information as it becomes
available. Additional chapters can be created using the operator CLI and a
direct database connection:

```sh
npm run chapter:create -- --region NCR --code MNL --name "Manila Chapter"
```

Optional flags are `--description`, `--coordinator-callsign`, and
`--contact-url` (HTTPS only). Public clients can browse active regions and
chapters with `GET /api/regions` and `GET /api/chapters?region=NCR`.

Active members can read and update their chapter assignment through
`GET /api/me/chapters` and `PATCH /api/me/chapters` with `{ "chapterId": "…" }`.
Assignments are self-service and changing the primary chapter replaces the
member's previous chapter assignments. The API applies chapter visibility
server-side: national announcements reach every active member, while chapter
announcements and incidents are visible only to members assigned to that
active chapter. `GET /api/announcements` accepts `scope=all|national|chapter`
and an optional region code; these filters never expand a member's visibility.

Only active members can read announcements and published `Monitoring` or
`Active` incidents. Only global `Admin` members can publish, pin, or delete
announcements, create incident drafts, publish/resolve incidents, or change
incident severity. Chapter admins can approve signup requests only for
chapters assigned to them. Members can acknowledge incidents through
`POST /api/incidents/:id/acknowledge`. Announcement read-state updates and
chapter assignment changes are transactional.

## Push notifications

Generate a VAPID pair once with `npx web-push generate-vapid-keys`. Keep
`PULANGI_VAPID_PRIVATE_KEY` only in the ignored `.env.local` and Neon Function
environment; never expose it through a `VITE_` variable. Set the public key,
private key, and `PULANGI_VAPID_SUBJECT` together. `GET /api/push/public-key`
returns the public key for future browser subscription UI.

Authenticated members register and remove their own subscriptions using
`POST` and `DELETE /api/push/subscriptions`. The server verifies the supplied
member ID against the session, accepts only HTTPS endpoints from known browser
push services, and never returns or logs subscription secrets. Publishing an
urgent announcement creates transactional delivery records and sends to
subscribed active members in the target chapter (or all active members for a
national announcement). Failed deliveries are recorded; an Admin can retry
them with `POST /api/push/deliveries/retry` and
`{ "announcementId": "…" }`. Expired endpoints are removed automatically.

## Deploy

After the Neon project is claimed and linked, set the API's exact allowed
origins and all three VAPID values in `.env.local`. Function deployment fails
if those production settings are missing. Then apply the schema migration and
deploy:

```sh
npm run db:migrate
neon deploy --env .env.local
neon functions get pulangi
```

Set `VITE_PULANGI_API_URL` to the Function's `invocation_url` in the Vercel
project's production environment variables, then redeploy the frontend. The
production build now fails if this URL is missing instead of emitting a site
whose `/api` requests end in Vercel's static 404. Database credentials are
used only by the API and are not bundled into the client.
