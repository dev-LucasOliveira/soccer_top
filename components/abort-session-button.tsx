"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getGuestToken } from "@/lib/guest";

export function AbortSessionButton({
  sessionCode,
  participantId,
  variant = "secondary",
  size = "lg",
  className,
  label = "Encerrar partida",
  confirmMessage = "Encerrar a partida agora? O progresso será perdido e todos voltam ao lobby.",
}: {
  sessionCode: string;
  participantId: string;
  variant?: "secondary" | "gold" | "primary" | "ghost" | "danger";
  size?: "lg" | "sm" | "md";
  className?: string;
  label?: string;
  confirmMessage?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [isOpen, setIsOpen] = useState(false);

  async function handleAbort() {

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`/api/sessions/${sessionCode}/return-to-lobby`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId,
          guestToken: getGuestToken(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      router.push(`/s/${sessionCode}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao encerrar partida");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <Button
        variant={variant}
        size={size}
        disabled={loading}
        onClick={() => setIsOpen(true)}
        className="w-full sm:w-auto"
      >
        {label}
      </Button>

      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title="Encerrar Partida"
      >
        <p className="text-muted text-sm">{confirmMessage}</p>
        
        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
        
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button
            variant="ghost"
            onClick={() => setIsOpen(false)}
            disabled={loading}
            className="order-2 sm:order-1"
          >
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => void handleAbort()}
            disabled={loading}
            className="order-1 sm:order-2"
          >
            {loading ? "Encerrando..." : "Sim, encerrar"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
