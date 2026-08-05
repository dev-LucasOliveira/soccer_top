# Impostor

## Entry points

- Landing/setup: `app/impostor/`
- Shared session UI: `app/s/[code]/`
- Reveal/pick/vote/results pages under `app/s/[code]/`
- Theme API: `app/api/impostor/themes/route.ts`
- Session-specific API: `app/api/sessions/[code]/impostor/`

## Main server modules

- `lib/impostor-session.ts`
- `lib/impostor-result.ts`
- `lib/impostor-themes.ts`
- `lib/impostor-theme-access.ts`
- `lib/impostor-constants.ts`
- shared `lib/session.ts`, `lib/round.ts`, and vote routes.

## Fixed configuration

From `lib/impostor-constants.ts`:

- minimum players: 4;
- total rounds: 3;
- list size: Top 5;
- each round targets rank 3 of that round's list.

Each round uses its own theme. The selected impostor must not see the current hidden theme.

## High-level lifecycle

```text
lobby
-> creator starts
-> impostor and round themes are assigned
-> viewer-specific reveal
-> participants submit the required card/player pick
-> discussion and vote
-> elimination/result handling
-> next round or final result
```

Use the actual statuses and payloads in `impostor-session.ts` and `lib/types.ts`; do not add a parallel client-only state machine.

## Hidden-information boundary

This is the most important invariant in the mode.

The session read route and `impostor-theme-access.ts` mask round titles and theme data according to the viewer. Any new API response, log, component prop, or error message must be checked for leakage.

Do not expose to the impostor:

- current hidden theme/title;
- fields from raw round/session records that reveal the theme;
- another endpoint that bypasses the viewer-aware masking.

Past or completed-round information may have different visibility rules; follow existing helper functions rather than guessing.

## Identity and voting

- The impostor is stored as `Session.impostorParticipantId`.
- Do not infer the impostor from client state.
- Votes must be authenticated to the participant and limited to the correct round/state.
- Elimination and win conditions must be computed server-side.

## Restart and lobby cleanup

Restart must regenerate mode-specific game state as defined by `restartImpostorSession`. Return-to-lobby must remove stale impostor identity, themes, picks, votes, and results so a later mode cannot observe them.

## Test scenarios

- Four-player minimum and larger rooms.
- Impostor refreshes during reveal and active round without seeing theme.
- Crew member sees the correct theme.
- Duplicate picks and votes.
- Removed participant and removed impostor.
- Tie or edge-case vote handling according to current service rules.
- Round 3 completes exactly once.
- Restart chooses valid fresh state and does not reuse stale result data.
