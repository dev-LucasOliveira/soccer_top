# Architecture

## Overview

Soccer Top is a Next.js 16 and React 19 football party-game application. It contains multiplayer session-based modes, solo modes, social/profile features, player datasets, and optional LiveKit voice chat.

The application uses:

- Next.js App Router and route handlers;
- TypeScript;
- PostgreSQL;
- Prisma 7 with the generated client under `app/generated/prisma/`;
- NextAuth v5 beta with Google authentication;
- LiveKit for multiplayer voice chat;
- Tailwind CSS 4;
- server-persisted multiplayer sessions and rounds.

## Source-of-truth boundaries

### Persistent multiplayer state

PostgreSQL through Prisma is authoritative for:

- sessions and selected game mode;
- participants and creator identity;
- rounds and round status;
- picks and votes;
- round and session results;
- mode configuration persisted on `Session` or `Round`;
- signed-in user statistics and match records.

The frontend should render server state and submit commands. It must not independently decide authoritative outcomes.

### Browser-local state

Browser state may be used for temporary UI state, solo drafts, navigation context, and credentials/tokens already supported by the existing participant flow. Treat it as non-authoritative.

## Main directories

### `app/`

Next.js routes, layouts, pages, API route handlers, SEO routes, and the generated Prisma client.

Important areas:

- `app/api/sessions/`: shared multiplayer API surface;
- `app/api/sessions/[code]/`: session read model and commands;
- `app/s/[code]/`: shared multiplayer session pages;
- `app/tradicional/`, `app/impostor/`, `app/duelo/`, `app/lista-secreta-mp/`: multiplayer landing/setup pages;
- `app/solo/`: solo game flows;
- `app/api/auth/`, `app/api/users/`, `app/api/friends/`, `app/api/leaderboard/`: identity and social features;
- `app/api/voice/`, `app/api/webhooks/livekit/`: voice integration;
- `app/generated/prisma/`: generated code; never hand-edit.

### `components/`

Shared UI and feature components. `components/voice-chat/` owns voice-chat UI. `components/seo/` owns reusable SEO presentation.

### `lib/`

Domain logic and server services. Route handlers should stay thin and delegate here.

Key shared files:

- `session.ts`: shared session progression, restart, return-to-lobby, standings, votes, and ranking session orchestration;
- `session-info.ts`: derived session phase and next-action information;
- `participant-auth.ts`: participant identity context;
- `creator-auth.ts`: creator authorization;
- `session-membership.ts`, `participants.ts`: membership and player/spectator handling;
- `round.ts`, `round-config.ts`, `round-result.ts`: shared round helpers;
- `mode-constraints.ts`, `game-modes.ts`: supported modes, player constraints, and presentation metadata;
- `pick-timeout.ts`, `ranking-round-timeout.ts`: timeout processing;
- `match-recording.ts`: signed-in match/stat persistence.

Mode services:

- `impostor-session.ts`;
- `duelo-session.ts`;
- `lista-secreta-mp-session.ts`.

Solo services include `guess-top-*`, `um-so-*`, and `solo-*` modules.

### `prisma/`

Database schema, migrations, seeds, data-import tools, corrections, audits, and validation scripts.

Do not confuse the legacy `prisma/migrations_sqlite/` history with the active datasource: `prisma/schema.prisma` uses PostgreSQL.

## Data model

### Catalog

- `Player`: searchable football-player record.
- `CuratedRanking`: curated ranking membership and order by list type/position.

### Multiplayer core

- `Session`: room, mode, lifecycle status, creator, current round, and mode-level configuration.
- `Participant`: player or spectator membership, optional signed-in user, and guest identity.
- `Round`: per-session round configuration and lifecycle.
- `Pick`: ranked player selections for a participant and round.
- `Vote`: one vote per voter per round.
- `RoundResult`: serialized round outcome.
- `SessionResult`: serialized final outcome.
- `RankingMeta`: participant message metadata for ranking rounds.

Several mode-specific payloads are serialized into existing fields, so inspect mode services and `lib/types.ts` before changing their shape.

### Identity and social

- `AppUser`: Google-authenticated application profile.
- `Friendship`: directed request/response relationship.
- `MatchRecord`: individual match history entry.
- `UserModeStats`: accumulated per-mode statistics.

## Application layering

The expected dependency direction is:

```text
Page/component
  -> API route handler
    -> lib domain/service function
      -> Prisma/database
```

Some server components may read server-side helpers directly, but mutation and authorization rules should remain centralized.

Route handlers should generally:

1. parse route params and request body;
2. validate required primitive fields;
3. call a domain function;
4. translate expected errors into an HTTP response.

Do not duplicate mode transitions or result computation in UI code.

## Multiplayer API map

Shared session commands/read model:

- `POST /api/sessions`: create a room and creator participant;
- `GET /api/sessions/[code]`: full viewer-specific session read model;
- `POST /api/sessions/[code]/join`: join or restore membership;
- `POST /api/sessions/[code]/mode`: select a mode;
- `POST /api/sessions/[code]/advance`: advance the current lifecycle phase;
- `POST /api/sessions/[code]/restart`: restart a completed game;
- `POST /api/sessions/[code]/return-to-lobby`: clear game state and return to mode selection;
- round CRUD under `/rounds` for traditional ranking;
- picks, votes, results, moderation, timeout, and voice endpoints under the same session code.

The `GET /api/sessions/[code]` handler is a critical read-model boundary. It performs viewer-specific masking, derives current state, processes applicable expired turns, and builds mode-specific view state. Changes here can affect every client poll/refresh.

## Authentication and authorization

There are two participant identity paths:

- signed-in application user;
- guest participant using the existing guest-token mechanism.

Privileged session mutations must preserve the existing checks in `participant-auth.ts` and `creator-auth.ts`. A matching participant ID sent by the client is not sufficient proof by itself.

Creator-only actions include configuration and lifecycle operations according to the existing services/routes. Do not replace explicit creator checks with “first participant” logic.

## Realtime behavior

The session UI obtains current state through the session API and mode-specific routes. Timeout processing can occur while reading state for active sessions. This means GET behavior is not always a pure database read: be careful when changing polling, idempotency, or timeout code.

Voice chat is separate from game-state persistence and uses LiveKit tokens, moderation, rate limiting, status checks, and webhook handling.

## Change guide

For a task involving:

- session creation/join/identity: start with `app/api/sessions/route.ts`, `join/route.ts`, `participant-auth.ts`, `session-membership.ts`, and `guest.ts`;
- phase transitions/restart/lobby: start with `session.ts`, `session-info.ts`, and the matching command route;
- traditional ranking: read `docs/game-modes/ranking.md`;
- Impostor: read `docs/game-modes/impostor.md`;
- Duelo: read `docs/game-modes/duelo.md`;
- Lista Secreta 1v1: read `docs/game-modes/lista-secreta.md`;
- database shape: inspect `prisma/schema.prisma`, all field readers/writers, and migrations;
- voice: inspect `components/voice-chat/`, `lib/voice-*`, and voice routes.
