# REACT Pulangi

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
of at least 8 characters; no name or email is collected. Account creation does
not grant portal access. A group administrator must verify the member and grant
their role to the registered callsign:

```sh
npm run member:grant -- --callsign ABC-1 --member-id RPH-001 --role Admin
npm run member:grant -- --callsign ABC-2 --member-id RPH-002
```

The first Admin grant must be performed by the project owner after creating
their callsign account. Later grants require the private
`DATABASE_URL_UNPOOLED` connection string. Never put that value in browser code
or commit it. Since accounts have no email address, a project operator resets a
forgotten password in a private terminal:

```sh
npm run member:reset-password -- --callsign ABC-2
```

The new password is entered without echoing to the terminal, and all of that
member's existing sessions are revoked.

Only active members can read the announcement feed. Only members with the
`Admin` role can publish, pin, or delete announcements. Read status is saved per
member.

## Deploy

The temporary Claimable Neon project must first be claimed by its owner.
Functions cannot be deployed to an unclaimed project. After claiming and
linking the project, set `PULANGI_ALLOWED_ORIGINS` in `.env.local` to the exact
web origins that will call the API, then apply the config and deploy:

```sh
npm run db:migrate
neon deploy
neon functions get pulangi
```

Set `VITE_PULANGI_API_URL` to the Function's `invocation_url` before building
the production frontend. Database credentials are used only by the API and are
not bundled into the client.
