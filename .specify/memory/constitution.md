<!--
Sync Impact Report
==================
Version change: (unversioned template) → 1.0.0
Bump rationale: initial ratification — all placeholders replaced with project-specific content.

Principles defined:
  - [PRINCIPLE_1_NAME] → I. Database Is the Single Source of Truth
  - [PRINCIPLE_2_NAME] → II. Never Fabricate — Ask Instead
  - [PRINCIPLE_3_NAME] → III. One Brain, Two Front Doors
  - [PRINCIPLE_4_NAME] → IV. Hebrew-First Experience
  - [PRINCIPLE_5_NAME] → V. Family-Only Access & Medical Data Privacy
  - (added) VI. Deterministic Core, Testable Without Live AI
  - (added) VII. Deliberately Narrow Scope

Added sections:
  - Technology & Data Constraints (was [SECTION_2_NAME])
  - Development Workflow & Quality Gates (was [SECTION_3_NAME])

Removed sections: none

Templates: not modified (dependent templates read this file at runtime).

Deferred TODOs: none. Ratification date set to first adoption via Spec Kit (2026-12-07).
-->

# MedFlowAI Constitution

## Core Principles

### I. Database Is the Single Source of Truth

PostgreSQL (accessed only through Prisma / `PrismaService`) is the sole source of truth for
appointments, requirements, contacts, shifts, roster, and conversation state.

- The LLM MUST be used only as a translator at the edges: natural language → proposed structured
  data (extraction) and structured facts → Hebrew phrasing (grounded Q&A).
- The LLM MUST NOT be treated as storage or as an authority on facts. Every answer about
  appointments, times, places, transport, requirements, contacts, or counts MUST derive from a
  facts payload loaded from the database for that request.
- Model output for writes is a proposal: the server MUST validate it and own the final values
  before persisting.

**Rationale**: A family relies on this data for real medical visits; a single auditable store is
the only way to keep every member's picture consistent and correct.

### II. Never Fabricate — Ask Instead

The system MUST NOT invent or default medically relevant facts.

- Missing information (e.g., an hour, a driver, a location) MUST be stored as unknown (e.g.,
  `timeKnown=false`) or with an explicit placeholder (e.g., `ייקבע`), never guessed.
- When required information is missing, the bot MUST ask a follow-up question rather than assume.
- Notes and extracted fields MUST be limited to what the user actually said.
- When asked about information that is not in the facts, the answer MUST say so plainly.

**Rationale**: A wrong appointment time is worse than an unknown one; trust is the product.

### III. One Brain, Two Front Doors

The WhatsApp bot and the web SPA MUST share the same backend services (`AppointmentsService`,
`QueryService`, `AiService`, etc.).

- Business rules MUST live in shared NestJS services, not in channel-specific controllers,
  webhook handlers, or the SPA.
- A behavior change for one channel MUST be evaluated for, and normally applied to, the other.
- New capabilities SHOULD be exposed through a shared service first, then wired into each channel.

**Rationale**: Users switch between WhatsApp and web; divergent logic produces divergent answers.

### IV. Hebrew-First Experience

- All end-user-facing text (bot replies, errors, web UI) MUST be in Hebrew; the web UI MUST be RTL.
- The bot MUST address known family members by name with correctly gendered Hebrew.
- AI answers MUST pass the Hebrew-only guard (with the approved allowlist of medical acronyms
  such as MRI/PET).
- Times MUST be stored in UTC and displayed in `Asia/Jerusalem`.
- Code, identifiers, logs, and developer docs MAY be in English.

**Rationale**: The users are an Israeli family communicating in Hebrew over WhatsApp.

### V. Family-Only Access & Medical Data Privacy

This system holds personal medical information and MUST treat it accordingly.

- Every interface MUST gate access to the family roster (`FamilyMember` / allowlist); unknown
  senders get a short Hebrew rejection and no data. REST endpoints exposing data MUST require JWT.
- In production, WhatsApp webhook signature verification (`WHATSAPP_APP_SECRET`) MUST be enabled.
- Secrets, phone numbers, real names, and medical data MUST NOT be committed to git; configuration
  comes from environment variables. Seed data in the repo MUST be fictitious or env-driven.
