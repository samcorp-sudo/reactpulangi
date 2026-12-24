# REACT Pulangi

The member portal uses Neon Managed Auth for email/password identity, a Neon
Function for the member API, and Lakebase Postgres for members, announcements,
and per-member read state.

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

3. In one terminal, run the API Function locally:

   ```sh
   npm run dev:api
   ```

4. In another terminal, run the Vite app:

   ```sh
   npm run dev
   ```

   Vite proxies `/api` requests to the local Function at port `8787`.

## Member access

Account creation does not grant member access. Require verified email addresses
in the Neon Auth settings, then a group administrator grants a role to an
existing account:

```sh
npm run member:grant -- --email person@example.com --member-id RPH-001 --callsign ABC-1 --role Admin
npm run member:grant -- --email responder@example.com --member-id RPH-002 --callsign ABC-2
```

The first grant should be performed by the project owner after creating and
verifying their account. Later grants require access to the private
`DATABASE_URL_UNPOOLED` connection string. Never put that value in browser
code or commit it.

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
the production frontend. `NEON_AUTH_BASE_URL` is exposed only as the public
auth endpoint by Vite; database credentials are not bundled into the client.
