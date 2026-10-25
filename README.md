<p align="center">
  <img src="Frontend/public/assets/landing/yakja-logo.png" alt="Yakja logo" width="100" />
</p>

<h1 align="center">Yakja</h1>

<p align="center">
  <strong>Keep what matters.</strong><br />
  A personal knowledge library for saving, organizing, finding, and returning to useful things from across the web.
</p>

<p align="center">
  <img alt="Node.js 24.16.0" src="https://img.shields.io/badge/Node.js-24.16.0-339933?logo=node.js&logoColor=white" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" />
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" />
  <img alt="MongoDB Atlas" src="https://img.shields.io/badge/Database-MongoDB%20Atlas-47A248?logo=mongodb&logoColor=white" />
</p>

---

## Overview

Yakja is a web application built around the idea of a **second brain**: a place to keep useful digital content so it can be found and revisited later instead of getting lost across bookmarks, feeds, and tabs.

The **BrainZen** workspace is Yakja's content library. It lets signed-in users save supported content types, add titles, descriptions, and tags, search their library, create share links, and set reminders for things they want to return to.

Yakja is built as a separate React frontend and Express API, with MongoDB Atlas as the database and Clerk for authentication.

## Highlights

- **Save content in one library.** Store links, titles, descriptions, content types, and tags.
- **Search by meaning and keywords.** Hybrid retrieval combines MongoDB Atlas Search with Atlas Vector Search, then merges the results using Reciprocal Rank Fusion (RRF).
- **Filter results.** Narrow searches by content type and tags.
- **Use specific content types.** The saved record keeps its actual type. Analytics intentionally groups types that don't have their own display category into **Other**; this is an analytics presentation choice, not a change to the saved type.
- **Share content.** Create and manage share-link records for individual content or the BrainZen library.
- **Set reminders.** Create, edit, complete, cancel, and delete reminders, optionally linking a reminder to saved content.
- **Email reminders.** A separate worker invokes a protected backend endpoint to process due reminders and deliver email through Gmail SMTP.
- **Protect user data.** Clerk authentication is combined with backend user resolution and ownership checks on user data operations.
- **Guard expensive routes.** Express middleware implements request-rate limits and a bounded concurrency queue for search.

## Feature details

### BrainZen content library

A content record can include a URL, title, type, optional description, tags, timestamps, and an embedding used for semantic retrieval. The backend validates incoming data and associates each saved record with the signed-in user.

Supported content types currently include:

`image`, `video`, `article`, `audio`, `pdf`, `youtube`, `instagram`, `facebook`, `tweet`, `x`, `chatgpt`, `gemini`, `perplexity`, `news`, `reddit`, and `other`.

The original type is stored on the record. Analytics has a limited number of visible categories, so types without their own category are grouped under **Other** in analytics only.

### Hybrid search

Yakja uses two retrieval paths:

1. **Lexical retrieval** uses MongoDB Atlas Search for keyword-oriented matching across searchable content fields, including title, description, and tag titles.
2. **Semantic retrieval** uses MongoDB Atlas Vector Search to retrieve conceptually related content using embeddings.
3. **Hybrid ranking** combines candidates from both paths using Reciprocal Rank Fusion (RRF), helping the result set benefit from both exact-term matches and semantic relevance.

The frontend creates 768-dimensional embeddings with Transformers.js and the `Xenova/all-mpnet-base-v2` model. The backend validates the embedding dimensions and uses them for vector retrieval.

> **Important:** MongoDB Atlas Search and Vector Search index definitions are configured in Atlas, not created by this repository automatically. The backend refers to indexes named `brainzen_lexical` and `brainzen_vector_index`. Search will not work correctly until the matching indexes and filter fields are configured in your Atlas database.

### Reminders and email processing

Reminders can have a title, note, scheduled time, and optional link to saved content. The backend validates dates and ownership, tracks reminder/email lifecycle states, and supports version checks to reject stale updates.

Email processing is separated from regular API requests:

1. A scheduled trigger calls the backend's internal reminder-email endpoint.
2. The endpoint verifies the `CRON_SECRET` bearer token.
3. The service atomically claims eligible due reminders, retrieves the user's verified email address from Clerk, and sends via Gmail SMTP.
4. The service records delivery state and handles retry eligibility for failures.

The one-shot trigger script is `Backend/scripts/run-reminder-email-worker.mjs`. A scheduler still needs to be configured separately for deployed use. Do not run the worker against production casually: a valid invocation can send real emails.

## Architecture

```mermaid
flowchart TD
    User[User's browser] --> UI[React + Vite frontend]
    UI --> Clerk[Clerk authentication]
    UI --> API[Express API]
    API --> Auth[Clerk middleware + user resolution]
    Auth --> Validation[Zod validation + route middleware]
    Validation --> Mongo[(MongoDB Atlas)]
    Validation --> Search[Hybrid search controller]
    Search --> Lexical[Atlas Search]
    Search --> Vector[Atlas Vector Search]
    Lexical --> RRF[Reciprocal Rank Fusion]
    Vector --> RRF
    RRF --> UI
    Scheduler[Scheduled trigger] --> Cron[Protected reminder endpoint]
    Cron --> ReminderService[Reminder email service]
    ReminderService --> Mongo
    ReminderService --> ClerkAPI[Clerk user API]
    ReminderService --> Gmail[Gmail SMTP]
```

### Request flow

For authenticated application routes under `/api/v1`, requests pass through Clerk authentication, the application-user resolution middleware, route-specific controls, validation, and the relevant controller. Controllers and database queries scope user-owned data to the authenticated application user.

The internal reminder-email endpoint is mounted separately and uses the `CRON_SECRET` bearer token rather than a user session.

## Planned deployment architecture

Yakja is planned to use **Vercel for the frontend** and **Railway for the backend API and scheduled reminder worker**. MongoDB Atlas stores application data, Clerk provides authentication, and Gmail SMTP sends reminder emails. This is the target architecture; production services, URLs, environment variables, and the schedule still need to be configured and verified.

```mermaid
flowchart TD
    Browser[User's browser] --> Frontend[Vercel frontend<br/>React + Vite static build]
    Frontend -->|VITE_API_URL| Backend[Railway backend web service<br/>Express API]
    Frontend --> Clerk[Clerk authentication]
    Backend --> Mongo[(MongoDB Atlas)]
    Backend --> ClerkAPI[Clerk API]
    Cron[Railway Cron Job<br/>one-shot worker script] -->|HTTPS + CRON_SECRET| Internal[Protected reminder endpoint]
    Internal --> ReminderService[Reminder email processor]
    ReminderService --> Mongo
    ReminderService --> ClerkAPI
    ReminderService --> Gmail[Gmail SMTP]
```

The services have separate responsibilities:

| Service | Responsibility | Key configuration |
|---|---|---|
| **Vercel frontend** | Serves the built React/Vite application from the `Frontend/` directory. | `VITE_API_URL` points to the public Railway backend origin; `VITE_CLERK_PUBLISHABLE_KEY` configures Clerk in the browser. The public frontend URL is used for the backend's `FRONTEND_ORIGIN` and `FRONTEND_URL` settings. |
| **Railway backend** | Runs the Express API and connects to MongoDB Atlas. | Configure `MONGOOSE_URI`, `CLERK_SECRET_KEY`, `FRONTEND_ORIGIN`, `FRONTEND_URL`, `CRON_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `GMAIL_FROM_NAME` in Railway's service variables. Railway supplies `PORT`. |
| **Railway reminder Cron Job** | Runs one bounded worker invocation on a schedule, then exits. | Uses `npm run worker:reminders`. Set `REMINDER_WORKER_BACKEND_URL` to the public HTTPS origin of the Railway backend and set `CRON_SECRET` to the same value used by the backend. |
| **External services** | Persist data, authenticate users, and deliver email. | MongoDB Atlas, Clerk, and Gmail SMTP must each be configured for the deployed environment. |

The reminder worker does not connect directly to MongoDB. It sends an authenticated HTTPS request to the backend's internal reminder endpoint, and the backend processes the batch. Keep the worker's `CRON_SECRET` identical to the backend's value, and never put that secret in frontend variables or commit it to the repository.

The local development instructions below are separate from this production topology. No Docker configuration or completed production deployment is included in this repository at present.

## Tech stack

| Area | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| Authentication UI / session | Clerk React |
| Client-side embeddings | Transformers.js, `Xenova/all-mpnet-base-v2` |
| Backend API | Node.js, Express 5, TypeScript |
| Authentication middleware | Clerk Express |
| Validation | Zod |
| Database and ODM | MongoDB Atlas, Mongoose |
| Lexical search | MongoDB Atlas Search |
| Semantic search | MongoDB Atlas Vector Search |
| Hybrid ranking | Reciprocal Rank Fusion (RRF) |
| Email | Nodemailer with Gmail SMTP |
| Code quality | ESLint |

## Repository structure

```text
Yakja/
├── Backend/
│   ├── scripts/
│   │   └── run-reminder-email-worker.mjs
│   ├── src/
│   │   ├── config/          # Content and reminder state constants
│   │   ├── controllers/     # Content, sharing, search, and reminder logic
│   │   ├── db/              # MongoDB connection
│   │   ├── middlewares/     # Auth, user resolution, rate and concurrency limits
│   │   ├── models/          # Mongoose models
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Email and reminder processing
│   │   ├── utils/           # Search, ranking, tags, and share utilities
│   │   ├── validations/     # Zod schemas
│   │   ├── app.ts           # Express application
│   │   └── index.ts         # Local server entry point
│   ├── package.json
│   ├── package-lock.json
│   └── tsconfig.json
├── Frontend/
│   ├── public/assets/       # Yakja branding and page imagery
│   ├── src/
│   │   ├── api/             # API clients
│   │   ├── components/      # Landing page, library, search, sharing, reminders
│   │   ├── css/             # Page and component styles
│   │   ├── types/           # TypeScript request and response types
│   │   ├── utils/           # Embedding and display helpers
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.ts
└── .gitignore
```

## Getting started

### Prerequisites

Install or prepare the following before running Yakja locally:

- **Node.js `v24.16.0`** (the version used for this project).
- npm, which is included with Node.js.
- A MongoDB Atlas database and connection string.
- A Clerk application with frontend publishable and backend secret keys.
- A Gmail account with an app password if you want to test email reminders.
- MongoDB Atlas Search and Vector Search indexes configured as described above.

Docker is **not currently configured** for this project. Run the frontend and backend as separate Node.js processes.

### 1. Clone the repository

```bash
git clone https://github.com/Yahyagitt/Yakja.git
cd Yakja
```

If you have been given access to this private repository, make sure you authenticate with GitHub before cloning.

### 2. Install backend dependencies

```bash
cd Backend
npm ci
```

Create `Backend/.env` and fill in the variables in the **Backend environment variables** section below. Do not commit this file.

### 3. Install frontend dependencies

Open a second terminal at the repository root:

```bash
cd Frontend
npm ci
```

Create `Frontend/.env` and fill in the variables in the **Frontend environment variables** section below. Restart Vite after changing frontend environment variables.

### 4. Configure the backend environment

Create `Backend/.env`:

```dotenv
# Required: MongoDB Atlas connection string
MONGOOSE_URI="your-mongodb-atlas-connection-string"

# Required: Clerk backend secret key (server only)
CLERK_SECRET_KEY="your-clerk-secret-key"

# Frontend origin allowed by the backend; use the exact local origin
FRONTEND_ORIGIN="http://localhost:5173"

# Optional but recommended: frontend URL included in reminder emails
FRONTEND_URL="http://localhost:5173"

# Required for scheduled reminder-email processing
CRON_SECRET="replace-with-a-long-random-secret"

# Required to send email reminders through Gmail SMTP
GMAIL_USER="your-sender@gmail.com"
GMAIL_APP_PASSWORD="your-gmail-app-password"

