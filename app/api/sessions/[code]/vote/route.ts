import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  castImpostorVote,
  getImpostorVoteState,
} from "@/lib/impostor-session";
import { castVote, getVoteState } from "@/lib/session";

type RouteContext = { params: Promise<{ code: string }> };

async function getGameMode(code: string) {
  const session = await prisma.session.findUnique({
    where: { code },
    select: { gameMode: true },
  });
  return session?.gameMode ?? "ranking";
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const { searchParams } = new URL(request.url);
    const participantId = searchParams.get("participantId");

    if (!participantId) {
      return NextResponse.json(
        { error: "participantId é obrigatório" },
        { status: 400 }
      );
    }

    const gameMode = await getGameMode(code);
    const state =
      gameMode === "impostor"
        ? await getImpostorVoteState(code, participantId)
        : await getVoteState(code, participantId);

    return NextResponse.json(state);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao buscar votação";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const body = await request.json();
    const { participantId, alias, targetParticipantId, guestToken } = body as {
      participantId: string;
      alias?: string;
      targetParticipantId?: string;
      guestToken?: string;
    };

    if (!participantId) {
      return NextResponse.json(
        { error: "participantId é obrigatório" },
        { status: 400 }
      );
    }

    const gameMode = await getGameMode(code);

    if (gameMode === "impostor") {
      if (!targetParticipantId) {
        return NextResponse.json(
          { error: "targetParticipantId é obrigatório" },
          { status: 400 }
        );
      }

      // Verify the caller owns the participantId they are voting as.
      // This prevents forged votes: a client cannot submit a vote
      // on behalf of another participant (C-4).
      if (!guestToken) {
        return NextResponse.json(
          { error: "guestToken é obrigatório" },
          { status: 400 }
        );
      }

      const session = await prisma.session.findUnique({
        where: { code },
        select: {
          participants: {
            where: { id: participantId },
            select: { guestToken: true },
          },
        },
      });

      const participant = session?.participants[0];
      if (!participant || participant.guestToken !== guestToken) {
        return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
      }

      const state = await castImpostorVote(
        code,
        participantId,
        targetParticipantId
      );
      return NextResponse.json(state);
    }

    if (!alias) {
      return NextResponse.json(
        { error: "participantId e alias são obrigatórios" },
        { status: 400 }
      );
    }

    const state = await castVote(code, participantId, alias);
    return NextResponse.json(state);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao registrar voto";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
