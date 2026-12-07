# ProjectSync

**Real-time Kanban boards for small teams.** Plan work on a shared board, assign tasks, set priorities and due dates, discuss in comments, and watch every change appear on your teammates' screens the moment it happens.

[![CI](https://github.com/Hillary3000-web/CodeAlpha_Project-management-tool/actions/workflows/ci.yml/badge.svg)](https://github.com/Hillary3000-web/CodeAlpha_Project-management-tool/actions/workflows/ci.yml)

**[Live demo →](https://code-alpha-project-management-tool-sooty.vercel.app)** Click **“Try the demo”** to get a ready-made board with a teammate. No sign-up needed.

![A ProjectSync board with tasks in To Do, In Progress and Done, and the activity feed open](docs/screenshots/board.png)

## Features

- **Live collaboration.** Cards, comments and edits sync instantly over WebSockets. Avatars show who is on the board right now.
- **Kanban with drag and drop.** Move cards between columns with the mouse or the keyboard. The board updates optimistically, and the server decides the final order, so two people dragging at once can't scramble it.
- **Rich tasks.** Assignee, priority (Low to Urgent), due dates with overdue highlighting, descriptions and threaded comments.
- **Teams and permissions.** Owners invite people by email and can remove them. Removed members lose live access immediately, not on their next refresh.
- **Activity feed.** Every change is recorded: who moved what, who was invited, who commented.
- **Filters.** Search, “My tasks”, unassigned, and priority.
- **One-click demo.** Each visitor gets a private sample workspace.
- **Polished UI.** Light and dark themes, responsive down to phones, accessible dialogs and focus states.

| Task details | Dark theme |
| --- | --- |
| ![Task panel with status, assignee, priority, due date and comments](docs/screenshots/task.png) | ![The board in dark theme](docs/screenshots/board-dark.png) |

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, Vite, Tailwind CSS 4, TanStack Query, React Router, @hello-pangea/dnd, Socket.IO client |
| Backend | Node.js 24, Express 5, Socket.IO, Prisma ORM, Zod validation, JWT auth, bcrypt |
| Database | PostgreSQL 16 with versioned Prisma migrations |
| Quality | Vitest and Supertest (58 integration tests against a real database), ESLint |
| DevOps | Docker (non-root, health-checked), Docker Compose, GitHub Actions CI, Dependabot, Render + Vercel |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React app<br/>TanStack Query cache]
  end
  subgraph API[Express API]
    REST[REST routes<br/>auth · projects · tasks · comments]
    RT[Socket.IO<br/>rooms per board]
  end
  DB[(PostgreSQL)]

  UI -- "HTTPS + JWT" --> REST
  UI <-- "WebSocket + JWT" --> RT
  REST --> DB
  REST -- "board:changed" --> RT
```

1. A user changes something, e.g. drags a card. The UI updates instantly (optimistic update), then calls the REST API.
2. The API checks the user may access that board, validates the input with Zod, and writes to PostgreSQL in a transaction.
3. The API emits `board:changed` to that board's Socket.IO room. Every open client refetches just that board.

Live events only carry IDs, never data. Clients always read through the same permission-checked REST endpoints, so the socket layer can't leak anything.

## Security

- **Authorisation on every request.** Users can only see and change boards they own or were added to. Other boards answer `404`, not `403`, so their IDs can't be probed. An automated test checks each route against a signed-in stranger.
- **Authenticated WebSockets.** Sockets need a valid JWT, may only join permitted boards, and are removed from a board the moment access is revoked.
- **Safe ordering under concurrency.** Card moves lock the board row (`SELECT … FOR UPDATE`) inside a transaction and recompute positions server-side.
- **Credentials.**
  - bcrypt hashes.
  - Login tokens expire.
  - An unknown email and a wrong password get the same reply, after the same amount of work, so neither the message nor the timing shows which emails have accounts.
  - Demo accounts can't be signed into with a password.
- **Hardening.**
  - Strict input validation (Zod).
  - Request size limits.
  - Helmet security headers.
  - CORS allow-list.
  - Rate limits on sign-in, sign-up and demo creation.
  - The server refuses to start in production without a strong `JWT_SECRET`.

## Run it locally

### Option A: Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:8080. This starts PostgreSQL, the API on port 3000 and the web app.

### Option B: Node.js dev servers

Requirements: Node.js 22+ and a PostgreSQL database. `docker compose up db` starts one on port 5432.

```bash
# API
cd server
cp .env.example .env        # then set DATABASE_URL and JWT_SECRET
npm install
npx prisma migrate dev      # creates the tables
npm run dev                 # http://localhost:3000

# Web app (second terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

### Tests

The API tests make real HTTP and WebSocket calls against a real PostgreSQL database (no mocks):

```bash
cd server
createdb projectsync_test   # or: docker compose exec db createdb -U postgres projectsync_test
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/projectsync_test npm test
```

The tests cover sign-up and sign-in rules, access control on every route, card ordering under concurrent moves, the activity feed, the demo workspace, and live events including access revocation. CI runs them on every push and pull request.

## Project structure

```
client/                 React app
  src/pages/            Sign-in, dashboard, board
  src/components/board/ Columns, cards, task panel, sharing, activity
  src/components/ui/    Buttons, fields, dialogs, avatars
  src/hooks/queries.js  Data fetching + live board subscription
server/                 Express API
  src/routes/           auth, projects (+ members), tasks (+ comments)
  src/access.js         Who can access which board
  src/realtime.js       Socket.IO auth, rooms, presence
  src/demo.js           Demo workspace generator
  prisma/               Schema and migrations
  tests/                Integration tests
docker-compose.yml      Full local stack
render.yaml             API deployment blueprint
```

## Deployment

- **API:** Render (`render.yaml`). It runs `prisma migrate deploy` on start and is health-checked at `/api/health`. Environment variables:
  - `DATABASE_URL`: any PostgreSQL, e.g. Neon.
  - `JWT_SECRET`
  - `CLIENT_ORIGIN`
- **Web:** Vercel with root directory `client`. Set `VITE_API_URL` to the API's URL. `vercel.json` makes deep links work.

## Background

ProjectSync started as a task for the CodeAlpha software engineering internship. I later rebuilt it end to end:

- moved from SQLite to PostgreSQL
- fixed authorisation gaps
- added teams, presence, activity, priorities and due dates
- redesigned the interface
- added tests, Docker and CI

Built by [Hillary Chukwuma Prince](https://hillaryprince.com).
