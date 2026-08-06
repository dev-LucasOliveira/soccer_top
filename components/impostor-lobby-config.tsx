"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getGuestToken } from "@/lib/guest";
import { Loader2 } from "lucide-react";
import { IMPOSTOR_TOTAL_ROUNDS } from "@/lib/impostor-constants";

export function ImpostorLobbyConfig({
  code,
  participantId,
  initialRounds,
  participantsCount,
  onSaved,
}: {
  code: string;
  participantId: string;
  initialRounds: number | null;
  participantsCount: number;
  onSaved: () => void;
}) {
  const maxRounds = Math.max(1, participantsCount - 2);
  const [rounds, setRounds] = useState(initialRounds ?? IMPOSTOR_TOTAL_ROUNDS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Auto clamp on render if participants drop
  const clampedRounds = Math.min(Math.max(1, rounds), maxRounds);
  if (rounds !== clampedRounds && rounds > maxRounds) {
    setRounds(clampedRounds);
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    setSaved(false);

    try {
      const res = await fetch(`/api/sessions/${code}/impostor/config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          guestToken: getGuestToken(),
          totalRounds: rounds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setSaved(true);
      onSaved();
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  const isDirty = rounds !== (initialRounds ?? IMPOSTOR_TOTAL_ROUNDS);

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-foreground">
          Número de rodadas
        </label>
        <div className="flex items-center gap-3">
          <Input
            type="number"
            min={1}
            max={maxRounds}
            value={rounds}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (!Number.isNaN(value)) setRounds(value);
            }}
            className="w-24"
          />
          <input
            type="range"
            min={1}
            max={maxRounds}
            value={rounds}
            onChange={(e) => setRounds(Number(e.target.value))}
            className="flex-1 accent-gold"
          />
        </div>
        <p className="mt-2 text-xs text-text-muted">
          Com <strong>{participantsCount} jogadores</strong> na sala, o limite máximo permitido é de <strong>{maxRounds} rodada{maxRounds === 1 ? "" : "s"}</strong>.
          Isso garante o funcionamento correto da eliminação, impedindo que o jogo trave sem jogadores suficientes nas rodadas finais.
        </p>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <Button
        onClick={handleSave}
        disabled={saving || !isDirty}
        variant={isDirty ? "default" : "secondary"}
        className="w-full"
      >
        {saving ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Salvando...
          </>
        ) : saved ? (
          "Salvo com sucesso!"
        ) : (
          "Salvar configuração"
        )}
      </Button>
    </div>
  );
}
