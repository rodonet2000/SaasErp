# Deploying ERP to its own VPS

This installation is independent. It must never share a database, an object
storage bucket, a signing secret or PAC credentials with any other deployment.

The application talks to PostgreSQL directly through `pg.Pool`
(`src/shared/lib/db/pool.ts`). There is no Supabase runtime dependency — the
`supabase/` folder only holds the SQL schema and migrations.

---

## 1. Provision the server

Requirements:

- Node.js 20 or newer (Next.js 16 / React 19)
- PostgreSQL 15 or newer
- A reverse proxy terminating TLS (nginx, Caddy)
- A process manager (`pm2`, or a systemd unit)

## 2. Create the database and a least-privilege role

Do **not** run the application as `postgres`. Row Level Security is bypassed by
superusers, which would silently disable every tenant isolation policy shipped
in migrations 029–034.

There is a second, less obvious way to lose RLS: **a table's owner also
bypasses RLS**, unless the table is declared `FORCE ROW LEVEL SECURITY`. No
migration in this repository does that. So the application role must not own
the schema — if it runs the migrations, it owns every table it creates and the
policies never apply to it.

Use two roles:

- an **owner / DDL role** that creates the database objects and runs the
  migrations (a superuser is fine here);
- the **application role** `app_user`, which owns nothing. Migration 029
  creates it as `NOSUPERUSER NOBYPASSRLS` and grants it only
  `SELECT/INSERT/UPDATE/DELETE`.

```sql
CREATE DATABASE erp;
-- Connect as the owner role to run the migrations; app_user is created by
-- migration 029 and is the role the application connects with (step 3).
```

Migration 029 ships the placeholder password
`__REEMPLAZAR_ANTES_DE_APLICAR__`. Replace it with a freshly generated secret
**before** applying, and never in a copy that reaches the container image or
the build context — patch a throwaway copy of `supabase/` instead.

Verify afterwards that the isolation is real:

```sql
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'app_user';
--  expect: app_user | f | f
SELECT tableowner, count(*) FROM pg_tables WHERE schemaname='public' GROUP BY 1;
--  expect: the owner role, never app_user
```

Keep PostgreSQL bound to `127.0.0.1` and run the app on the same host. If it
must be reachable over the network, require TLS and set `DB_SSL=true`.

## 3. Configure the environment

```bash
cp env.example .env.local
```

Fill in every value. Generate fresh secrets for this deployment — never copy
them from another installation:

```bash
openssl rand -base64 48   # JWT_SECRET
openssl rand -hex 32      # CSD_MASTER_KEY
openssl rand -hex 32      # CLINICAL_MASTER_KEY
openssl rand -hex 32      # AGENDA_API_KEY
```

Back up `CSD_MASTER_KEY` and `CLINICAL_MASTER_KEY` outside the server. Losing
either one makes the data encrypted with it unrecoverable.

## 4. Create the schema on the empty database

Run these with `DB_USER` pointing at the **owner** role, not `app_user`
(see step 2 — the role that runs them ends up owning every table, and owners
bypass RLS):

```bash
npm ci
npm run db:setup:dry   # lists what will be applied, changes nothing
npm run db:setup       # applies schema.sql + every migration, in order
```

Each file runs in its own transaction and is recorded in `_schema_migrations`,
so the command is safe to re-run: already applied files are skipped.

Migrations 023–026 also seed catalogue rows for a specific clinic. On a blank
database those statements match nothing and are harmless no-ops. They are kept
because they carry DDL that later migrations depend on.

## 5. Create the first administrator

Public sign-up is disabled on purpose, and Administración > Usuarios requires
being logged in — so a blank database needs this one bootstrap step:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<strong password>' npm run db:admin
```

PowerShell:

```powershell
$env:ADMIN_EMAIL="admin@example.com"; $env:ADMIN_PASSWORD="<strong password>"; npm run db:admin
```

The password is hashed with bcrypt and never written to the repository. The
script prints the tenant UUID — keep it, the catalogue import scripts need it.

## 6. Branding

Replace `public/logo.png` and set the `NEXT_PUBLIC_APP_*` variables. These are
inlined at build time, so change them **before** building.

## 7. Build and run

```bash
npm run build
pm2 start npm --name erp -- start
pm2 save
```

Put nginx or Caddy in front with a TLS certificate, and keep `COOKIE_SECURE=true`.

## 8. Optional — load the service catalogue

Once the tenant exists, catalogue data can be imported from spreadsheets. Both
scripts read the connection from `.env.local` and require `TENANT_ID`:

```bash
TENANT_ID=<uuid> node scripts/import-estudios.js   # expects MAEART.xlsx at the repo root
TENANT_ID=<uuid> node scripts/import-doctores.js   # expects DOCTORES.xlsx at the repo root
```

The spreadsheets themselves are not part of this repository.

---

## Checklist before going live

- [ ] `.env.local` is filled in and is **not** committed
- [ ] `JWT_SECRET`, `CSD_MASTER_KEY`, `CLINICAL_MASTER_KEY`, `AGENDA_API_KEY` are unique to this deployment
- [ ] The two master keys are backed up off-server
- [ ] The app connects as a non-superuser role, so RLS is enforced
- [ ] `R2_ENDPOINT` and `R2_BUCKET` point at a bucket created for this deployment
- [ ] `FINKOK_ENV=staging` until invoicing is validated end to end
- [ ] `COOKIE_SECURE=true` and the site is served over HTTPS
- [ ] Automated `pg_dump` backups are scheduled
