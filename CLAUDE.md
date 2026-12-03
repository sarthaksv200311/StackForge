# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

StackForge is an AI website-builder: users describe a site, an OpenAI-backed server generates/revises the HTML, and projects are versioned, previewable, and publishable to a community page. Credits gate generation (a revision requires >= 5 credits).

Two independent npm packages (no root package.json, no workspace, no tests configured):

- `client/` — React 19 + Vite + TypeScript + Tailwind v4 + shadcn/base-ui
- `server/` — Express 5 + TypeScript (ESM, run via `tsx`) + Prisma 7 (PostgreSQL) + better-auth + `openai`

## Commands

Client (`cd client`):
- `npm run dev` — Vite dev server
- `npm run build` — `tsc -b && vite build`
- `npm run lint` — ESLint

Server (`cd server`):
- `npm run server` — dev with nodemon + tsx (watches `server.ts`)
- `npm start` — `tsx server.ts`
- `npm run build` — `tsc`
- Prisma: `npx prisma migrate dev`, `npx prisma generate` (config in `prisma.config.ts`, needs `DATABASE_URL`, PostgreSQL >= 15)

## Architecture

**Server** (`server/server.ts`): Order matters — request logger → CORS (`TRUSTED_ORIGINS`, comma-separated, credentials on) → better-auth handler at `/api/auth/{*any}` → `express.json`. The auth handler must stay before the JSON body parser. Routers: `/api/user` (credits, create/list projects, publish toggle, purchase credits) and `/api/project` (revision, save, rollback, preview, published listing). Protected routes use `middlewares/auth.ts` (`protect`), which sets `req.userId` (typed in `types/express.d.ts`).

- Imports use the `.js` extension on `.ts` files (ESM/NodeNext) — keep that convention.
- Prisma client is generated into `server/generated/prisma` (not `node_modules`) and instantiated with the `@prisma/adapter-pg` adapter in `lib/prisma.ts`. Import from there, not `@prisma/client`.
- Schema models: User, WebsiteProject, Conversation, Version, Transaction, plus better-auth's Session/Account/Verification. Projects store versioned code; rollback switches versions.
- LLM calls go through `configs/openai.ts`; prompts live in `configs/prompts.ts`. Controllers (`controllers/projectController.ts`, `userController.ts`) deduct credits and persist Conversation/Version rows.
- `lib/logger.ts` (`createLogger`) is the logging convention in controllers.

**Client**: `App.tsx` defines routes (Home, Pricing, `/projects` list, `/projects/:projectId` editor, `/preview/:projectId[/:versionId]`, `/community`, `/view/:projectId`, `/auth/:pathname`, `/account/settings`); the Navbar is hidden on editor/preview/view pages. `configs/axios.ts` is the shared API client (`VITE_BASEURL`, default `http://localhost:3000`, `withCredentials` for cookie sessions). Auth uses `lib/auth-client.ts` (better-auth client) with `@daveyplate/better-auth-ui` wired in `providers.tsx`. Path alias `@` → `client/src`. `client/src/assets/` contains reference material (`System Prompt.txt`, `schema.prisma`) not used at runtime.

## Environment

Both packages have a `.env` (git-ignored in server; see `server/.env.example` for `DATABASE_URL`). The server also expects better-auth, OpenAI, and `TRUSTED_ORIGINS` variables; the client expects `VITE_BASEURL`.
