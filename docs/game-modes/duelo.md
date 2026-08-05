# Duelo

## Entry points

- Landing/setup: `app/duelo/`
- Play page: `app/s/[code]/duelo/page.tsx`
- API routes: `app/api/sessions/[code]/duelo/`

## Main server modules

- `lib/duelo-session.ts`
- `lib/duelo-constants.ts`
- `lib/um-so-hints.ts` and related hint/score helpers where reused;
- `lib/pick-timeout.ts`;
- shared session read/authorization helpers.

## Configuration

From `lib/duelo-constants.ts`:

- exactly 2 players;
- default 5 rounds;
- configurable from 1 to 15 rounds.

The configured round count is persisted in `Session.umSoTotalRounds`.

## Rules

- One secret player is selected per round.
- Players alternate attempts.
- Both players share the same progressively revealed hints.
- If both fail at a hint level, another hint is revealed and turn order cycles back.
- The first correct player wins the round's points.
- Failing with all hints visible ends the applicable game/round according to the existing service.

## Server state

`buildDueloViewState` creates the viewer-facing state. `applyDueloPick`, `applyDueloTimeout`, and `setDueloConfig` are the main commands.

Mode payloads are serialized in existing round/result fields. Read `Duelo*` types in `lib/types.ts` before changing payload structure.

## Invariants

- Never allow a third active player.
- Only the active participant may make the current turn's pick.
- A retry, double click, or concurrent timeout must not apply two turns.
- Shared hints must progress identically for both viewers.
- Secret answer data must not be present in the public view state before reveal.
- Round scoring and final standings are calculated server-side.
- Configuration changes are creator-authorized and setup-only.

## Timeout behavior

Timeouts are dispatched through mode-aware timeout processing and have a dedicated route. Use persisted timing state, and make timeout application safe if an explicit pick arrives at nearly the same time.
