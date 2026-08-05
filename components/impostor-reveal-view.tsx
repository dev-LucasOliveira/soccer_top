"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buildParticipantPath } from "@/lib/session-info";
import { ImpostorPhaseControls } from "@/components/impostor-phase-controls";
import { getGuestToken } from "@/lib/guest";
import type { ImpostorViewState } from "@/lib/types";

export function ImpostorRevealView({
  sessionCode,
  participantId,
}: {
  sessionCode: string;
  participantId: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<ImpostorViewState | null>(null);
  const [error, setError] = useState("");
  const [isDisconnected, setIsDisconnected] = useState(false);
  const fetchSeq = useRef(0);
  const isNavigating = useRef(false);

  async function fetchState(signal?: AbortSignal) {
    const seq = ++fetchSeq.current;
    const guestToken = getGuestToken();
    const url = `/api/sessions/${sessionCode}/impostor?participantId=${participantId}${
      guestToken ? `&guestToken=${encodeURIComponent(guestToken)}` : ""
    }`;
    try {
      const res = await fetch(url, { signal });
      if (signal?.aborted || isNavigating.current) return;
      const data = await res.json();
      if (seq !== fetchSeq.current || isNavigating.current) return; // discard stale response (M-3)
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

    // M-5: refresh immediately when tab becomes visible again
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && !controller.signal.aborted) {
        fetchState(controller.signal).catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      controller.abort(); // A-4: cancel in-flight requests on unmount
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [sessionCode, participantId]);

  // M-6: mark navigating to prevent stale setState after router.push
  useEffect(() => {
    if (!state) return;
    if (state.roundStatus !== "reveal") {
      isNavigating.current = true;
      fetch(`/api/sessions/${sessionCode}?participantId=${participantId}`)
        .then((res) => res.json().then((session) => ({ res, session })))
        .then(({ res, session }) => {
          if (res.ok) {
            router.push(buildParticipantPath(sessionCode, session, participantId));
          } else {
            isNavigating.current = false;
          }
        })
        .catch(() => { isNavigating.current = false; });
    }
  }, [state?.roundStatus, sessionCode, participantId, router, state]);

  if (!state) {
    return (
      <div className="space-y-6">
        <Card className="p-4">
          <div className="h-6 w-1/2 animate-pulse rounded bg-white/10 mb-2"></div>
          <div className="h-4 w-3/4 animate-pulse rounded bg-white/5"></div>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <Card key={i} className="overflow-hidden p-0">
              <div className="border-b border-card-border px-4 py-3">
                <div className="h-5 w-1/3 animate-pulse rounded bg-white/10"></div>
              </div>
              <div className="p-4 space-y-1.5">
                {[1, 2, 3].map((j) => (
                  <div key={j} className="h-11 w-full animate-pulse rounded-lg bg-off-white-muted"></div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-4">
        {state.isImpostor ? (
          <>
            <Badge 
              variant="impostor" 
              className="mb-2 text-[10px] font-bold"
            >
              Você é o impostor
            </Badge>
            <h2 className="font-display text-lg text-foreground">
              {state.themeTitle ?? "Debate — complete o papo"}
            </h2>
            {!state.themeTitle && (
              <p className="mt-2 text-sm text-text-muted">
                Blefe com naturalidade. O tema só aparece para você depois que a
                rodada encerrar.
              </p>
            )}
          </>
        ) : (
          <h2 className="font-display text-lg text-foreground">{state.themeTitle}</h2>
        )}
        <p className="mt-2 text-sm text-text-muted">
          Rodada {state.roundNumber}/{state.totalRounds}. Comparem as escolhas,
          discutam quem errou no #3 e, quando estiverem prontos, o criador abre
          a votação.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {state.participantLists.map((participant) => (
          <Card key={participant.participantId} className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-card-border px-4 py-3">
              <h3 className="font-bold text-foreground">
                {participant.displayName}
              </h3>
              {participant.status === "spectator" && (
                <Badge variant="default">Eliminado</Badge>
              )}
            </div>
            <div className="space-y-1.5 p-4">
              {participant.picks.map((pick) => (
                <div
                  key={pick.rank}
                  className="flex items-center gap-3 rounded-lg bg-off-white-muted px-3 py-2"
                >
                  <span className="rank-badge-card flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                    {pick.rank}
                  </span>
                  <span className="font-medium text-foreground">
                    {pick.playerName}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <ImpostorPhaseControls
        sessionCode={sessionCode}
        participantId={participantId}
        expectedRoundStatus="reveal"
        creatorHint="Quando o debate terminar, abra a votação para todos escolherem quem eliminar."
        waitingHint="Debatam com calma. O criador abre a votação quando vocês estiverem prontos."
      />

      {isDisconnected && (
        <p className="text-center text-xs text-yellow-400">Reconectando...</p>
      )}
      {error && <p className="text-center text-sm text-red-400">{error}</p>}
    </div>
  );
}
