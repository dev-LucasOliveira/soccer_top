import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { assertCreator } from "@/lib/creator-auth";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const { participantId, guestToken, totalRounds } = await request.json();

    if (typeof totalRounds !== "number" || totalRounds < 1) {
      return NextResponse.json(
        { error: "Quantidade de rodadas inválida" },
        { status: 400 }
      );
    }

    const { session } = await assertCreator(code, participantId, guestToken);

    if (session.status !== "setup") {
      return NextResponse.json(
        { error: "Configuração não permitida após início" },
        { status: 400 }
      );
    }

    await prisma.session.update({
      where: { id: session.id },
      data: {
        impostorTotalRounds: totalRounds,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("Não autorizado")) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    console.error("Error saving impostor config:", err);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
