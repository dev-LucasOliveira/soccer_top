"use client";

import { useState } from "react";
import {
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DeviceSelector } from "./device-selector";
import { ParticipantVolumeControls } from "./participant-volume";
import { canAccessMicrophone, getInsecureContextError } from "./voice-chat.service";
import { useVoiceChat } from "./voice-chat-provider";
import { VoiceParticipants } from "./voice-participants";
import { VoiceUnavailableBanner } from "./voice-unavailable-banner";
import { isTouchPrimaryDevice } from "./voice-chat.types";
import { Dialog } from "@/components/ui/dialog";

function statusLabel(status: string, isMicrophoneEnabled: boolean) {
  switch (status) {
    case "requesting-permission":
      return "Pedindo permissão do microfone...";
    case "connecting":
      return "Conectando ao áudio...";
    case "reconnecting":
      return "Reconectando ao áudio...";
    case "connected":
      return isMicrophoneEnabled ? "No áudio" : "Mutado";
    case "error":
      return "Erro no áudio";
    case "unavailable":
      return "Voice chat fora do ar";
    default:
      return "Áudio disponível";
  }
}

export function VoiceChatControls() {
  const {
    status,
    availability,
    canJoin,
    joinDisabledReason,
    joinVoice,
    leaveVoice,
    toggleMicrophone,
    isMicrophoneEnabled,
    error,
    participants,
  } = useVoiceChat();

  const [isOpen, setIsOpen] = useState(false);

  const isConnected = status === "connected" || status === "reconnecting";
  const isBusy =
    status === "connecting" ||
    status === "requesting-permission" ||
    status === "reconnecting";
  const micUnavailable = !canAccessMicrophone();
  const insecureContextMessage = getInsecureContextError().message;
  const someoneSpeaking = participants.some((participant) => participant.isSpeaking);

  function handleClick() {
    setIsOpen(true);
  }

  // The Bubble Icon
  let BubbleIcon = Headphones;
  let bubbleColor = "bg-pitch/90 text-gold-light";

  if (isConnected) {
    if (isMicrophoneEnabled) {
      BubbleIcon = Mic;
      bubbleColor = "bg-pitch/90 text-gold-light";
    } else {
      BubbleIcon = MicOff;
      bubbleColor = "bg-pitch/90 text-on-pitch-subtle";
    }
  }

  return (
    <>
      <div
        onClick={handleClick}
        className={cn(
          "fixed bottom-28 right-4 z-50 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border border-off-white/10 shadow-2xl backdrop-blur-md transition-shadow hover:scale-105 hover:shadow-[0_0_20px_rgba(255,255,255,0.1)] sm:bottom-6 sm:right-6",
          bubbleColor,
          someoneSpeaking && "ring-2 ring-pitch-bright/60"
        )}
        role="button"
        aria-label="Controles do Voice Chat"
      >
        {isBusy ? (
          <Loader2 size={24} className="animate-spin text-gold-light" />
        ) : (
          <BubbleIcon size={24} />
        )}

        {someoneSpeaking && (
          <span
            className="absolute right-1 top-1 h-3 w-3 rounded-full bg-pitch-bright"
            aria-hidden
          />
        )}
      </div>

      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title="Voice Chat"
      >
        {!availability.enabled && (
          <div className="mb-3">
            <VoiceUnavailableBanner />
          </div>
        )}

        <div className="mb-4">
          <p
            className={cn(
              "text-sm",
              status === "error" ? "text-red-300" : "text-on-pitch-subtle"
            )}
          >
            {statusLabel(status, isMicrophoneEnabled)}
          </p>
        </div>

        {error && (
          <p className="mb-3 rounded-lg bg-red-500/10 px-2 py-1.5 text-xs text-red-200">
            {error.message}
          </p>
        )}

        {micUnavailable && !error && (
          <p className="mb-3 rounded-lg bg-gold/10 px-2 py-1.5 text-xs text-gold-light">
            {insecureContextMessage}
          </p>
        )}

        {!availability.enabled ? (
          <p className="text-xs text-on-pitch-subtle">
            O voice chat está temporariamente indisponível.
          </p>
        ) : !isConnected ? (
          <div className="space-y-2">
            {isTouchPrimaryDevice() && canJoin && !error && (
              <p className="text-xs text-on-pitch-subtle">
                Caso o botão esteja desabilitado, recarregue a página para habilitá-lo.
              </p>
            )}
            {joinDisabledReason && !canJoin && (
              <p className="text-xs text-on-pitch-subtle">{joinDisabledReason}</p>
            )}
            <Button
              type="button"
              variant="gold"
              size="lg"
              className="w-full"
              disabled={!canJoin || isBusy}
              onClick={() => {
                void joinVoice();
                // We keep it open to show connected state
              }}
            >
              <Mic size={16} className="mr-2" aria-hidden />
              {isBusy ? "Conectando..." : "Entrar no áudio"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                type="button"
                variant={isMicrophoneEnabled ? "secondary" : "gold"}
                size="lg"
                className="flex-1"
                onClick={() => void toggleMicrophone()}
              >
                {isMicrophoneEnabled ? (
                  <>
                    <Mic size={16} className="mr-2" aria-hidden />
                    Mutar
                  </>
                ) : (
                  <>
                    <MicOff size={16} className="mr-2" aria-hidden />
                    Ativar mic
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => {
                  void leaveVoice();
                  setIsOpen(false);
                }}
                aria-label="Sair do áudio"
              >
                <PhoneOff size={16} aria-hidden />
              </Button>
            </div>

            <VoiceParticipants />
            <DeviceSelector />
            {participants.some((participant) => !participant.isLocal) && (
              <ParticipantVolumeControls />
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
