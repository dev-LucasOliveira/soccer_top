# Shared Multiplayer Architecture

## Supported modes

`PlayableGameMode` supports:

- `ranking`;
- `impostor`;
- `duelo`;
- `lista-secreta-mp`.

A session can also use `lobby` before a playable mode is selected.

## Player-count constraints

Defined in `lib/mode-constraints.ts`:

- Ranking: at least 2 players;
- Impostor: at least 4 players;
- Duelo: exactly 2 players;
- Lista Secreta 1v1: exactly 2 players.

Join capacity and start eligibility are separate concerns. Preserve both checks.

## Shared lifecycle

The exact phase names differ by mode, but the common lifecycle is:

```text
create room
-> join/restore participants
-> lobby and mode selection
-> configure mode/rounds
-> creator starts
-> active rounds/phases
-> completed session
-> restart same mode OR return to lobby
```

`Session.status` is persisted as `setup`, `active`, or `completed`. More detailed phases are derived from round state and mode-specific payloads.

## Creator and participants

- `Session.creatorParticipantId` is the authoritative creator pointer.
- Participants can be linked to an `AppUser` or represented as guests.
- Participant status can distinguish active players from non-playing/spectator behavior; use helpers in `lib/participants.ts` instead of inventing new string checks.
- Removing a participant can affect creator ownership, active mode constraints, picks, votes, and voice participation. Use `session-moderation.ts`.

## Session read model

`GET /api/sessions/[code]` is the main client-facing state builder. It:

- verifies that a supplied viewer participant still belongs to the session;
- reads session, participants, rounds, and result;
- processes applicable active-turn timeouts;
- obtains current round picks and votes;
- parses serialized mode results;
- derives creator and impostor visibility;
- masks Impostor round titles where required;
- builds Duelo and Lista Secreta mode-specific view state;
- computes phase and next action through shared helpers.

Treat this route as high-impact. Avoid returning hidden fields simply because they exist in Prisma records.

## Commands and idempotency

Multiplayer clients can refresh, retry, poll, or send duplicate requests. Domain functions should reject or safely absorb commands that are invalid for the current persisted state.

When adding a command, validate:

- session exists;
- caller is still a member;
- caller identity is authentic;
- creator-only permission where applicable;
- correct mode;
- correct session/round status;
- correct active participant or turn where applicable;
- duplicate submission constraints;
- final-round behavior.

Use database uniqueness constraints as a backstop, not as the only user-facing validation.

## Rounds, picks, and votes

Shared ranking-style persistence uses:

- `Round` for configuration and status;
- `Pick` for participant/player/rank choices;
- `Vote` for one vote per voter per round;
- `RoundResult` and `SessionResult` for serialized outcomes.

Mode services may repurpose these primitives with mode-specific serialized configuration. Do not assume that every `Pick.rank` means a traditional ranking position without checking the active mode.

## Restart versus return to lobby

These are distinct operations:

- Restart preserves the selected mode and prepares a new playthrough according to that mode's service.
- Return to lobby clears mode-specific play state and allows a new mode selection.

Changes must clean all dependent rows and serialized state consistently. Test both paths separately.

## Timeouts

Timeout behavior exists for Ranking, Duelo, and Lista Secreta 1v1. `pick-timeout.ts` dispatches mode-aware expiration processing, and the session GET route may invoke it for active sessions.

Timeout code must be:

- based on persisted timestamps and limits;
- idempotent;
- safe under concurrent polls;
- careful not to advance twice;
- consistent with explicit timeout endpoints.

## Testing checklist

For every multiplayer feature or bug fix, test or reason through:

1. Creator starts/configures successfully.
2. Non-creator receives a controlled rejection.
3. Guest authentication and signed-in authentication both work.
4. A removed participant cannot continue polling or mutating.
5. Duplicate pick/vote/advance requests do not corrupt state.
6. Refresh during each phase restores the same server-derived view.
7. Timeout and manual action racing together do not double-advance.
8. Last round creates the expected final result.
9. Restart produces a clean game without stale picks/votes/results.
10. Return to lobby removes mode-specific hidden state.
