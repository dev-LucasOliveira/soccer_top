<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This project uses Next.js 16. APIs, conventions, and file structure may differ from training data. Before changing framework-specific behavior, read the relevant guide in `node_modules/next/dist/docs/` and heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Soccer Top — Agent Instructions

## Purpose

These instructions apply to coding agents working in this repository. Optimize for small, correct changes with minimal repository scanning and minimal noisy output.

## Read first

Read only the documentation relevant to the task:

- General architecture: `docs/architecture.md`
- Shared multiplayer behavior: `docs/multiplayer.md`
- Traditional multiplayer ranking: `docs/game-modes/ranking.md`
- Impostor: `docs/game-modes/impostor.md`
- Duelo: `docs/game-modes/duelo.md`
- Lista Secreta 1v1: `docs/game-modes/lista-secreta.md`

Do not load every document by default.

## Core invariants

- PostgreSQL through Prisma is the persistent source of truth for multiplayer state.
- Client state is a view/cache and must not be treated as authoritative.
- Never trust a raw `participantId` alone for privileged mutations. Preserve the existing participant, guest-token, authenticated-user, and creator checks.
- The creator is represented by `Session.creatorParticipantId`; do not infer creator status from join order.
- Do not change game rules, scoring, player-count constraints, round counts, or timeout behavior unless explicitly requested.
- Do not reveal hidden Impostor information to the impostor or to unauthenticated viewers.
- Keep mode-specific logic in its existing mode service instead of duplicating it in route handlers or UI components.

## Repository workflow

Before editing:

1. Identify the mode and lifecycle phase involved.
2. Read the relevant document listed above.
3. Search for exact symbols, route paths, and model fields before opening broad directories.
4. State a plan in at most five concise bullets.

While editing:

- Make the smallest safe change.
- Follow existing patterns before introducing abstractions.
- Do not refactor unrelated code.
- Do not add dependencies unless the task requires it and existing utilities cannot solve it.
- Do not edit generated Prisma client files under `app/generated/prisma/`.
- Do not edit `.env`, secrets, deployment configuration, migrations, or `prisma/schema.prisma` unless explicitly required.
- If changing Prisma models, create a migration and evaluate all readers/writers of the affected fields.
- Prefer server-side validation even when the UI already prevents an invalid action.

## Context and token efficiency

- Avoid scanning the entire repository.
- Start with targeted `rg`, `find`, and exact-file reads.
- Do not repeatedly reopen unchanged files.
- Prefer focused commands and focused tests over full logs.
- Use RTK-wrapped commands when available for verbose output, but use raw output when diagnosing subtle stack traces, timing, migrations, or realtime behavior.
- Do not narrate routine tool calls.
- Do not generate extra documentation or artifacts unless requested.
- Stop after three materially different failed attempts and report the blocker instead of looping.

## Validation

Choose the smallest validation set that can prove the change:

- Type/build integration: `npm run build`
- Lint: `npm run lint`
- Session moderation: `npm run test:session-moderation`
- Session activity: `npm run test:session-activity`
- Voice authorization: `npm run test:voice-auth`
- Um Só hints: `npm run test:um-so-hints`

For multiplayer changes, also reason through at least:

- creator and non-creator behavior;
- guest and signed-in participant identity;
- refresh/rejoin behavior;
- duplicate requests;
- removed participants;
- timeout or stale-state behavior;
- final round, restart, and return-to-lobby behavior.

## Final response format

Report only:

1. What changed.
2. Files changed.
3. Validation performed and result.
4. Remaining uncertainty or risk.
