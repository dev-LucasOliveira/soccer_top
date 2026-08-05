# Traditional Multiplayer Ranking

## Entry points

- Landing/setup: `app/tradicional/`
- Shared room UI: `app/s/[code]/`
- Pick page: `app/s/[code]/pick/page.tsx`
- Vote page: `app/s/[code]/vote/page.tsx`
- Round/final results pages under `app/s/[code]/`

## Main server modules

- `lib/session.ts`
- `lib/round.ts`
- `lib/round-config.ts`
- `lib/consensus.ts`
- `lib/voting.ts`
- `lib/round-result.ts`
- `lib/ranking-message.ts`
- `lib/ranking-round-timeout.ts`
- `lib/pick-time-limit.ts`

## Rules

- At least two players are required.
- The creator configures rounds before starting.
- Each round has a title, Top N, filters, and optional pick time limit.
- Each active player submits a ranked list.
- Lists are anonymized/aliased for voting.
- Participants vote, a round result is computed, and points accumulate into final standings.

## Persistence

- Round configuration: `Round`.
- Ranked entries: `Pick`, with one player per rank and no duplicate player per participant/round.
- Optional participant message: `RankingMeta`.
- Votes: `Vote`.
- Results: `RoundResult` and `SessionResult` serialized JSON.

## Important transitions

Shared progression is implemented in `lib/session.ts`. Before changing progression, inspect:

- `advanceSession`;
- current-round resolution in `lib/round.ts`;
- vote-state helpers;
- round result computation;
- final session result computation;
- match/stat recording.

## Timeout behavior

A ranking round can persist `pickTimeLimitSeconds` and `openedAt`. The session read route can initialize missing `openedAt` and process an expired round. Keep this behavior idempotent and avoid resetting the timer during ordinary reads.

## Invariants

- Only the creator can configure rounds or advance creator-controlled phases.
- A participant cannot submit duplicate ranks or duplicate players in the same round.
- Spectators must not count as required pickers/voters.
- Voting anonymity and list aliases must remain stable for the round.
- Do not reveal ownership of anonymous lists before the result phase.
- Results must use server-side picks and votes, never client-calculated standings.
