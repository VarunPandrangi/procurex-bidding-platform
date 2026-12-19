# ProcureX

[Workflow overview](#workflow-overview) · [Quick check](#quick-check)

ProcureX is a web app for running competitive procurement. A buyer publishes a request for quotation (RFQ), invited suppliers bid or negotiate, and the buyer compares offers before finalizing an award.

![ProcureX showing buyer enquiry workspace](docs/screenshots/readme-preview.jpg)

[ProcureX sign-in for the buyer and supplier workspaces](docs/screenshots/role-sign-in.jpg)

[Buyer enquiry workspace](docs/screenshots/enquiry-workspace.jpg) · [Completed negotiation round](docs/screenshots/negotiation-award.png)

## What you can try

| Role | Workflow |
| --- | --- |
| Buyer | Create an RFQ, invite suppliers, monitor ranking updates, simulate an award and export results |
| Supplier | Sign in with your invited account, open a single-use link, bid or revise an offer, and follow your own rank |
| Admin | Manage accounts and review the audit trail |

The backend enforces RFQ state transitions, bid revision rules, deadline extensions, and award coverage. Socket.IO publishes updates, PostgreSQL stores procurement records, and the audit log links events with SHA-256 hashes. The React frontend includes separate buyer, supplier and admin workspaces. Enquiry tabs and confirmations use [Base UI](https://base-ui.com/) for keyboard navigation and focus management.

### Review enquiries

Open **Procurement analytics** as a buyer. Set the creation dates in UTC. The weekly chart and totals cover this date range. The table filters let you inspect unanswered enquiries, single offers, closed enquiries with offers, and awards above the reference cost. An enquiry can meet more than one condition. Select its number to review it. **Export matching rows as CSV** includes all matching pages. A blank measurement means the required data was unavailable.

![Buyer analytics for two negotiated awards from the local browser tests.](docs/screenshots/procurex-analytics.jpg)

The [mobile view](docs/screenshots/procurex-mobile.jpg) uses the same data. The two example records come from repeat runs of the local workflow test. **No offers** and **Single offer** count active or closed enquiries that still need a decision. A recorded negotiation award removes the enquiry from this queue, even when the parent RFQ remains closed. A dash indicates that no measurement is available. For example, price spread requires at least two comparable offers.

## Walk through a negotiation

1. Sign in as the buyer, create an enquiry, and assign at least two suppliers. Save and reopen the draft to check that items and assignments persist.
2. Publish the enquiry. In **Overview**, copy the invitation for each supplier. Each link can be redeemed once from its assigned supplier account.
3. Sign in as an invited supplier in a separate browser profile, open the enquiry, accept the terms, and submit a bid. Repeat with a second supplier.
4. Close the original enquiry as the buyer. Open **Negotiations** and invite at least two suppliers who accepted. Their follow-up offers appear separately from the original bids.
5. Close the round, select an allocation, preview its cost, and record the final award. The parent enquiry's audit log records the decision.

![Review the enquiry after you invite suppliers.](docs/screenshots/enquiry-workspace.jpg)

![Review the recorded award and the final allocation.](docs/screenshots/negotiation-award.png)

## Run locally

Use Node.js 20.12 or newer. Start Docker Desktop, then run this from the repository root in PowerShell, Command Prompt, or your usual terminal:

```sh
npm run dev
```

The first run can take a few minutes. The launcher installs any missing dependencies, creates an ignored `backend/.env` with fresh local signing keys, starts PostgreSQL and Redis if needed, and migrates the local `procurement_dev` database. It adds the demo accounts when that database has no users. Press Ctrl+C to stop the API and frontend. The databases remain available for the next run.

Open the [app](http://127.0.0.1:5173), [API health endpoint](http://127.0.0.1:3000/api/health) or [development API docs](http://127.0.0.1:3000/api/docs). The Vite server forwards API and Socket.IO requests to the configured API port. Try `buyer1@platform.local` with `Buyer@Secure123`, or `supplier1@platform.local` with `Supplier@Secure1`. Open the buyer and supplier sessions in separate browser profiles.

If either app port is busy, set `PORT` or `PROCUREX_WEB_PORT` in `backend/.env` and restart. Set `PROCUREX_SEED_DEMO=0` to skip demo credentials.

### Use existing services

For a setup without Docker, create a database named `procurement_dev` in your local PostgreSQL and start Redis. Copy [the environment template](backend/.env.example) to `backend/.env`, set the database and Redis URLs, and replace the example signing keys with distinct random values. Run `npm run dev` from the root. For a database with another name, run `npm run setup` and `npm --prefix backend run migrate` before starting the app. To add the demo accounts to a disposable local database, run `npm --prefix backend run seed`.

Use `npm run setup` to install both apps' locked dependencies, `npm run build` to compile them, and `npm test` to run the unit suites. For separate hosting, set `VITE_API_URL` to the API origin and `FRONTEND_URL` to the UI origin. A same-origin deployment should forward `/api` and `/socket.io`.

![Choose the workspace for your account.](docs/screenshots/role-sign-in.jpg)

The development server transpiles TypeScript on demand. Run `npm run build` for full type checks before you ship a change.

## Verification

Run each command from its project directory.

| Directory | Command | Coverage |
| --- | --- | --- |
| `backend` | `npm run build` | TypeScript build |
| `backend` | `npm run test:unit -- --runInBand` | RFQ transitions, rank calculations, bid rules and other unit logic |
| `backend` | `npm run test:integration` | API integration with PostgreSQL and Redis, using the test services from Compose |
| `frontend` | `npm run build` | TypeScript and Vite build |
| `frontend` | `npm test` | Vitest component and route-guard tests |
| `frontend` | `npm run test:e2e -- negotiation-workspace.spec.ts` | Seeded browser workflow for sign-in, invitation redemption, session restoration, bidding, and award. Install Chromium with `npx playwright install chromium` and start the seeded API first. |

The test runner uses [backend/.env.test.example](backend/.env.test.example) as its local defaults. Copy it to an ignored `backend/.env.test` for a local override.

Use [backend/.env.example](backend/.env.example) as the local configuration reference. The Compose test database listens on port 5433. Use deployment-specific credentials and signing secrets for other environments.

## Repository map

- [Backend modules](backend/src/modules) implement auth, RFQs, negotiation, scheduling and real-time updates.
- [Database migrations](backend/src/database/migrations) define the PostgreSQL schema.
- [Frontend source](frontend/src) contains the role-specific routes and UI.
- [Project specification](MASTER_EXECUTION_FILE.md) describes the original workflow and requirements.
- [QA report](QA_REPORT.md) records the original QA pass.

## Follow a competitive enquiry

```mermaid
flowchart LR
  A["Buyer publishes RFQ"] --> B["Invited suppliers submit separate offers"]
  B --> C["Backend applies bidding rules"]
  C --> D["Buyer compares offers"]
  C --> E["Supplier sees its own rank"]
  D --> F["Award and audit history"]
```

This workflow gives a procurement team a record of how offers changed and why an award was made. Open a buyer and supplier session side by side to see how each role's view differs.

## Workflow overview

![Competitive bid workflow](docs/workflow.svg)

1. Publish an RFQ.
2. Accept an invitation.
3. Submit and rank bids.
4. Record the award.

## Quick check

1. Start the local stack.
2. Create an enquiry as a buyer.
3. Use a supplier account to accept the invitation.
4. Submit a bid.
5. Open the buyer ranking before you record an award.

**Expected result.** The buyer sees the supplier bid in the rankings. The audit log shows the recorded award.

**If the check fails.** Use a separate session for the supplier. If the invitation was used, open the enquiry from the account that accepted it.
