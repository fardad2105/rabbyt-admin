# Rabbyt Hole: Super Admin

Production rebuild of the Rabbyt Super Admin prototype (`rabbyt-super-admin-main`) in Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and Zod 4.

## Getting started

```bash
cp .env.example .env.local   # DATA_SOURCE=mock by default
npm install
npm run dev                  # http://localhost:3000
npm test                     # prototype domain test suite
```

| Script | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js dev server, production build, production server |
| `npm test` | Runs the prototype's domain tests against `src/domain` |
| `npm run lint` / `typecheck` | ESLint and `tsc --noEmit` |

Node.js 22 or newer (the tests use Node's built-in TypeScript stripping).

## How the rebuild is organised

The prototype kept business rules and UI in separate files. The rebuild uses that split:

```
src/
├── domain/        The prototype's business rules, copied unchanged (access, campaigns,
│                  approvals, rewards, budgets, reporting…). Covered by tests/.
├── server/        Mock backend: demo state in server memory + session cookies.
├── services/      The data layer the UI talks to.
│   ├── contracts.ts   Interfaces the UI depends on
│   ├── schemas.ts     Zod view-models: the exact shape each screen renders
│   ├── mock/          Builds view-models by running src/domain on the demo state
│   ├── http.ts        Fetches the same view-models from the real backend
│   └── index.ts       Picks mock or http from DATA_SOURCE
├── actions/       Server Actions (switch member/workspace, archive, trash, restore…)
├── app/           Routes. (workspace)/ shares the sidebar, top bar and access preview.
├── features/      Screen components, one folder per prototype area
├── components/    Shell (sidebar, top bar, toasts, popovers) and UI primitives
├── config/        Env validation, porting plan
└── lib/           HTTP client, formatting, class names
tests/             Prototype tests (216 passing). tests/pending-ui/ holds tests for
                   screens not yet ported; they move back as each screen lands.
```

**Why the domain is copied unchanged.** The prototype's rules (who can approve, what can be deleted, how stock and budgets are counted) are detailed and already tested. Rewriting them would risk silent behaviour changes. Running them as-is keeps behaviour identical, and gives the backend team a tested reference implementation to port.

**Mock mode.** `src/server/store.ts` loads `team-demo.json` into server memory and applies the member and workspace chosen in the access preview (stored in cookies) before each call. Changes last until the server restarts; *Preview → Reset preview* restores the demo.

**Real backend.** Set `DATA_SOURCE=http` and `API_BASE_URL`. The backend returns the view-models in `services/schemas.ts`, validated on arrival. The workspace is sent as `X-Workspace-Id`. No page or component changes.

### Backend contract (phase 1)

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/shell` | | `ShellVM` |
| GET | `/campaigns/hub?status=&q=` | | `CampaignHubVM` |
| GET | `/campaigns/:id/overview` | | `CampaignOverviewVM` (404/403 → not found) |
| GET | `/campaigns/:id/header` | | `CampaignHeaderVM` |
| POST | `/campaigns/:id/duplicate` | | `ActionResult` |
| POST | `/campaigns/:id/archive` | `{ archived }` | `ActionResult` |
| POST | `/campaigns/:id/trash` | | `ActionResult` |
| POST | `/campaigns/:id/restore` | | `ActionResult` |

Each later phase adds its endpoints here.

## Porting status

Every prototype route exists in the app. Screens not yet rebuilt show which phase brings them and which prototype files they come from (`src/config/porting-plan.ts`).

| Phase | Screens | Status |
| --- | --- | --- |
| 0 | Domain layer + 216 tests, mock store, service layer | Done |
| 1 | Shell (sidebar campaign tree, workspace switcher, access preview, preview menu), Campaigns hub (tabs, grid/table, search, Trash, delete/restore), campaign header and Overview | Done |
| 2 | Create campaign, Edit campaign, Setup, Review & approval | Next |
| 3 | Rewards: workspace and campaign inventory, reward detail, create wizard, edit, budgets and costs, fulfilment | |
| 4 | Reports: landing, campaign reporting (summary, rewards & delivery, snapshots), play explorer, result delivery | |
| 5 | Brands (workspace and campaign), Game library and registration, Test game flow / Event rules, result connections | |
| 6 | Live Ops, Workspace settings (general, access, members, roles, connections, activity), Setup guide | |

## Design

Colours, type (Inter) and component shapes follow the prototype's `style.css`: plum sidebar `#291e31`, primary `#493153`, lilac accents, warm off-white surfaces. Tokens live in `src/app/globals.css` (`@theme`).
