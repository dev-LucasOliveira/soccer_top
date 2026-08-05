import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getImpostorView,
  setImpostorTheme,
} from "@/lib/impostor-session";
import { listImpostorThemes } from "@/lib/impostor-themes";

type RouteContext = { params: Promise<{ code: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const { searchParams } = new URL(request.url);
    const participantId = searchParams.get("participantId");
    const guestToken = searchParams.get("guestToken");

    if (!participantId) {
      return NextResponse.json(
        { error: "participantId é obrigatório" },
        { status: 400 }
      );
    }

    if (!guestToken) {
      return NextResponse.json(
        { error: "guestToken é obrigatório" },
        { status: 400 }
      );
    }

    // Verify the caller owns the participantId they are requesting.
    // This prevents IDOR: a tripulante iterating participantIds to find
    // isImpostor: true, or the impostor reading another player's unmasked theme.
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

    const state = await getImpostorView(code, participantId);
    return NextResponse.json(state);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao buscar estado do jogo";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const body = await request.json();
    const { participantId, guestToken, themeId } = body as {
      participantId: string;
      guestToken?: string;
      themeId: string;
    };

    if (!participantId || !themeId) {
      return NextResponse.json(
        { error: "participantId e themeId são obrigatórios" },
        { status: 400 }
      );
    }

    await setImpostorTheme(code, participantId, guestToken, themeId);

    return NextResponse.json({
      success: true,
      themes: listImpostorThemes(),
      themeId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro ao definir tema";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
