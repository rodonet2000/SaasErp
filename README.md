# ERP

Multi-tenant management system for imaging clinics: reception and service
orders, appointment scheduling, cash sessions, inventory, loyalty programme,
reports, and CFDI 4.0 electronic invoicing stamped through Finkok.

Each installation is **fully independent**: its own database, its own object storage bucket, its own secrets
and its own PAC credentials.

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20+, TypeScript |
| Framework | Next.js 16 (App Router), React 19 |
| Database | PostgreSQL, accessed directly via `pg.Pool` |
| Isolation | Row Level Security, `app.tenant_id` set per transaction |
| Auth | Own `users` table, bcrypt + JWT session cookie (`jose`) |
| Storage | Cloudflare R2 (S3 API via `aws4fetch`) |
| Invoicing | CFDI 4.0, Finkok PAC (SOAP) |
| Styling | Tailwind CSS 3.4 |
| State | Zustand |
| Validation | Zod |

There is **no Supabase runtime dependency**. The `supabase/` folder is only the
SQL schema and the migration history; the name is historical.

## Getting started

```bash
npm ci
cp env.example .env.local     # fill in every value
npm run db:setup              # schema.sql + migrations on an empty database
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<strong password>' npm run db:admin
npm run dev
```

Public sign-up is disabled on purpose: `npm run db:admin` creates the first
tenant, branch and administrator so the first login is possible. After that,
users are managed from Administración > Usuarios.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server (Turbopack) |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:setup:dry` | List pending schema files, change nothing |
| `npm run db:setup` | Apply `schema.sql` + migrations, tracked in `_schema_migrations` |
| `npm run db:admin` | Bootstrap the first tenant, branch and administrator |

## Layout

```
src/
├── app/                 Next.js App Router — (auth), (main), (publico), api
├── features/            One folder per business capability
│   ├── cfdi-engine/     CFDI 4.0 XML building and tax calculation
│   ├── csd-manager/     SAT digital seal certificates, encrypted at rest
│   ├── finkok-adapter/  PAC client (stamp / cancel)
│   └── ...
└── shared/              lib/db, lib/storage, components, types
supabase/
├── schema.sql           Base schema
└── migrations/          Ordered migrations, applied by scripts/setup-db.js
```

## Branding

Every user-visible product name comes from `src/shared/lib/constants.ts`, fed by
`NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_LEGAL_NAME`, `NEXT_PUBLIC_APP_TAGLINE`
and `NEXT_PUBLIC_APP_LOGO`. These are inlined at build time — set them before
building, and replace `public/logo.png`.

## Deployment

See [DEPLOY_VPS.md](DEPLOY_VPS.md) for the full production checklist: database
role, secrets, schema, TLS, backups.

## Security notes

- The app must connect as a **non-superuser** role. Superusers bypass RLS, which
  would disable every tenant isolation policy in migrations 029–034.
- `CSD_MASTER_KEY` and `CLINICAL_MASTER_KEY` must be unique per deployment and
  backed up off-server. Losing one makes the data encrypted with it unrecoverable.
- `R2_ENDPOINT` and `R2_BUCKET` have no default values on purpose: a fallback
  would silently write this deployment's files into another one's bucket.

## License

This project is licensed under the GNU Affero General Public License v3.0 only
(`AGPL-3.0-only`). See [LICENSE](LICENSE).

If you modify it and let users interact with it over a network, section 13 of
the license requires you to offer those users the corresponding source code.

Third-party dependencies and bundled third-party material remain under their
own licenses.
