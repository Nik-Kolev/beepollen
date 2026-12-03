# beepollen

Online shop for bee products — Пчелни продукти Д & Н Димитрови.

Next.js 16 (App Router), TypeScript, Tailwind v4.

## Running it

```bash
npm install
cp .env.example .env
npm run db:setup
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The home page reads the catalogue from the database, so `db:setup` has to run
before the app does.

`/admin` signs in with Google and admits only the addresses in `ADMIN_EMAILS`.
It needs `AUTH_SECRET` and a Google OAuth client's `AUTH_GOOGLE_ID` and
`AUTH_GOOGLE_SECRET` in `.env`; without them the shop still runs.
`AUTH_TRUST_HOST` lets `npm start` accept sign-ins on localhost; a public host
drops it and sets `AUTH_URL` to its own origin.

The rest of `.env`:

| Variable                        | Does                                                                                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ORDERING_OPEN`                 | Only `"true"` accepts orders; anything else shows the shop only; rebuild after changing it                                                           |
| `RESEND_API_KEY`                | Sends the emails through Resend; left empty, nothing is sent                                                                                         |
| `RESEND_WEBHOOK_SECRET`         | Signing secret of the Resend webhook at `POST /api/webhooks/resend`; empty, every call is refused                                                    |
| `EMAIL_FROM`                    | Sender address; empty uses Resend's test sender, which delivers only to the Resend account's own address                                             |
| `EMAIL_REPLY_TO`                | Where replies go; required once `RESEND_API_KEY` is set                                                                                              |
| `OWNER_EMAIL`                   | Receives a notice for every new order and every withdrawal                                                                                           |
| `EMAIL_TOKEN_SECRET`            | Signs the unsubscribe link; at least 32 characters; empty, no such link is sent and none opens                                                       |
| `REVALIDATE_SECRET`             | Bearer secret for `POST /api/revalidate`; at least 32 characters; empty, every call is refused                                                       |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Google Analytics, after cookie consent; read at build time                                                                                           |
| `GA_PROPERTY_ID`                | The GA4 property's number, read by the admin's „Статистика“; its reporting time zone must be Europe/Sofia; empty, the page says GA is not connected  |
| `GA_SERVICE_ACCOUNT_KEY`        | A service account's JSON key, base64 on one line (`base64 -w0 key.json`), with Viewer on that property                                               |
| `B2_KEY_ID`                     | A Backblaze B2 application key's ID, restricted to the backup bucket; with the next one, `db:backup` uploads each new copy; empty, it keeps it local |
| `B2_APPLICATION_KEY`            | That key's secret                                                                                                                                    |
| `SENTRY_DSN`                    | Sends server errors to Sentry, from a project in an organisation created in the EU region; empty, nothing is sent                                    |

### With Docker

```bash
docker compose watch
```

Uses the same `.env`.

Same URL. Edits to `src/`, `public/`, `prisma/`, `prisma.config.ts` and
`next.config.ts` sync into the running container, `tsconfig.json` and
`postcss.config.mjs` sync and restart it, and changing `package.json` or the
lockfile rebuilds the image.

Production runs from its own compose file. Every push to `main` builds its two
images and publishes them to GHCR, tagged with the commit and `latest`; the
server pulls them rather than building:

```bash
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
```

`IMAGE_TAG=<commit sha>` in front of both runs a specific build instead of
`latest`, and `up -d --build` builds the images locally instead — that build
then stands in for `latest` until the next `pull`.

The site reads `.env` when it starts, except `NEXT_PUBLIC_GA_MEASUREMENT_ID`,
which is fixed when the image is built: the published images take it from the
repository variable of that name, and a local `--build` from `.env`. The
database lives in its own volume, apart from the dev one. Before the site
starts, a one-off `migrate` service applies the migrations and seeds the
catalogue into that volume. The site answers on `127.0.0.1:3000` only, for a
reverse proxy on the same host.

Once it is up, re-render the shop pages from that database:

```bash
curl -X POST -H "Authorization: Bearer $REVALIDATE_SECRET" http://127.0.0.1:3000/api/revalidate
```

