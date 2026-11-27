# ChickMart — Poultry Marketplace & Management System

ChickMart is a Philippine poultry marketplace, farm management portal and educational hub. It began as Christian Lao Bautista’s academic PHP and MySQL project. The rebuild retains the original ChickMart identity and poultry categories and connects shopping, stock management and editorial publishing to a relational database.

[Open the live ChickMart application](https://chickmart-marketplace.ernestjian03.workers.dev)

## Explore the demo

Select **Explore demo** to open a private one-hour customer or administrator workspace. The customer demo includes a delivery address and a sample order. The administrator demo includes a fictional catalog, stock levels and a sample transaction. Use **Reset demo** to restore the seed state. Checkout is simulated. Use fictional account and delivery details.

## Features

- **Marketplace** with catalog search, sorting, stock indicators, wishlist, a cart, same-origin checkout, order tracking, profile and address management, and moderated purchase reviews.
- **Management portal** with product and category editing, inventory adjustments and movement history, order transitions, customer session revocation, article publishing, analytics, sales CSV and an audit log.
- **Poultry Knowledge Hub** with searchable guides and product recommendations.
- **Demo isolation** with temporary, role-scoped D1 data and a reset flow.

## Technology and architecture

React, TypeScript, Vite and Tailwind power the storefront. React Router handles navigation, TanStack Query manages API data, React Hook Form and Zod validate forms, Lucide provides icons, and Recharts renders sales data. Cloudflare Workers serves the API and frontend assets. D1 stores commerce records and Better Auth identities and sessions. Turnstile is configurable for bot protection.

```mermaid
flowchart LR
  Browser["React storefront and admin portal"] --> Assets["Workers Static Assets"]
  Browser -->|"Same-origin API"| Worker["Cloudflare Worker"]
  Worker --> Auth["Better Auth"]
  Auth --> Database["D1 database"]
  Worker --> Database
  Worker --> Turnstile["Turnstile Siteverify"]
```

### Core database relationships

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : authenticated
  USERS ||--o{ ADDRESSES : saves
  USERS ||--o{ ORDERS : places
  WORKSPACES ||--o{ PRODUCTS : scopes
  CATEGORIES ||--o{ PRODUCTS : groups
  PRODUCTS ||--o{ INVENTORY_MOVEMENTS : tracks
  PRODUCTS ||--o{ REVIEWS : receives
  ORDERS ||--o{ ORDER_ITEMS : contains
  ORDERS ||--o{ ORDER_STATUS_HISTORY : tracks
  PRODUCTS ||--o{ ORDER_ITEMS : snapshot
```

See the [complete ERD and interview notes](docs/architecture.md) and the [original source audit](docs/legacy-audit.md).

## Screenshots

![ChickMart marketplace on desktop](docs/screenshots/marketplace.png)

[Mobile marketplace](docs/screenshots/mobile.png) · [Administrator dashboard](docs/screenshots/admin.png)

The ChickMart icon, category graphics and selected guide images come from the academic project. Product photographs are fictional catalog illustrations created with the built-in ImageGen tool. See the [image prompt and asset list](docs/imagery.md).

## Local development

Use Node.js 22.23 or newer. The local runtime serves both the compiled React app and the Worker against a local D1 simulation.

```sh
npm ci
npm run dev
```

Open [ChickMart on localhost](http://127.0.0.1:8787). Local persisted data lives in `.runtime/local`. The test runtime uses separate fixtures. The production configuration and environment variables are described in the [Cloudflare deployment guide](docs/cloudflare.md).

## Testing

```sh
npm run check
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

Windows uses an existing Edge installation by default. Set `PLAYWRIGHT_CHANNEL=chromium` to use Playwright Chromium. The CI workflow runs the build and both test suites.

Release verification passed 12 Vitest tests and 10 Playwright tests. Coverage includes concurrent checkout for the last stock, inventory restoration after cancellation, role and workspace boundaries, six viewport widths, keyboard focus and automated accessibility scans in light and dark mode.

## Security and limitations

Checkout takes prices from the database. A single SQLite transaction creates the order, deducts stock, snapshots purchased items and records history. Unique idempotency keys guard against duplicate checkout. Better Auth handles session cookies and password hashing. The API validates incoming data and checks role, workspace and record ownership. A persistent rate limit controls authentication and demo creation. All product and article text is rendered as plain text.

Payment, courier, refunds, multi-vendor onboarding, email verification and password recovery are outside this portfolio release. Product and article photos use the included asset library. The public catalog and demo listings are fictional. The PHP archive stays outside Workers Static Assets. See the source audit for the sensitive history still present in the original repository.
