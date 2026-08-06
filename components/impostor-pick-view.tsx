"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { buildParticipantPath } from "@/lib/session-info";
import { getGuestToken } from "@/lib/guest";
import type { ImpostorViewState } from "@/lib/types";

function ListPreview({
  picks,
  targetRank,
  highlightRank,
}: {
  picks: ImpostorViewState["myPicks"];
  targetRank: number;
  highlightRank?: number;
}) {
  const slots = [1, 2, 3, 4, 5];

  return (
    <div className="space-y-1.5">
      {slots.map((rank) => {
        const pick = picks.find((item) => item.rank === rank);
        const isCurrent = rank === targetRank;
        const isHighlight = rank === highlightRank;

        return (
          <div
            key={rank}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
              isHighlight
                ? "bg-gold/15 ring-1 ring-gold/30"
                : isCurrent
                  ? "border border-dashed border-gold/35 bg-off-white-muted/60"
                  : "bg-off-white-muted"
            }`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                rank === 1 ? "rank-badge-gold gold-chip" : "rank-badge-card"
              }`}
            >
              {rank}
            </span>
            <span className="font-medium text-foreground">
              {pick?.playerName ??
                (isCurrent ? "Escolha sua carta abaixo" : "—")}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ImpostorPickView({
  sessionCode,
  participantId,
  onStateLoaded,
}: {
  sessionCode: string;
  participantId: string;
  onStateLoaded?: (state: ImpostorViewState) => void;
}) {
  const router = useRouter();
  const [state, setState] = useState<ImpostorViewState | null>(null);
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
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
      onStateLoaded?.(data);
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
    if (!state) return;

    if (state.roundStatus !== "open") {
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

  async function handleConfirm() {
    if (!selectedCard) return;

    setSubmitting(true);
    setError("");

    try {
      const res = await fetch(`/api/sessions/${sessionCode}/impostor/pick`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          playerId: selectedCard,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setState(data);
      router.push(`/s/${sessionCode}/status`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao confirmar");
    } finally {
      setSubmitting(false);
    }
  }

  if (!state) {
    return (
      <div className="space-y-6">
        <Card className="overflow-hidden p-0">
          <div className="card-pitch-header px-4 py-3">
            <div className="h-6 w-3/4 animate-pulse rounded bg-white/20"></div>
          </div>
          <div className="p-4">
            <div className="space-y-1.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg bg-off-white-muted px-3 py-2">
                  <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-slate-200"></div>
                  <div className="h-5 w-1/2 animate-pulse rounded bg-slate-200"></div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden p-0">
        <div className="card-pitch-header px-4 py-3">
          {state.isImpostor ? (
            <>
              <Badge 
                variant="impostor" 
                className="mb-2 text-[10px] font-bold"
              >
                Você é o impostor
              </Badge>
              <h3 className="font-display text-base">
                {state.themeTitle ?? "Complete a lista"}
              </h3>
              <p className="text-xs text-on-pitch-subtle">
                {state.themeTitle
                  ? "Rodada encerrada — este era o tema."
                  : "Você não vê o tema desta rodada. Escolha uma carta que encaixe na lista parcial."}
              </p>
            </>
          ) : (
            <>
              <h3 className="font-display text-base">{state.themeTitle}</h3>
              <p className="text-xs text-on-pitch-subtle">
                Rodada {state.roundNumber}/{state.totalRounds} · escolha o #
                {state.targetRank}
              </p>
            </>
          )}
        </div>
        <div className="p-4">
          <ListPreview
            picks={state.myPicks}
            targetRank={state.targetRank}
            highlightRank={selectedCard ? state.targetRank : undefined}
          />
        </div>
      </Card>

      {(!state.hasConfirmed || state.isSpectator) && (
        <div className="space-y-3">
          <h3 className="font-display text-lg text-off-white">
            {state.isSpectator ? "Cartas da rodada" : "Escolha 1 carta"}
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {state.cardOptions.map((card) => (
              <button
                key={card.playerId}
                type="button"
                onClick={() => !state.isSpectator && setSelectedCard(card.playerId)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  selectedCard === card.playerId
                    ? "border-gold/50 bg-gold/10"
                    : "border-card-border bg-off-white-muted"
                } ${
                  !state.isSpectator ? "hover:border-gold/25" : "cursor-default opacity-90"
                }`}
              >
                <p className="font-medium text-foreground">{card.playerName}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {card.position} · {card.nationality}
                </p>
              </button>
            ))}
          </div>

          {!state.isSpectator && (
            <div className="sticky bottom-4 z-40 rounded-xl border border-card-border bg-background/95 p-4 shadow-lg backdrop-blur-md sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
              <Button
                variant="gold"
                size="lg"
                className="w-full"
                disabled={!selectedCard || submitting}
                onClick={handleConfirm}
              >
                {submitting ? "Confirmando..." : "Confirmar escolha"}
              </Button>
            </div>
          )}
        </div>
      )}

      {state.hasConfirmed && !state.isSpectator && (
        <p className="text-center text-sm text-text-muted">
          Escolha confirmada. Aguardando os outros jogadores.
        </p>
      )}

      {isDisconnected && (
        <p className="text-center text-xs text-yellow-400">Reconectando...</p>
      )}
      {error && <p className="text-center text-sm text-red-400">{error}</p>}
    </div>
  );
}
