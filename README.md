## MedFlow AI (backend)

Family medical-appointment helper API (NestJS + Prisma + PostgreSQL).

MedFlowAI is a Hebrew-first family assistant for coordinating a single patient’s medical appointments: family members can add, update, cancel, and ask questions in natural WhatsApp messages (1:1 chats need no wake word; group chats use “חנטריש”), and the system stores everything in Postgres (appointments, prep notes, checklists, and optional transport) while using an LLM to extract structured details and answer grounded, conversational questions from the saved data.

**New here?** Start with **[`GUIDE.md`](GUIDE.md)** — a readable tour of the project (WhatsApp, grounded AI, memory strategy). For a compact technical map, see **[`ARCHITECTURE.md`](ARCHITECTURE.md)**.

### Dates and time (Stage 2)

- **`dateTime` is stored in UTC** in PostgreSQL. Send ISO 8601 strings from clients (e.g. `2026-06-01T10:00:00.000Z`).
- **`GET /api/appointments/next`** returns the single earliest appointment with `dateTime >= now`, where `now` is the server clock (typically UTC in production).
- **`GET /api/appointments/upcoming`** lists future appointments from an optional `from` query (ISO datetime); default `from` is now. Query `limit` defaults to `20` (max `100`).

### Stage 2 API surface

| Area | Endpoints |
|------|-----------|
| Notes | Part of appointment create/update/list responses (`notes` field). |
| Requirements (checklist) | `POST/GET/PATCH/DELETE` under `/api/appointments/:appointmentId/requirements` |
| Convenience | `GET /api/appointments/upcoming`, `GET /api/appointments/next` |
| Visit shifts | `GET/PUT/PATCH/DELETE` under `/api/shifts`; roster dropdown `GET /api/shifts/family-members` |

### Stage 3 — AI (extraction + grounded Q&A)

Requires **`OPENAI_API_KEY`** (see [`.env.example`](.env.example)). Optional: `OPENAI_MODEL`, `OPENAI_BASE_URL`, **`PATIENT_NAME`** (Hebrew label for prompts; defaults to a generic “single patient / father” wording).

| Endpoint | Purpose |
|----------|---------|
| `POST /api/query/answer` | Body `{ "question": "..." }` → `{ "answer": "..." }`. Answers use **only** upcoming appointments + requirements from the DB, phrased in Hebrew via the model. JWT required. |
| `POST /api/ai/extract` | Body `{ "text": "..." }` → validated partial extraction (`title`, `dateTime`, `location`, `notes`, `requirements[]`). JWT required. |

Answers and extraction errors exposed to users are in **Hebrew** where applicable. No live OpenAI calls in unit tests by default.

### Stage 4 — WhatsApp (Meta Cloud API)

The bot is implemented in [`src/whatsapp/`](src/whatsapp/). It uses the **same** appointment + AI logic as the REST API.

| Behavior | Details |
|----------|---------|
| **Webhook** | `GET /api/whatsapp` — Meta verification (`hub.verify_token` must match **`WHATSAPP_VERIFY_TOKEN`**). `POST /api/whatsapp` — inbound messages (expects Meta **WhatsApp Cloud API** JSON). |
| **Signature** | If **`WHATSAPP_APP_SECRET`** is set, `X-Hub-Signature-256` is verified (requires Nest `rawBody`, already enabled). If unset, signature check is skipped (dev only). |
| **Who can write** | Sender must be on the **family roster** (`FamilyMember` table or `ALLOWED_PHONE_NUMBERS` env). Unknown → Hebrew rejection. Web login links a `User` to one `FamilyMember`. |
| **Routing** | Appointment flow via wake word `חנטריש` (list / Q&A / create / update / cancel). **Shifts** use explicit keywords: `משמרת` (assign/replace/clear one block) and `משמרות` (7-day grid). Group chats also accept shift keywords without `חנטריש`. |
| **Outbound** | If **`WHATSAPP_ACCESS_TOKEN`** and **`WHATSAPP_PHONE_NUMBER_ID`** are set, replies are sent via Graph API. If either is missing, the intended reply is **only logged** (`[WhatsApp לא מוגדר]`) — useful for local testing without Meta tokens. |

