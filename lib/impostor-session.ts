import { prisma } from "@/lib/db";
import { assertCreator } from "@/lib/creator-auth";
import { getPlayers, isSpectator } from "@/lib/participants";
import { getActiveImpostorRound } from "@/lib/round";
import {
  ALL_IMPOSTOR_PLAYERS,
  buildRoundCardOptions,
  getImpostorTheme,
  listImpostorThemes,
  pickRandomImpostorThemes,
  shuffleArray,
} from "@/lib/impostor-themes";
import {
  buildRoundImpostorFilters,
  getRoundImpostorThemeId,
  IMPOSTOR_SESSION_DISPLAY_TITLE,
  maskThemeTitleForViewer,
  resolveImpostorRoundTheme,
} from "@/lib/impostor-theme-access";
import {
  buildImpostorSessionResult,
  checkImpostorOutcome,
  resolveElimination,
} from "@/lib/impostor-result";
import {
  getImpostorTargetRank,
  IMPOSTOR_TARGET_RANKS,
  IMPOSTOR_TOP_N,
  IMPOSTOR_TOTAL_ROUNDS,
  MIN_IMPOSTOR_PLAYERS,
} from "@/lib/impostor-constants";
import type {
  ImpostorElimination,
  ImpostorSessionResult,
  ImpostorViewState,
  ImpostorVoteState,
} from "@/lib/types";
import {
  recordImpostorSessionMatch,
  safeRecordMatch,
} from "@/lib/match-recording";

export { getImpostorTargetRank, IMPOSTOR_TOTAL_ROUNDS, MIN_IMPOSTOR_PLAYERS };

async function resolvePlayerIdsByName(names: string[]) {
  const players = await prisma.player.findMany({
    where: { name: { in: names } },
  });
  const byName = new Map(players.map((player) => [player.name, player]));

  const missing = names.filter((name) => !byName.has(name));
  if (missing.length > 0) {
    throw new Error(`Jogadores não encontrados no banco: ${missing.join(", ")}`);
  }

  return byName;
}

async function getSessionOrThrow(sessionCode: string) {
  const session = await prisma.session.findUnique({
    where: { code: sessionCode },
    include: {
      participants: { orderBy: { joinedAt: "asc" } },
      rounds: { orderBy: { number: "asc" } },
      result: true,
    },
  });

  if (!session) {
    throw new Error("Sala não encontrada");
  }

  return session;
}

async function getActiveRoundFull(sessionCode: string) {
  const session = await getSessionOrThrow(sessionCode);
  const currentRound = getActiveImpostorRound(session);
  if (!currentRound) {
    return { session, round: null };
  }

  const round = await prisma.round.findUnique({
    where: { id: currentRound.id },
    include: {
      picks: {
        include: { player: true, participant: true },
        orderBy: { rank: "asc" },
      },
      votes: true,
      result: true,
    },
  });

  return { session, round };
}