- Logs SHOULD avoid medical content and full phone numbers beyond what is needed for debugging.
- Destructive actions (cancel/delete) initiated by chat MUST require explicit confirmation.
- Conversation memory MUST stay ephemeral: bounded by TTL and size caps, and pruned on schedule.
- Data sent to the LLM provider MUST be limited to what the current request needs.

**Rationale**: Leaked or wrongly deleted medical data directly harms a real patient and family.

### VI. Deterministic Core, Testable Without Live AI

- Parsing of dates/times, validation, intent routing guards, and data merging MUST be implemented
  in deterministic code with unit tests, not delegated solely to the model.
- Unit tests MUST NOT make live OpenAI or Meta Graph calls; AI and messaging boundaries MUST be
  mockable.
- Bug fixes for parsing/routing regressions MUST add a test reproducing the original failing input.
- Features MUST degrade gracefully when external services are unconfigured (e.g., WhatsApp replies
  logged instead of sent) and MUST surface failures to the user in Hebrew rather than silently
  succeeding.

**Rationale**: LLM output is non-deterministic; the surrounding code is what makes the system
reliable and debuggable.

### VII. Deliberately Narrow Scope

- MedFlowAI serves one patient and a small family (≈5 people). Designs MUST optimize for that
  scale and MUST NOT add multi-tenant, multi-patient, or enterprise complexity without a
  constitution amendment.
- The system MUST NOT diagnose, give medical advice, or act as a general-purpose chatbot.
- Prefer the simplest approach that works (e.g., facts-JSON grounding over vector DBs or
  fine-tuning); added infrastructure MUST be justified in the feature plan.

**Rationale**: Narrow scope keeps the system understandable, cheap to run, and safe.

## Technology & Data Constraints

- **Stack**: NestJS (TypeScript) API, PostgreSQL + Prisma, OpenAI Chat API behind `AiService`,
  WhatsApp Cloud API behind `src/whatsapp/`, React + Vite SPA in `web/`, Docker on Railway.
- **Data access**: all reads/writes go through Prisma; no raw ad-hoc DB clients in application code.
- **Schema changes**: MUST ship as Prisma migrations in `prisma/migrations/` and be safe to apply
  via `prisma migrate deploy` on boot; destructive migrations MUST be called out in the plan.
- **Time**: `dateTime` stored in UTC; date-only bookings use `timeKnown=false`, never a sentinel hour.
- **External providers**: model name and base URL MUST be configurable via env; provider-specific
  code stays inside its module.
- **Configuration**: required env vars MUST be documented in `.env.example` and the README.

## Development Workflow & Quality Gates

- Work is planned via Spec Kit (`/speckit-specify` → `/speckit-plan` → `/speckit-tasks` →
  `/speckit-implement`); each plan MUST include a Constitution Check against the principles above.
- Before merge: `npm run lint`, `npm run build`, and `npm test` MUST pass; `web/` MUST build
  when touched.
- Changes affecting user-visible bot behavior MUST include example Hebrew inputs and expected
  replies in the spec or tests.
- Changes to architecture, data model, env vars, or user-facing flows MUST update `README.md`,
  `ARCHITECTURE.md`, and/or `GUIDE.md` accordingly.
- Commits SHOULD be small and focused with descriptive messages.

## Governance

- This constitution supersedes other practices and conventions in this repository. Where a
  feature plan conflicts with it, the plan MUST either comply or document a justified exception
  in its Complexity Tracking / Constitution Check section.
- **Amendments**: proposed via `/speckit-constitution`, recorded in this file with an updated
  Sync Impact Report, and committed separately from feature code.
- **Versioning**: semantic versioning — MAJOR for removing or redefining a principle, MINOR for
  adding a principle/section or materially expanding guidance, PATCH for clarifications.
- **Compliance review**: every spec, plan, and code review MUST check adherence to these
  principles; `/speckit-analyze` findings that cite a principle violation are blocking.
- Runtime development guidance lives in `README.md`, `ARCHITECTURE.md`, and `GUIDE.md`.

**Version**: 1.0.0 | **Ratified**: 2026-12-07 | **Last Amended**: 2026-12-07
