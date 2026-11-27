# Deploy ChickMart on Cloudflare

Use a dedicated Workers project and a dedicated D1 database on Workers Free. Use Node.js 22.23 or newer. Run commands from the project root.

The deployed Worker and D1 database are named `chickmart-marketplace`. The Worker serves frontend assets, uses the `DB` binding, and runs expiration cleanup at 17 minutes past every hour. Its managed Turnstile widget is named **ChickMart Marketplace**. [Live application](https://chickmart-marketplace.ernestjian03.workers.dev)

The deployment smoke check verified HTTPS, a product deep link, the catalog and article APIs, the content security policy, anonymous admin rejection, and the Turnstile requirement. Edge rendered the live managed challenge. Automated checkout, administration and demo reset were verified locally, and interactive completion of the live challenge remains unverified.

1. Authenticate the local Cloudflare CLI with `npx cf auth login` or set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` through the shell or CI secret settings. Use an account-scoped token with D1 and Workers Scripts write permissions.
2. Create the ChickMart database with `npx cf d1 create --name chickmart-marketplace --primary-location-hint apac` if it does not already exist. Set `CHICKMART_D1_DATABASE_ID` if the database differs from the one configured in the repository.
3. Apply migrations with `npx cf d1 migrations apply DATABASE_ID --dir migrations`. The same migration files are used by the local test runtime.
4. Review the deploy configuration. Set `CHICKMART_APP_ORIGIN` to the exact HTTPS URL used by the client. Set `CHICKMART_TURNSTILE_SITE_KEY` when enabling the challenge. Use the Cloudflare dashboard to set the encrypted `BETTER_AUTH_SECRET` to a freshly generated value of at least 32 characters. Pair the optional Turnstile site key with the encrypted `TURNSTILE_SECRET`. Restrict the widget to the Worker hostname.
5. Run `npm ci`, `npm run check`, `npm run lint`, `npm run build`, `npm test` and `npm run test:browser`. Run `npm run deploy` once verified.
6. Check the home page, deep-link routing, `/api/health`, a product route and both demo experiences on the deployed HTTPS URL.

The Worker includes a cleanup trigger for expired demo workspaces and sessions. Keep the trigger attached to this Worker only. The static upload should contain the frontend build output and public media. The SQL archive, local test fixtures and environment files belong outside the upload.

Operator-managed real administrator provisioning is intentionally separate from the public interface. After creating a legitimate user through registration, use an authenticated Cloudflare D1 console to look up that account and insert its ID into `administrators`. Never create public shared administrator credentials. Recruiter administrator access is available through the demo.

Official references

- [Cloudflare CLI for coding agents](https://developers.cloudflare.com/cf/agents/)
- [D1 transactional batches](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
- [Turnstile server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
