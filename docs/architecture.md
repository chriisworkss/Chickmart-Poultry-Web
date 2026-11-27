# Architecture and interview notes

## Request flow

```mermaid
flowchart LR
  Browser["React SPA"] --> Assets["Workers Static Assets"]
  Browser -->|"Same-origin JSON"| Worker["ChickMart Worker"]
  Worker --> Auth["Better Auth"]
  Auth --> D1["Cloudflare D1"]
  Worker --> D1
  Worker -.->|"Optional Siteverify"| Turnstile["Cloudflare Turnstile"]
  Cron["Scheduled cleanup"] --> Worker
```

The browser owns routing and interface state. TanStack Query manages server state and refreshes it after mutations. The Worker rejects cross-origin mutations before parsing JSON. The bound D1 database stores session, catalog, and operational records. Public browse queries and protected mutations share one origin.

## Database ERD

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ ACCOUNTS : authenticates
    USERS ||--o| ADMINISTRATORS : appointed
    USERS ||--o| WORKSPACES : "owns demo"
    USERS ||--o{ ADDRESSES : saves
    USERS ||--o{ CART_ITEMS : adds
    USERS ||--o{ WISHLISTS : saves
    USERS ||--o{ ORDERS : places
    USERS ||--o{ REVIEWS : writes
    WORKSPACES ||--o{ CATEGORIES : scopes
    WORKSPACES ||--o{ PRODUCTS : scopes
    WORKSPACES ||--o{ ORDERS : scopes
    WORKSPACES ||--o{ ARTICLES : scopes
    WORKSPACES ||--o{ AUDIT_LOGS : scopes
    CATEGORIES ||--o{ PRODUCTS : groups
    PRODUCTS ||--o{ PRODUCT_IMAGES : shows
    PRODUCTS ||--o{ CART_ITEMS : selected
    PRODUCTS ||--o{ WISHLISTS : saved
    PRODUCTS ||--o{ REVIEWS : rated
    PRODUCTS ||--o{ INVENTORY_MOVEMENTS : changes
    PRODUCTS ||--o{ ORDER_ITEMS : snapshot
    PRODUCTS ||--o{ ARTICLE_PRODUCTS : recommended
    ARTICLES ||--o{ ARTICLE_PRODUCTS : recommends
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_HISTORY : tracks
```

`verifications` supports Better Auth and `rate_limits` stores expiring counters. A product or article ID is unique within its workspace. Dependent records use composite foreign keys to enforce that boundary. Address IDs belong to a user, and checkout stores the shipping snapshot on the order.

## Decisions to discuss in an interview

- **Why use SQLite triggers for checkout?** One insert reads the owned address and current cart, compares the quoted total to authoritative prices and reserves stock through inventory movements. The trigger inserts order items and history and clears the cart within the same transaction. A constraint or unavailable item rolls back all writes. A unique user and workspace idempotency key makes retries return the original order.
- **Why an inventory ledger?** Checkout, cancellation and an administrator’s stock correction all leave a trace. A trigger applies each movement to available stock, and the product constraint prevents negative balances.
- **How do demo administrators stay isolated?** Better Auth supplies the anonymous session. The Worker derives the workspace and role from the database. All commerce operations scope queries using that workspace, and foreign keys bind relationships to it. Reset creates a new workspace and revokes the old identity. The demo template is separate from the shared marketplace.
- **How do you define revenue?** Booked sales sum non-cancelled orders. Delivered revenue counts only delivered orders, even though the checkout collects no payment. Buckets use Philippine time and CSV exports the daily figures.
- **How is role escalation prevented?** Registration accepts only a name, email and password. Real administrator membership comes from a database record inserted by the operator. Anonymous administrators can manage records in their own demo workspace.
- **What did the project demonstrate beyond a framework swap?** It moved availability, price integrity and order transitions out of the interface and into constraints at the data boundary. It also introduced durable activity and reporting data to replace academic prototypes.
