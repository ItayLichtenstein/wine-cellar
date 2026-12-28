# Wine Cellar

[![CI](https://github.com/ItayLichtenstein/wine-cellar/actions/workflows/ci.yml/badge.svg)](https://github.com/ItayLichtenstein/wine-cellar/actions/workflows/ci.yml)

A web app for managing home wine fridges: a visual map of every shelf and slot, drinking windows at a glance, shared households with real-time sync, and friends who can browse each other's cellars.

> **Status:** live in English at [wine-cellar-app-en.vercel.app](https://wine-cellar-app-en.vercel.app) and in Hebrew at [the-wine-cellar-app.vercel.app](https://the-wine-cellar-app.vercel.app) (sign in with Google). All 8 stages are built: cellar, households with live sync, multiple fridges with a model catalog, friends and privacy, wishlist, stats, and an MCP server so your own AI can manage the cellar with you.

<p align="center"><img src="docs/images/readme-cellar-light.jpg" alt="The home screen of a demo cellar in light mode, in Hebrew and in English" width="720"></p>
<p align="center"><img src="docs/images/readme-cellar-dark.jpg" alt="The same screen in dark mode" width="720"></p>
<p align="center"><sub>A demo cellar. Label photos from Wikimedia Commons (<a href="docs/images/CREDITS.md">credits</a>).</sub></p>

## Highlights

- **Visual fridge layout** that matches the real fridge: rows, front/back layers, stacks. Start from a model preset and adjust.
- **Drinking-window colors**: each vintage shows whether it is past its peak, at its peak, or still young.
- **Shared households**: several accounts, one cellar, live updates.
- **Friends and privacy**: friends can browse your cellar; prices stay hidden unless you allow them, per friend.
- **AI through your own assistant** (Claude, ChatGPT, Gemini): an MCP server lets your own AI read the cellar, add bottles from a label photo, and move or drink bottles. You choose at sign-in whether it makes changes itself (each one listed with an undo) or only suggests drafts you approve.
- **Hebrew first**, full right-to-left support, mobile first, installable as a PWA. On a computer the bottom bar becomes a side menu and sheets open as centred dialogs.
- **Light and dark looks** that follow the phone, with tokens for every colour and contrast checked against WCAG (4.5:1 for text, 3:1 for field borders).

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, Row Level Security, Realtime) · Vercel

## Security model

Authorization is enforced **in the database** with Row Level Security, not in the UI. Each cellar is isolated by composite foreign keys, anonymous users have no grants at all, and email addresses never leave Supabase Auth. Automated pgTAP tests check all of this. See [`docs/security.md`](docs/security.md).

## Engineering notes

- **Authorization lives in Postgres.** Every table has RLS; reads go through helpers like `can_read_cellar()` so a policy is written once. Friends read a cellar, only the household writes, and prices sit in their own table because RLS filters rows, not columns.
- **RLS says what you *may* see; the query says what you *want*.** Once friends exist, every list query filters by cellar, and an architecture test fails the build on one that doesn't ([ADR 0008](docs/decisions/0008-queries-name-their-cellar.md)).
- **Multi-step changes are single transactions** (joining a household with your bottles, accepting a friendship, "we drank it") implemented as `security definer` functions with a pinned `search_path` and their own permission checks.
- **Invite and share tokens**: 32 random bytes, stored only as a SHA-256 hash, carried after `#` so they never reach a server log. Guests without an account have no table access at all; their only door is one function that takes the token.
- **Defense in depth**: CSP and security headers, EXIF stripped from photos in the browser, CSV export escaped against formula injection, CI fails if a server secret ever lands in the browser bundle.
- **AI without an AI bill**: the site never calls a model. Your own assistant connects to `/api/mcp` through OAuth 2.1 (Supabase Auth, PKCE, a consent screen), and a PostgREST pre-request hook limits any AI token to reads, drafts and a short list of functions ([ADR 0009](docs/decisions/0009-ai-clients-read-only-in-the-database.md), [ADR 0013](docs/decisions/0013-ai-edit-mode-with-undo.md)).
- **Measured, then trimmed**: on the free tier the first wall is database egress, so it was measured per endpoint before changing anything. Label thumbnails now go out as versioned links the phone caches (`private, immutable`, cleared on sign-out), AI tools skip them, and one change means one refresh. A home visit went from ~620KB to ~80KB ([ADR 0014](docs/decisions/0014-ready-to-grow.md)).
- **Tests**: Vitest for pure logic (400+ tests), pgTAP for every permission rule (400+ database assertions), Playwright on WebKit at iPhone size for touch, drag and sheets, and CI that also runs a production build. An [AI exam](docs/ai-eval.md) gives a real model tasks taken from real failures, several runs each, and checks the cellar afterwards rather than what the model said.

## Documentation

The docs are written in Hebrew.

| | |
|---|---|
| [`docs/product-spec.md`](docs/product-spec.md) | Product specification |
| [`docs/data-model.md`](docs/data-model.md) | Data model, ERD and permissions matrix |
| [`docs/decisions/`](docs/decisions/) | Architecture Decision Records |
| [`docs/security.md`](docs/security.md) | Security checklist |
| [`docs/spec-status.md`](docs/spec-status.md) | What is built, partial or missing, against the spec |
| [`docs/bug-scan-plan.md`](docs/bug-scan-plan.md) | Running log of every bug found and how it was fixed |
| [`docs/ai-eval.md`](docs/ai-eval.md) | The AI exam: real tasks, checked against the database |
| [`docs/backup.md`](docs/backup.md) | Nightly encrypted backup and the restore drill |

## Running locally

Requires Node.js 22, Docker and the Supabase CLI.

```bash
npm install
supabase start        # local Postgres, Auth and Studio in Docker
cp .env.example .env.local   # then paste API_URL and PUBLISHABLE_KEY from `supabase status`
npm run dev           # http://localhost:3000
npm test              # unit tests (Vitest)
npm run test:db       # database tests (pgTAP)
npm run test:e2e      # iPhone checks (Playwright, WebKit)
```

Google sign-in is not needed locally: open [`/dev-login`](http://localhost:3000/dev-login) to sign in as a seeded test user (`/dev-login?as=new` for an empty account). The route answers 404 outside development and against a non-local database.

## License

The code is under the [MIT License](LICENSE). The label photos in the screenshots and in `scripts/demo-cellar/` keep their own Wikimedia Commons licenses ([credits](docs/images/CREDITS.md)).