**AI:** Set **`OPENAI_API_KEY`** for extraction and Q&A over WhatsApp.

**Expose your local API to Meta:** Meta needs a **public HTTPS** URL. Use a tunnel (e.g. [ngrok](https://ngrok.com/)) pointing at `http://localhost:3000`, then in the Meta Developer app set **Callback URL** to `https://<your-tunnel>/api/whatsapp` and the same **Verify token** as `WHATSAPP_VERIFY_TOKEN`.

### Minimal SPA (`web/`)

React + Vite app (RTL Hebrew UI): login/register, next appointment, AI question box, appointments table. In dev, Vite **proxies** `/api` → `http://localhost:3000`. For a **hosted** API, build with `VITE_API_BASE_URL=https://your-api-host.up.railway.app` (no trailing slash) and add that SPA origin to **`CORS_ORIGINS`** on the API.

```bash
# Terminal 1 — API
npm run start:dev

# Terminal 2 — UI (after: cd MedFlowAI && npm install --prefix web)
npm run web:dev
```

Open **http://localhost:5173**. Ensure DB migrated + seeded; use seed users or register. For **Stage 3** questions, set `OPENAI_API_KEY` in `.env`.

### Local database (Docker)

PostgreSQL matches [`.env.example`](.env.example): user `postgres`, password `postgres`, database `medflow`. **Docker maps Postgres to host port `5434`** to reduce clashes with services on `5432`–`5433`. If `5434` is also taken, edit `docker-compose.yml` (left side of `ports`) and the port in `DATABASE_URL`.

```bash
docker compose up -d
cp .env.example .env   # set JWT_SECRET (and other secrets) before production
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```

Stop/remove containers (data kept in the Docker volume until you remove it):

```bash
docker compose down
```

### Deploy on Railway

The repo includes a **[`Dockerfile`](Dockerfile)** (Node 20 + Prisma generate + Nest build) and **[`railway.toml`](railway.toml)** so Railway builds from Docker. Each deploy runs **`prisma migrate deploy`** then starts the API.

#### 1. Create the project

1. Sign in at [railway.app](https://railway.app) → **New project** → **Deploy from GitHub** → pick this repo.
2. Railway creates a service; ensure it uses the **Dockerfile** (default when `railway.toml` is present).

#### 2. Add PostgreSQL

1. In the project → **New** → **Database** → **PostgreSQL**.
2. Open your **API** service → **Variables** → **Reference variable** → choose the Postgres plugin’s **`DATABASE_URL`** (or copy `DATABASE_URL` from the Postgres service into the API service). The API and Prisma expect this name.

#### 3. Set required variables (API service)

| Variable | Notes |
|----------|--------|
| `JWT_SECRET` | Long random string (required). |
| `CORS_ORIGINS` | Optional. Comma-separated origins for your hosted SPA (e.g. `https://medflow-web.vercel.app`). Localhost stays allowed without this. |
| `OPENAI_API_KEY` | If you use AI / WhatsApp extraction. |
| `WHATSAPP_*` | As in [`.env.example`](.env.example) when WhatsApp is live. |

**If the deploy crashes immediately** with `Configuration key "JWT_SECRET" does not exist`: open the **API** service → **Variables** → add **`JWT_SECRET`** (any long random string, e.g. 32+ characters). Redeploy. The same happens locally if `.env` is missing that key.

Without **`DATABASE_URL`** (from Postgres), the container will fail at **`prisma migrate deploy`** — link or paste the variable from your Railway Postgres service into the API service.

**`PORT`** is set automatically by Railway — the app already reads `process.env.PORT`.

#### 4. Public URL & Meta webhook

1. API service → **Settings** → **Networking** → **Generate domain** (e.g. `https://medflow-api-production.up.railway.app`).
2. WhatsApp webhook callback: `https://<your-railway-domain>/api/whatsapp`.

#### 5. Login, forgot password, and removing a user

- **Phone format:** use digits with country code, e.g. `972521234567` (with or without `+`; the API normalizes on login/register).
- **Forgot password:** login → **שכחתי סיסמה** → phone → **6-digit code** via **WhatsApp** (`WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`).
  - **Plain text** only works if you messaged the business number in the **last 24 hours** (rolling window from your last inbound message — not “once ever”).
  - For codes **anytime** (no 24h wait), add an approved **OTP template** in Meta and set `WHATSAPP_OTP_TEMPLATE_NAME` (+ optional `WHATSAPP_OTP_TEMPLATE_LANG=he`) on Railway.
  - If send fails, the app shows a Hebrew error (no silent success).
- **WhatsApp bot:** in a **1:1 DM** it replies to every message (no wake word needed); in a **group chat** the message must include `חנטריש`. It addresses you by name with gendered Hebrew, remembers recent turns for follow-ups, and confirms before destructive cancels. Examples (DM; prefix with `חנטריש` in a group):
  - `מה התורים?` — list upcoming appointments from the DB
  - `לאבא יש תור ב-27.5 ב…` — create (location defaults to `ייקבע` if omitted)
  - `תבטל את התור ב-27.5` — asks `…האם לבטל?` and deletes only after you reply `כן`
  - `מתי התור הבא?` then `ומה עם הבא?` — grounded Q&A with follow-up memory
- **Clear fake data / start fresh:** locally `npm run prisma:reset` (wipes DB, re-runs migrations, empty seed). On Railway: Postgres query or shell with the same command against `DATABASE_URL`.
- **Register again:** delete the old row first (Railway Postgres → Query, or Shell with `npx prisma db execute`):

```sql
-- replace YOUR_PHONE with normalized 972… (no +)
DELETE FROM "PasswordResetToken" WHERE "userId" IN (
  SELECT u.id FROM "User" u
  JOIN "FamilyMember" fm ON fm.id = u."familyMemberId"
  WHERE fm."phoneNumber" = 'YOUR_PHONE'
);
DELETE FROM "MedicalDocument" WHERE "uploadedByUserId" IN (
  SELECT u.id FROM "User" u
  JOIN "FamilyMember" fm ON fm.id = u."familyMemberId"
  WHERE fm."phoneNumber" = 'YOUR_PHONE'
);
DELETE FROM "User" WHERE "familyMemberId" IN (
  SELECT id FROM "FamilyMember" WHERE "phoneNumber" = 'YOUR_PHONE'
);
```

Then use **הרשמה** in the app with a new password.

#### 6. Seed family roster (one-off, no phone numbers in git)

Set on the **API** service (and in local `.env`):

- `ALLOWED_PHONE_NUMBERS` — comma-separated allowed phones (access list). Name/gender live in the `FamilyMember` table (set at registration); `:שם:male|female` is an optional bootstrap (see [`.env.example`](.env.example))
- `PATIENT_PHONE` — dad’s number for WhatsApp second-person (אתה/לך)

After deploy, from your Mac (with [Railway CLI](https://docs.railway.com/cli)):

```bash
railway link
railway run npm run prisma:seed
```

Or locally: `npm run prisma:seed` with the same variable in `.env`.

This fills the `FamilyMember` table (name + gender live here once; app `User` is only login).

#### 6. Deploy the SPA elsewhere (optional)

Build the Vite app with your Railway API origin:

```bash
VITE_API_BASE_URL=https://your-railway-domain.up.railway.app npm run build --prefix web
```

Host `web/dist` on Vercel / Netlify / Cloudflare Pages. Add that site’s origin to **`CORS_ORIGINS`** on Railway.

---

<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
# medflow-ai
