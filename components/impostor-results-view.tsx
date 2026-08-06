"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { ImpostorSessionResult } from "@/lib/types";

export function ImpostorResultsView({
  result,
  isCreator,
  onRestart,
  restarting,
  restartError,
  onReturnToLobby,
  returningToLobby,
  returnToLobbyError,
}: {
  result: ImpostorSessionResult;
  isCreator?: boolean;
  onRestart?: () => void;
  restarting?: boolean;
  restartError?: string;
  onReturnToLobby?: () => void;
  returningToLobby?: boolean;
  returnToLobbyError?: string;
}) {
  const crewWon = result.outcome === "crew_win";

  return (
    <div className="space-y-6">
      <Card className="p-6 text-center">
        <Badge
          variant="default"
          className={`mb-3 ${crewWon ? "border-green-400/40 text-green-300" : "border-red-400/40 text-red-300"}`}
        >
          {crewWon ? "Grupo venceu" : "Impostor venceu"}
        </Badge>
        <h2 className="font-display text-2xl text-foreground">
          O impostor era {result.impostorDisplayName}
        </h2>
        <p className="mt-2 text-sm text-text-muted">
          Temas:{" "}
          {(result.themeTitles ??
            ("themeTitle" in result
              ? [(result as { themeTitle?: string }).themeTitle].filter(Boolean)
              : [])
          ).join(" · ")}
        </p>
      </Card>

      {result.eliminations.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-3 font-display text-lg text-foreground">
            Eliminações
          </h3>
          <div className="space-y-2">
            {result.eliminations.map((item) => (
              <div
                key={item.roundNumber}
                className="rounded-lg bg-off-white-muted px-3 py-2 text-sm"
              >
                <div className="mb-2">
                  <span className="font-medium">Rodada {item.roundNumber}:</span>{" "}
                  {item.wasTie
                    ? "Empate — ninguém eliminado"
                    : item.eliminatedDisplayName
                      ? `${item.eliminatedDisplayName} eliminado`
                      : "Sem eliminação"}
                </div>
                {item.votes && item.votes.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-card-border/50 pt-2 text-xs text-text-muted">
                    {item.votes.map((vote, idx) => (
                      <div key={idx} className="flex justify-between">
                        <span>{vote.voterDisplayName} votou em</span>
                        <span className="font-medium text-foreground">{vote.targetDisplayName}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}



      {isCreator && (onRestart || onReturnToLobby) && (
        <div className="flex flex-col items-center gap-2">
          {onRestart && (
            <Button
              variant="gold"
              size="lg"
              onClick={onRestart}
              disabled={restarting}
              className="w-full sm:w-auto"
            >
              {restarting ? "Reiniciando..." : "Jogar de novo"}
            </Button>
          )}
          {onReturnToLobby && (
            <Button
              variant="secondary"
              size="lg"
              onClick={onReturnToLobby}
              disabled={returningToLobby}
              className="w-full sm:w-auto"
            >
              {returningToLobby ? "Voltando..." : "Escolher outro modo"}
            </Button>
          )}
          {restartError && (
            <p className="text-center text-sm text-red-400">{restartError}</p>
          )}
          {returnToLobbyError && (
            <p className="text-center text-sm text-red-400">{returnToLobbyError}</p>
          )}
        </div>
      )}
    </div>
  );
}
