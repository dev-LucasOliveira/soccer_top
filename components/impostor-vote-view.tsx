"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { buildParticipantPath } from "@/lib/session-info";
import { ImpostorPhaseControls } from "@/components/impostor-phase-controls";
import { getGuestToken } from "@/lib/guest";
import type { ImpostorVoteState } from "@/lib/types";

export function ImpostorVoteView({
  sessionCode,
  participantId,
}: {
  sessionCode: string;
  participantId: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<ImpostorVoteState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isDisconnected, setIsDisconnected] = useState(false);
  const fetchSeq = useRef(0);
  const isNavigating = useRef(false);

  async function fetchState(signal?: AbortSignal) {
    const seq = ++fetchSeq.current;
    try {
      const res = await fetch(
        `/api/sessions/${sessionCode}/vote?participantId=${participantId}`,
        { signal }
      );
      if (signal?.aborted || isNavigating.current) return;
      const data = await res.json();
      if (seq !== fetchSeq.current || isNavigating.current) return;
      if (!res.ok) {
        if (res.status === 400 || res.status === 404) {
          isNavigating.current = true;
          router.push(`/s/${sessionCode}/status`);
          return;
        }
        throw new Error(data.error);
      }
      setIsDisconnected(false);
      setState(data);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setIsDisconnected(true);
      throw err;
    }
  }

  useEffect(() => {
    const controller = new AbortController();

    fetchState(controller.signal).catch((err) =>
      setError(err instanceof Error ? err.message : "Erro ao carregar")
    );
    const interval = setInterval(() => {
      fetchState(controller.signal).catch(() => undefined);
    }, 5000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && !controller.signal.aborted) {
        fetchState(controller.signal).catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      controller.abort();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [sessionCode, participantId]);

  // M-6: mark navigating to prevent stale setState after router.push
  useEffect(() => {
    if (state?.hasVoted && !state.isSpectator) {
      isNavigating.current = true;
      router.push(`/s/${sessionCode}/status`);
    }
  }, [state?.hasVoted, state?.isSpectator, sessionCode, router, state]);

  async function handleVote(targetParticipantId: string) {
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch(`/api/sessions/${sessionCode}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          targetParticipantId,
          guestToken: getGuestToken(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setState(data);
      router.push(`/s/${sessionCode}/status`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao votar");
    } finally {
      setSubmitting(false);
    }
  }

  if (!state) {
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-4 w-24 animate-pulse rounded bg-white/10"></div>
                <div className="h-5 w-16 animate-pulse rounded-full bg-white/5"></div>
              </div>
              <div className="h-9 w-20 animate-pulse rounded bg-white/10"></div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (state.isSpectator) {
    return (
      <Card className="p-5 text-center">
        <p className="text-sm text-text-muted">
          Você foi eliminado e está assistindo a votação (
          {state.votedCount}/{state.totalVoters} votos).
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {state.isImpostor && (
        <Badge
          variant="impostor"
          className="mb-4 w-full justify-center text-[10px] font-bold uppercase"
        >
          Impostor, vote para enganar o grupo!
        </Badge>
      )}

      <Card className="p-4">
        <h2 className="font-display text-lg text-foreground">
          Quem é o impostor?
        </h2>
        <p className="mt-2 text-sm text-text-muted">
          Toque no jogador que vocês querem eliminar. O mais votado sai da
          rodada.
        </p>
        <p className="mt-1 text-xs text-text-muted">
          Rodada {state.roundNumber} · {state.votedCount}/{state.totalVoters}{" "}
          votos registrados
        </p>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {state.participants
          .filter((participant) => participant.id !== participantId)
          .map((participant) => (
            <Button
              key={participant.id}
              variant="secondary"
              size="lg"
              className="h-auto justify-start px-4 py-4"
              disabled={submitting || state.hasVoted}
              onClick={() => handleVote(participant.id)}
            >
              <span className="font-semibold">{participant.displayName}</span>
            </Button>
          ))}
      </div>

      {state.hasVoted && (
        <p className="text-center text-sm text-text-muted">
          Voto registrado. Aguardando os outros jogadores.
        </p>
      )}

      <ImpostorPhaseControls
        sessionCode={sessionCode}
        participantId={participantId}
        expectedRoundStatus="voting"
        creatorHint="Quando todos votarem, encerre a rodada para aplicar a eliminação."
        waitingHint={
          state.hasVoted
            ? "Você já votou. Aguardando os outros ou o criador encerrar a rodada."
            : undefined
        }
      />

      {isDisconnected && (
        <p className="text-center text-xs text-yellow-400">Reconectando...</p>
      )}
      {error && <p className="text-center text-sm text-red-400">{error}</p>}
    </div>
  );
}