On the production host `deploy/deploy.sh` runs these steps and checks each;
[`deploy/README.md`](deploy/README.md) is how that host is built.

### Backups

`npm run db:backup` copies the `DATABASE_URL` database into
`data/backups/beepollen-YYYY-MM-DD.db` (the date in Sofia; `BACKUP_DIR` moves
the folder), checks the copy's integrity and exits non-zero if it fails. It
then deletes older copies, keeping the 7 newest and the newest of each of the 4
most recent weeks and 3 most recent months that have a backup. In production it runs
in the `migrate` image, against the volume:

```bash
docker compose -f compose.prod.yaml run --rm migrate npm run db:backup
```

Restoring replaces the live database with the backup, losing everything
written since it was taken:

```bash
docker compose -f compose.prod.yaml stop web
docker compose -f compose.prod.yaml run --rm migrate \
  sh -c 'cp /app/data/backups/beepollen-YYYY-MM-DD.db /app/data/prod.db && rm -f /app/data/prod.db-wal /app/data/prod.db-shm'
docker compose -f compose.prod.yaml up -d
```

Then call the revalidate route above. A backup kept outside the volume is
mounted in with `-v /its/folder:/backups:ro` and copied from `/backups/`.

### Erasing a customer

When a buyer asks to be deleted, `npm run customer:erase -- <email>` lists
their orders with their status and changes nothing; with `--yes` it removes
their name, email, phone, IP addresses, withdrawal name and the contact entries
of their edit history, and withdraws their offers consent. Each order stays,
under „Изтрит клиент“, with its products, totals, dates and office. It refuses
while any order is still open — new, sent or returned — since that order still
needs the buyer's name and phone. In production, with a leading space, which
keeps the address out of the shell history where `HISTCONTROL` ignores spaces:

```bash
 docker compose -f compose.prod.yaml run --rm migrate npm run customer:erase -- buyer@example.com
 docker compose -f compose.prod.yaml run --rm migrate npm run customer:erase -- buyer@example.com --yes
```

A restore from a backup taken before the erasure brings the data back, so run
it again after any restore. The new-order and withdrawal emails to the owner
also carry the buyer's name, phone and email: delete those for the listed
orders from the owner's inbox. Resend's own log keeps them until its retention
runs out.

## Scripts

| Command                    | Does                                      |
| -------------------------- | ----------------------------------------- |
| `npm run dev`              | Development server                        |
| `npm run build`            | Production build                          |
| `npm run build:demo`       | Migrate, seed, then build                 |
| `npm start`                | Serve the production build                |
| `npm run format`           | Prettier, writing in place                |
| `npm run format:check`     | Prettier, failing on a diff               |
| `npm run lint`             | ESLint                                    |
| `npm run generate`         | Prisma client from the schema             |
| `npm run typecheck`        | Generate, route types, `tsc`              |
| `npm run ci`               | CI's `ci` job, run locally                |
| `npm run db:migrate`       | New migration, then generate              |
| `npm run db:deploy`        | Apply migrations in Docker                |
| `npm run db:setup`         | Generate, migrate, then seed              |
| `npm run db:seed`          | Seed the database                         |
| `npm run db:studio`        | Browse the database                       |
| `npm run db:reset`         | Wipe and replay migrations                |
| `npm run db:fresh`         | Reset, then seed                          |
| `npm run db:sample-orders` | Sample orders in each status, subscribers |
| `npm run db:backup`        | Checked, dated copy; prunes old ones      |
| `npm run email:count`      | Emails sent in the last 24 hours          |
| `npm run econt:sync`       | Refresh the Econt office list             |
| `npm run speedy:sync`      | Refresh the Speedy office list            |
| `npm run customer:erase`   | Strip one customer's personal data        |
| `npm run test:unit`        | Unit tests, own throwaway DB              |
| `npm run test:e2e`         | E2E and accessibility tests               |
| `npm run test:perf`        | Lighthouse, not on Windows                |

## Hosts

Production is [beepollen.bg](https://beepollen.bg), kept out of search results
with ordering closed until launch.
