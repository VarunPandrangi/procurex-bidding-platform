# ProcureX

ProcureX is a web app for running competitive procurement. A buyer publishes a request for quotation (RFQ), invited suppliers bid or negotiate, and the buyer compares offers before finalizing an award.

![ProcureX sign-in for the buyer and supplier workspaces](docs/screenshots/role-sign-in.jpg)

## What you can try

| Role | Workflow |
| --- | --- |
| Buyer | Create an RFQ, invite suppliers, monitor ranking updates, simulate an award and export results |
| Supplier | Accept an invitation, bid or revise an offer, and follow your own rank |
| Admin | Manage accounts and review the audit trail |

The backend enforces RFQ state transitions, bid revision rules and deadline extensions. Socket.IO publishes updates, PostgreSQL stores procurement records, and the audit log links events with SHA-256 hashes. The React frontend includes separate buyer, supplier and admin workspaces.

## Run locally

Use Node.js 20 or newer and Docker Compose. From the repository root, open a terminal for the API:

```sh
cd backend
docker compose up -d --wait
npm ci
cp .env.example .env
npm run migrate
npm run seed
npm run dev
```

In another terminal, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Open the [app](http://localhost:5173), [API health endpoint](http://localhost:3000/api/health) or [development API docs](http://localhost:3000/api/docs). Vite forwards API and Socket.IO requests to port 3000. To host the UI separately, set `VITE_API_URL` to the API origin and `FRONTEND_URL` to the UI origin. A same-origin deployment should forward `/api` and `/socket.io` to the API.

The seed contains accounts for a disposable local database. Try `buyer1@platform.local` with `Buyer@Secure123`, or `supplier1@platform.local` with `Supplier@Secure1`. Use different browser profiles for buyer and supplier sessions.

## Verification

Run each command from its project directory.

| Directory | Command | Coverage |
| --- | --- | --- |
| `backend` | `npm run build` | TypeScript build |
| `backend` | `npm run test:unit -- --runInBand` | RFQ transitions, rank calculations, bid rules and other unit logic |
| `backend` | `npm run test:integration` | API integration with PostgreSQL and Redis, using the test services from Compose |
| `frontend` | `npm run build` | TypeScript and Vite build |
| `frontend` | `npm test` | Vitest component and route-guard tests |
| `frontend` | `npm run test:e2e` | Browser workflows. Install Chromium with `npx playwright install chromium` and start the seeded API first. |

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