# Optional sender display name
GMAIL_FROM_NAME="Yakja Reminders"

# Optional; defaults to 300
PORT=3000

# Worker-only setting: backend origin, without a path
REMINDER_WORKER_BACKEND_URL="http://localhost:3000"
```

Notes:

- `FRONTEND_ORIGIN` should be the frontend's origin only, with no API path. The backend defaults to `http://localhost:5173` when this variable is omitted.
- Use the same `CRON_SECRET` for the backend and the scheduled worker. Never expose it to frontend code.
- `REMINDER_WORKER_BACKEND_URL` is used by the worker script. For local development, set it to `http://localhost:3000`. Local watch mode (`npm run worker:reminders:local`) only permits localhost and repeats approximately every five minutes; stop it with `Ctrl+C`. The one-shot command (`npm run worker:reminders`) is for a single batch, including scheduled production runs. Deployed backends must use HTTPS.
- Gmail app passwords and Clerk secret keys are private credentials. Never add real values to Git, screenshots, public issues, or frontend environment variables.
- If you are not testing reminder emails yet, you can configure the core API first and add the email variables before testing the worker.

### 5. Configure the frontend environment

Create `Frontend/.env`:

```dotenv
# Backend origin only; do not append /api/v1
VITE_API_URL="http://localhost:3000"

# Clerk publishable key; this key is intended for frontend use
VITE_CLERK_PUBLISHABLE_KEY="your-clerk-publishable-key"
```

Variables prefixed with `VITE_` are bundled into the client-side application. Only put values intended to be public in them. Never use a `VITE_` variable for `CLERK_SECRET_KEY`, `MONGOOSE_URI`, `GMAIL_APP_PASSWORD`, or `CRON_SECRET`.

### 6. Start Yakja locally

Run the backend in the first terminal:

```bash
cd Backend
npm run dev
```

The backend's `dev` command builds the TypeScript source and starts the compiled server. It does not currently run a watch process, so rerun the command after backend code changes.

Run the frontend in the second terminal:

```bash
cd Frontend
npm run dev
```

Open the Vite URL printed in the terminal, normally:

```text
http://localhost:5173
```

The backend defaults to port `3000` unless `PORT` is set differently.

## Available commands

Run commands from the corresponding folder.

### Backend

| Command | Purpose |
|---|---|
| `npm ci` | Install exact locked dependency versions |
| `npm run dev` | Build TypeScript and start the API locally |
| `npm run build` | Compile the backend into `Backend/dist/` |
| `npm run start` | Run the compiled server |
| `npm run worker:reminders` | Invoke one reminder-email batch against `REMINDER_WORKER_BACKEND_URL`, then exit; intended for scheduled production runs |
| `npm run worker:reminders:local` | Run the worker immediately and then repeat approximately every five minutes until stopped with `Ctrl+C`; local development only. It can send real emails, so use a development database and test recipients you control. |

### Frontend

| Command | Purpose |
|---|---|
| `npm ci` | Install exact locked dependency versions |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create a production frontend build in `Frontend/dist/` |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production build locally |

The repository currently keeps local test files out of GitHub, so the commands above describe the scripts available in the committed `package.json` files.

## API overview

