# Lista Secreta 1v1

## Entry points

- Landing/setup: `app/lista-secreta-mp/`
- Play page: `app/s/[code]/lista-secreta/page.tsx`
- API routes: `app/api/sessions/[code]/lista-secreta/`

## Main server modules

- `lib/lista-secreta-mp-session.ts`
- `lib/lista-secreta-mp-constants.ts`
- `lib/pick-timeout.ts`
- shared session read/authorization helpers.

## Configuration

From `lib/lista-secreta-mp-constants.ts`:

- exactly 2 players;
- default 5 rounds;
- 1 to 15 rounds;
- default 5 secret slots per round;
- 3 to 10 slots per round.

Configuration is persisted through `Session.listaSecretaTotalRounds` and `Session.listaSecretaSlotCount`.

## Rules

- Both players receive the same secret list.
- Turns alternate.
- Correct guesses reveal/claim a slot for the guessing player.
- Incorrect guesses do not consume a finite shared error budget.
- The player who reveals more items wins the round.

## Server state

`buildListaSecretaMpViewState` creates the public/viewer state. Main commands are `setListaSecretaMpConfig`, `applyListaSecretaMpPick`, and `applyListaSecretaMpTimeout`.

The secret slot payload and recap/result types are defined in `lib/types.ts`. Keep answer-bearing payloads server-side until a slot is legitimately revealed.

## Invariants

- Never allow a third active player.
- Only the active participant may guess.
- Each secret slot can be claimed once.
- Both clients must see identical slot identity, order, and reveal state.
- Hidden player names/IDs must not leak in the public view before reveal.
- Duplicate guesses and timeout races must not claim or advance twice.
- Round winner and final standings are server-computed.
- Configuration changes are creator-authorized and setup-only.