function parseCardOptions(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function aggregateParticipantPicksForRound(
  roundId: string,
  participantId: string
) {
  const picks = await prisma.pick.findMany({
    where: {
      roundId,
      participantId,
    },
    include: { player: true },
    orderBy: { rank: "asc" },
  });

  return picks.map((pick) => ({
    rank: pick.rank,
    playerId: pick.playerId,
    playerName: pick.player.name,
  }));
}

async function aggregateParticipantPicks(
  sessionId: string,
  participantId: string,
  upToRoundNumber: number
) {
  const picks = await prisma.pick.findMany({
    where: {
      participantId,
      round: {
        sessionId,
        number: { lte: upToRoundNumber },
      },
    },
    include: { player: true },
    orderBy: { rank: "asc" },
  });

  return picks.map((pick) => ({
    rank: pick.rank,
    playerId: pick.playerId,
    playerName: pick.player.name,
  }));
}

async function createRoundSeedPicks(
  roundId: string,
  theme: { seededPicks?: { rank: number; playerName: string }[] },
  participantIds: string[],
  playersByName: Map<string, { id: string }>,
  tx: Pick<typeof prisma, "pick"> = prisma
) {
  const seedPickData = participantIds.flatMap((participantId) =>
    (theme.seededPicks ?? []).map((seed) => ({
      roundId,
      participantId,
      playerId: playersByName.get(seed.playerName)!.id,
      rank: seed.rank,
    }))
  );

  if (seedPickData.length > 0) {
    await tx.pick.createMany({ data: seedPickData });
  }
}

function collectSessionThemeTitles(
  rounds: { filters: string; title: string }[]
): string[] {
  return rounds.map((round) => {
    const themeId = getRoundImpostorThemeId(round.filters);
    if (themeId) {
      return getImpostorTheme(themeId)?.title ?? round.title;
    }
    return round.title;
  });
}

export async function setImpostorTheme(
  sessionCode: string,
  participantId: string,
  guestToken: string | undefined | null,
  themeId: string
) {
  await assertCreator(sessionCode, participantId, guestToken);

  const session = await getSessionOrThrow(sessionCode);
  if (session.gameMode !== "impostor") {
    throw new Error("Esta sala não é do modo impostor");
  }
  if (session.status !== "setup") {
    throw new Error("O tema só pode ser alterado antes de iniciar");
  }

  const theme = getImpostorTheme(themeId);
  if (!theme) {
    throw new Error("Tema inválido");
  }

  await prisma.session.update({
    where: { id: session.id },
    data: {
      impostorThemeId: themeId,
      title: theme.title,
    },
  });
}

export async function startImpostorGame(
  sessionCode: string,
  participantId: string,
  guestToken?: string | null
) {
  const { session } = await assertCreator(sessionCode, participantId, guestToken);

  if (session.gameMode !== "impostor") {
    throw new Error("Esta sala não é do modo impostor");
  }
  if (session.status !== "setup") {
    throw new Error("O jogo já foi iniciado");
  }

  const players = getPlayers(
    (
      await prisma.participant.findMany({
        where: { sessionId: session.id },
        orderBy: { joinedAt: "asc" },
      })
    )
  );

  if (players.length < MIN_IMPOSTOR_PLAYERS) {
    throw new Error(`Mínimo de ${MIN_IMPOSTOR_PLAYERS} participantes para iniciar`);
  }

  const requestedRounds = session.impostorTotalRounds || IMPOSTOR_TOTAL_ROUNDS;
  const finalTotalRounds = Math.max(1, Math.min(requestedRounds, players.length - 2));

  const themes = pickRandomImpostorThemes(finalTotalRounds);

  // Load all players, including the global pool, to guarantee any picked random cards have valid IDs.
  const allNames = [...ALL_IMPOSTOR_PLAYERS];
  const playersByName = await resolvePlayerIdsByName(allNames);

  const impostor =
    players[Math.floor(Math.random() * players.length)];

  const roundCreates = themes.map((theme, index) => {
    const shuffledPool = shuffleArray([...theme.pool]);
    const seededNames = [shuffledPool[0], shuffledPool[1]];
    const cardNames = buildRoundCardOptions(theme.pool, seededNames, ALL_IMPOSTOR_PLAYERS);
    const cardIds = cardNames.map((name) => playersByName.get(name)!.id);

    return {
      number: index + 1,
      title: theme.title,
      topN: IMPOSTOR_TOP_N,
      filters: buildRoundImpostorFilters(theme.id, seededNames),
      status: index === 0 ? "open" : "pending",
      cardOptions: JSON.stringify(cardIds),
      theme: { ...theme, seededPicks: [{ rank: 1, playerName: seededNames[0] }, { rank: 2, playerName: seededNames[1] }] },
    };
  });

  await prisma.$transaction(async (tx) => {
    // Atomic guard: only one concurrent request may transition setup → active.
    // If another request already advanced the session, count will be 0 and
    // we abort without creating duplicate rounds or seed picks.
    const { count: advanced } = await tx.session.updateMany({
      where: { id: session.id, status: "setup" },
      data: {
        status: "active",
        currentRoundNumber: 1,
        impostorParticipantId: impostor.id,
        impostorThemeId: null,
        impostorTotalRounds: finalTotalRounds,
        title: IMPOSTOR_SESSION_DISPLAY_TITLE,
      },
    });

    if (advanced === 0) {
      // Another request already started the game — nothing to do.
      return;
    }

    await tx.round.deleteMany({ where: { sessionId: session.id } });

    const createdRounds = await Promise.all(
      roundCreates.map(({ theme: _theme, ...round }) =>
        tx.round.create({
          data: {
            sessionId: session.id,
            ...round,
          },
        })
      )
    );

    const firstRound = createdRounds[0];
    const firstTheme = roundCreates[0].theme;
    await createRoundSeedPicks(
      firstRound.id,
      firstTheme,
      players.map((player) => player.id),
      playersByName,
      tx
    );
  });
}

export async function getImpostorView(
  sessionCode: string,
  participantId: string
): Promise<ImpostorViewState> {
  const { session, round } = await getActiveRoundFull(sessionCode);

  if (!session) {
    throw new Error("Sala não encontrada");
  }
  if (session.gameMode !== "impostor") {
    throw new Error("Esta sala não é do modo impostor");
  }
  if (!round) {
    throw new Error("Rodada não encontrada");
  }

  const viewer = session.participants.find((p) => p.id === participantId);
  if (!viewer) {
    throw new Error("Participante não encontrado");
  }

  const isImpostor =
    (session.status === "active" || session.status === "completed") &&
    session.impostorParticipantId === participantId;

  const roundThemeId = getRoundImpostorThemeId(round.filters);
  const theme = roundThemeId ? getImpostorTheme(roundThemeId) : null;
  const themeTitle = maskThemeTitleForViewer(
    theme?.title ?? round.title,
    isImpostor,
    round.status
  );

  const cardIds = parseCardOptions(round.cardOptions);
  const cardPlayers = cardIds.length
    ? await prisma.player.findMany({ where: { id: { in: cardIds } } })
    : [];
  const cardById = new Map(cardPlayers.map((player) => [player.id, player]));

  const targetRank = getImpostorTargetRank(round.number);

  let myPicks = await aggregateParticipantPicksForRound(
    round.id,
    participantId
  );

  if (isSpectator(viewer)) {
    const activePlayer = session.participants.find((p) => !isSpectator(p));
    if (activePlayer) {
      const activePicks = await aggregateParticipantPicksForRound(
        round.id,
        activePlayer.id
      );
      myPicks = activePicks.filter((p) => p.rank !== targetRank);
    }
  }


  const showAllLists =
    round.status === "reveal" ||
    round.status === "voting" ||
    round.status === "completed";

  const participantLists = showAllLists
    ? await Promise.all(
        session.participants.map(async (participant) => ({
          participantId: participant.id,
          displayName: participant.displayName,
          status: participant.status as ImpostorViewState["participantLists"][number]["status"],
          picks: await aggregateParticipantPicksForRound(
            round.id,
            participant.id
          ),
          hasConfirmed:
            round.status === "open"
              ? participant.status === "confirmed"
              : true,
        }))
      )
    : [];

  const currentRoundPick = round.picks.find(
    (pick) =>
      pick.participantId === participantId &&
      pick.rank === getImpostorTargetRank(round.number)
  );

  return {
    themeTitle,
    isImpostor,
    roundNumber: round.number,
    totalRounds: session.impostorTotalRounds || IMPOSTOR_TOTAL_ROUNDS,
    targetRank,
    roundStatus: round.status as ImpostorViewState["roundStatus"],
    myPicks,
    cardOptions: cardIds
      .map((id) => cardById.get(id))
      .filter(Boolean)
      .map((player) => ({
        playerId: player!.id,
        playerName: player!.name,
        position: player!.primaryPosition,
        nationality: player!.nationality,
      })),
    hasConfirmed:
      viewer.status === "confirmed" ||
      !!currentRoundPick,
    isSpectator: isSpectator(viewer),
    participantLists,
  };
}

export async function submitImpostorPick(
  sessionCode: string,
  participantId: string,
  playerId: string
) {
  const { session, round } = await getActiveRoundFull(sessionCode);

  if (!session || !round) {
    throw new Error("Rodada não encontrada");
  }
  if (session.gameMode !== "impostor") {
    throw new Error("Esta sala não é do modo impostor");
  }
  if (round.status !== "open") {
    throw new Error("A rodada não está aberta para escolhas");
  }

  const participant = session.participants.find((p) => p.id === participantId);
  if (!participant || isSpectator(participant)) {
    throw new Error("Você não pode escolher cartas nesta rodada");
  }

  const cardIds = parseCardOptions(round.cardOptions);
  if (!cardIds.includes(playerId)) {
    throw new Error("Carta inválida para esta rodada");
  }

  const targetRank = getImpostorTargetRank(round.number);
  const existingPick = round.picks.find(
    (pick) =>
      pick.participantId === participantId && pick.rank === targetRank
  );
  if (existingPick) {
    throw new Error("Você já escolheu uma carta nesta rodada");
  }

  await prisma.$transaction([
    prisma.pick.create({
      data: {
        roundId: round.id,
        participantId,
        playerId,
        rank: targetRank,
      },
    }),
    prisma.participant.update({
      where: { id: participantId },
      data: { status: "confirmed", confirmedAt: new Date() },
    }),
  ]);

  return getImpostorView(sessionCode, participantId);
}

export async function getImpostorVoteState(
  sessionCode: string,
  participantId: string
): Promise<ImpostorVoteState> {
  const { session, round } = await getActiveRoundFull(sessionCode);

  if (!session || !round) {
    throw new Error("Rodada não encontrada");
  }
  if (round.status !== "voting") {
    throw new Error("Rodada não está em fase de votação");
  }

  const viewer = session.participants.find((p) => p.id === participantId);
  if (!viewer) {
    throw new Error("Participante não encontrado");
  }

  const activePlayers = getPlayers(session.participants);
  const myVote = round.votes.find(
    (vote) => vote.voterParticipantId === participantId
  );

  return {
    participants: activePlayers.map((player) => ({
      id: player.id,
      displayName: player.displayName,
      status: player.status as ImpostorVoteState["participants"][number]["status"],
    })),
    hasVoted: isSpectator(viewer) ? false : !!myVote,
    votedTargetId: myVote?.targetParticipantId ?? null,
    totalVoters: activePlayers.length,
    votedCount: round.votes.length,
    roundNumber: round.number,
    isSpectator: isSpectator(viewer),
    isImpostor: session.impostorParticipantId === participantId,
  };
}

export async function castImpostorVote(
  sessionCode: string,
  voterParticipantId: string,
  targetParticipantId: string
) {
  const { session, round } = await getActiveRoundFull(sessionCode);

  if (!session || !round) {
    throw new Error("Rodada não encontrada");
  }
  if (round.status !== "voting") {
    throw new Error("Votação não está aberta");
  }

  const voter = session.participants.find((p) => p.id === voterParticipantId);
  if (!voter || isSpectator(voter)) {
    throw new Error("Você não pode votar nesta rodada");
  }

  const target = session.participants.find((p) => p.id === targetParticipantId);
  if (!target || isSpectator(target)) {
    throw new Error("Participante inválido");
  }

  if (targetParticipantId === voterParticipantId) {
    throw new Error("Você não pode votar em si mesmo");
  }

  const existingVote = round.votes.find(
    (vote) => vote.voterParticipantId === voterParticipantId
  );
  if (existingVote) {
    throw new Error("Você já votou nesta rodada");
  }

  await prisma.vote.create({
    data: {
      roundId: round.id,
      voterParticipantId,
      targetParticipantId,
    },
  });

  return getImpostorVoteState(sessionCode, voterParticipantId);
}

async function buildParticipantListsPayload(sessionId: string) {
  const participants = await prisma.participant.findMany({
    where: { sessionId },
    orderBy: { joinedAt: "asc" },
  });

  const lists: ImpostorSessionResult["participantLists"] = {};

  for (const participant of participants) {
    const picks = await aggregateParticipantPicks(sessionId, participant.id, 3);
    lists[participant.id] = {
      displayName: participant.displayName,
      picks: picks.map((pick) => ({
        rank: pick.rank,
        playerName: pick.playerName,
      })),
    };
  }

  return lists;
}

export async function advanceImpostorSession(
  sessionCode: string,
  participantId: string,
  guestToken?: string | null
) {
  await assertCreator(sessionCode, participantId, guestToken);
  const sessionFull = await getSessionOrThrow(sessionCode);

  if (sessionFull.gameMode !== "impostor") {
    throw new Error("Esta sala não é do modo impostor");
  }

  const currentRound = getActiveImpostorRound(sessionFull);
  if (!currentRound && sessionFull.status !== "setup") {
    throw new Error("Rodada não encontrada");
  }

  if (sessionFull.status === "setup") {
    await startImpostorGame(sessionCode, participantId, guestToken);
    return getSessionOrThrow(sessionCode);
  }

  if (sessionFull.status === "completed") {
    throw new Error("Partida já encerrada — veja o resultado final");
  }

  if (sessionFull.status !== "active" || !currentRound) {
    throw new Error(
      `Não foi possível avançar a sala (status: ${sessionFull.status})`
    );
  }

  if (currentRound.number !== sessionFull.currentRoundNumber) {
    await prisma.session.update({
      where: { id: sessionFull.id },
      data: { currentRoundNumber: currentRound.number },
    });
  }

  const roundFull = await prisma.round.findUnique({
    where: { id: currentRound.id },
    include: {
      votes: true,
      picks: true,
      result: true,
    },
  });

  if (!roundFull) {
    throw new Error("Rodada não encontrada");
  }

  const players = getPlayers(sessionFull.participants);

  if (roundFull.status === "open") {
    const allConfirmed = players.every((p) => p.status === "confirmed");
    if (!allConfirmed) {
      throw new Error("Todos precisam escolher uma carta antes de avançar");
    }

    await prisma.round.update({
      where: { id: roundFull.id },
      data: { status: "reveal" },
    });
  } else if (roundFull.status === "reveal") {
    await prisma.round.update({
      where: { id: roundFull.id },
      data: { status: "voting" },
    });
  } else if (roundFull.status === "voting") {
    if (roundFull.votes.length < players.length) {
      throw new Error("Todos os participantes precisam votar antes de encerrar");
    }

    const activeIds = players.map((p) => p.id);
    const { eliminatedId, wasTie } = resolveElimination(
      roundFull.votes,
      activeIds
    );

    const impostorId = sessionFull.impostorParticipantId;
    if (!impostorId) {
      throw new Error("Impostor não definido");
    }

    const activePlayerCountAfterElimination = eliminatedId
      ? activeIds.length - 1
      : activeIds.length;

    const outcome = checkImpostorOutcome(
      eliminatedId,
      wasTie,
      impostorId,
      roundFull.number,
      sessionFull.impostorTotalRounds || IMPOSTOR_TOTAL_ROUNDS,
      activePlayerCountAfterElimination
    );

    const eliminatedParticipant = eliminatedId
      ? sessionFull.participants.find((p) => p.id === eliminatedId)
      : null;

    const elimination: ImpostorElimination = {
      roundNumber: roundFull.number,
      eliminatedParticipantId: eliminatedId,
      eliminatedDisplayName: eliminatedParticipant?.displayName ?? null,
      wasTie,
      votes: roundFull.votes.map((vote) => {
        const voter = sessionFull.participants.find((p) => p.id === vote.voterParticipantId);
        const target = sessionFull.participants.find((p) => p.id === vote.targetParticipantId);
        return {
          voterDisplayName: voter?.displayName ?? "Desconhecido",
          targetDisplayName: target?.displayName ?? "Desconhecido",
        };
      }),
    };

    const roundResultData = { elimination };

    if (outcome === "crew_win" || outcome === "impostor_win") {
      const themeTitles = collectSessionThemeTitles(sessionFull.rounds);
      const impostor = sessionFull.participants.find(
        (p) => p.id === impostorId
      );

      const priorResults = await prisma.roundResult.findMany({
        where: {
          round: {
            sessionId: sessionFull.id,
            number: { lt: roundFull.number },
          },
        },
        include: { round: true },
        orderBy: { round: { number: "asc" } },
      });

      const eliminations: ImpostorElimination[] = [
        ...priorResults.map((result) => {
          const data = JSON.parse(result.data) as {
            elimination: ImpostorElimination;
          };
          return data.elimination;
        }),
        elimination,
      ];

      const finalResult = buildImpostorSessionResult({
        outcome,
        impostorParticipantId: impostorId,
        impostorDisplayName: impostor?.displayName ?? "Impostor",
        themeTitles,
        eliminations,
        participantLists: await buildParticipantListsPayload(sessionFull.id),
      });

      let shouldRecordMatch = false;
      let finalResultToRecord: typeof finalResult | null = null;

      await prisma.$transaction(async (tx) => {
        // Atomic guard: only one concurrent request may close the final round.
        const { count: closed } = await tx.round.updateMany({
          where: { id: roundFull.id, status: "voting" },
          data: { status: "completed" },
        });

        if (closed === 0) {
          // Another request already processed this transition.
          return;
        }

        await tx.roundResult.upsert({
          where: { roundId: roundFull.id },
          create: {
            roundId: roundFull.id,
            data: JSON.stringify(roundResultData),
          },
          update: { data: JSON.stringify(roundResultData) },
        });
        await tx.session.update({
          where: { id: sessionFull.id },
          data: { status: "completed" },
        });
        await tx.sessionResult.upsert({
          where: { sessionId: sessionFull.id },
          create: {
            sessionId: sessionFull.id,
            data: JSON.stringify(finalResult),
          },
          update: { data: JSON.stringify(finalResult) },
        });

        if (eliminatedId && eliminatedId !== impostorId) {
          await tx.participant.update({
            where: { id: eliminatedId },
            data: { status: "spectator", confirmedAt: null },
          });
        }

        // Signal that safeRecordMatch should run after the transaction commits.
        shouldRecordMatch = true;
        finalResultToRecord = finalResult;
      });

      if (shouldRecordMatch && finalResultToRecord) {
        await safeRecordMatch(() =>
          recordImpostorSessionMatch(sessionFull.id, finalResultToRecord!)
        );
      }

    } else {
      // next_round: close this round and record the result.
      // The next round will be opened in a separate advance call (roundStatus === "completed").
      // This creates a visible intermediate state so clients can display the elimination result
      // before being redirected to the next pick screen (C-6 fix).
      await prisma.$transaction(async (tx) => {
        // Atomic guard: only one concurrent request may transition voting → completed.
        const { count: closed } = await tx.round.updateMany({
          where: { id: roundFull.id, status: "voting" },
          data: { status: "completed" },
        });

        if (closed === 0) {
          // Another request already processed this transition — nothing to do.
          return;
        }

        await tx.roundResult.upsert({
          where: { roundId: roundFull.id },
          create: {
            roundId: roundFull.id,
            data: JSON.stringify(roundResultData),
          },
          update: { data: JSON.stringify(roundResultData) },
        });

        if (eliminatedId) {
          await tx.participant.update({
            where: { id: eliminatedId },
            data: { status: "spectator", confirmedAt: null },
          });
        }
      });
    }
  } else if (roundFull.status === "completed") {
    // Step 2: open the next round (host pressed "Próxima rodada" after seeing elimination result).
    const nextRound = sessionFull.rounds.find(
      (round) => round.number === sessionFull.currentRoundNumber + 1
    );

    if (!nextRound) {
      throw new Error("Não há próxima rodada — a partida já encerrou");
    }

    const activePlayers = getPlayers(sessionFull.participants).filter(
      (p) => p.status !== "spectator"
    );

    const nextTheme = resolveImpostorRoundTheme(
      nextRound,
      sessionFull.impostorThemeId
    );
    if (!nextTheme) {
      throw new Error("Tema da próxima rodada inválido");
    }

    const playersByName = await resolvePlayerIdsByName([
      ...(nextTheme.seededPicks ?? []).map((pick) => pick.playerName),
      ...nextTheme.pool,
    ]);

    await prisma.$transaction(async (tx) => {
      // Atomic guard: only one concurrent request may open the next round.
      const { count: opened } = await tx.round.updateMany({
        where: { id: nextRound.id, status: "pending" },
        data: { status: "open" },
      });

      if (opened === 0) {
        // Another request already opened this round — nothing to do.
        return;
      }

      await tx.session.update({
        where: { id: sessionFull.id },
        data: { currentRoundNumber: nextRound.number },
      });
      await tx.participant.updateMany({
        where: {
          sessionId: sessionFull.id,
          status: { not: "spectator" },
        },
        data: { status: "building", confirmedAt: null },
      });
      await createRoundSeedPicks(
        nextRound.id,
        nextTheme,
        activePlayers.map((p) => p.id),
        playersByName,
        tx
      );
    });
  } else {

    throw new Error("Rodada não está em fase avançável");
  }

  return getSessionOrThrow(sessionCode);
}

export async function restartImpostorSession(
  sessionCode: string,
  participantId: string,
  guestToken?: string | null
) {
  const { session } = await assertCreator(sessionCode, participantId, guestToken);

  if (session.gameMode !== "impostor") {
    throw new Error("Esta sala não é do modo impostor");
  }
  if (session.status !== "completed") {
    throw new Error("Só é possível reiniciar após o jogo terminar");
  }

  await prisma.$transaction([
    prisma.round.deleteMany({ where: { sessionId: session.id } }),
    prisma.sessionResult.deleteMany({ where: { sessionId: session.id } }),
    prisma.participant.updateMany({
      where: { sessionId: session.id },
      data: { status: "building", confirmedAt: null },
    }),
    prisma.session.update({
      where: { id: session.id },
      data: {
        status: "setup",
        currentRoundNumber: 1,
        impostorParticipantId: null,
        impostorThemeId: null,
        title: `Sala ${session.code}`,
      },
    }),
  ]);
}