All routes under `/api/v1` use the authenticated application-user pipeline.

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/v1/content` | Save content |
| `GET` | `/api/v1/get-content` | List the current user's saved content |
| `GET` | `/api/v1/content/:id` | Get a saved item by ID |
| `PATCH` | `/api/v1/content/:id` | Update a saved item |
| `DELETE` | `/api/v1/delete-content/:id` | Delete a saved item |
| `POST` | `/api/v1/search` | Run hybrid search |
| `POST` | `/api/v1/share` | Create a share record |
| `GET` | `/api/v1/share` | List the current user's share records |
| `GET` | `/api/v1/share/:shareId` | Retrieve data associated with a share ID |
| `DELETE` | `/api/v1/share/:shareId` | Remove a share record |
| `POST` | `/api/v1/reminders` | Create a reminder |
| `GET` | `/api/v1/reminders` | List active reminders and update overdue status |
| `PATCH` | `/api/v1/reminders/:id` | Update a reminder |
| `DELETE` | `/api/v1/reminders/:id` | Remove a reminder |
| `PATCH` | `/api/v1/reminders/:id/complete` | Mark a reminder done (removes it) |
| `PATCH` | `/api/v1/reminders/:id/cancel` | Cancel a reminder (removes it) |

The scheduled email trigger is separate from the user API:

| Method | Endpoint | Protection |
|---|---|---|
| `GET` | `/internal/cron/reminders/email` | Requires `Authorization: Bearer <CRON_SECRET>` |

The internal endpoint is intended for the scheduled worker, not the browser UI.

## Engineering decisions

A few design choices are important to how Yakja works:

- **User-scoped data access:** controllers query or modify records using the authenticated user's application ID, not only a client-supplied record ID.
- **Schema validation:** Zod validates request payloads before controller operations proceed.
- **Database constraints:** unique indexes protect content uniqueness and other identity/idempotency rules against duplicate records.
- **Atomic database operations:** content creation groups tag resolution and content persistence in a transaction; deletion groups related database changes in a transaction.
- **Optimistic concurrency:** content updates use a version field, while reminder updates use Mongoose's revision field to reject stale edits.
- **Reminder idempotency:** creation requests use an idempotency key and request hash to distinguish a safe retry from a conflicting request.
- **Claim-before-send:** the reminder processor atomically claims eligible work before attempting email delivery, and records its email lifecycle state.
- **Hybrid search:** keyword and vector retrieval paths are separately bounded and combined during ranking rather than treating semantic similarity as the only search method.
- **Request protection:** route-specific rate limits and search concurrency controls provide basic safeguards against excessive or expensive requests.

## Known constraints and deployment notes

- **No Docker setup yet.** Local development uses two Node.js processes and external services configured through environment variables.
- **MongoDB Atlas indexes are external configuration.** The required Search and Vector Search indexes must exist in the target database.
- **Rate-limit and concurrency state is in memory.** The current controls are process-local; they do not represent a single global limit if multiple backend instances run independently. A multi-instance deployment would need shared state or distributed coordination for strict global limits.
- **Reminder scheduling is separate from the API.** The worker script makes one invocation; production scheduling and worker environment variables must be configured on the hosting platform.
- **Email delivery depends on Gmail configuration and platform networking.** A successful build alone does not prove SMTP delivery works in production.
- **Production deployment is not documented as complete here.** Configure the hosting services, environment variables, Atlas indexes, and scheduler before relying on production reminders.
- **The first client-side embedding may be slower.** Transformers.js may need to initialize/download the embedding model in the browser before search is ready.

## Security checklist

Before running or deploying Yakja:

- Keep `Backend/.env` and `Frontend/.env` local; never commit them.
- Never expose `CLERK_SECRET_KEY`, `MONGOOSE_URI`, `GMAIL_APP_PASSWORD`, or `CRON_SECRET` to frontend code.
- Configure `FRONTEND_ORIGIN` to the exact frontend origin in each environment.
- Use HTTPS for a deployed backend and its scheduled worker.
- Use a long, random `CRON_SECRET` and keep the value synchronized only between the backend and worker.
- Restrict MongoDB Atlas network access to the extent supported by your hosting setup; avoid unrestricted IP access without evaluating the risk.
- Rotate any credential that has been exposed publicly or in a screenshot.

## Contributing

1. Use Node.js `v24.16.0` for a consistent local environment.
2. Run `npm ci` in both `Backend/` and `Frontend/`.
3. Create local environment files as described above.
4. Run the backend build and frontend build/lint checks before proposing changes.
5. Keep changes focused and avoid committing credentials, generated output, or private local notes.

## License

No root-level license file is currently included. Contact the repository owner before reusing or redistributing this code.

---

<p align="center">
  <strong>Yakja — Keep what matters.</strong><br />
  Save it once. Find it when it matters.
</p>
