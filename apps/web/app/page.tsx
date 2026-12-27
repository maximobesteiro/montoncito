"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "../components/Modal";
import { HowToPlayModal } from "../components/HowToPlayModal";
import { apiFetch, getOrCreateClientId } from "@/lib/api";
import {
  initializeGuestProfile,
  withGuestProfileRecovery,
} from "@/lib/guest-profile";
import { GuestHeaderIdentity } from "@/components/header/GuestHeaderIdentity";
import {
  enterCasualGame,
  completeCasualEntry,
  startFreshCasualEntry,
  CasualDestinationUnavailableError,
} from "@/lib/casual-entry";

function HomeTicket({
  label,
  symbol,
  disabled,
  onClick,
}: {
  label: string;
  symbol: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="home-ticket"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="home-ticket-label">{label}</span>
      <span className="home-ticket-stub" aria-hidden="true">
        {symbol}
      </span>
    </button>
  );
}

export default function Home() {
  const router = useRouter();
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [gameId, setGameId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const casualPending = useRef(false);
  const [casualUnavailable, setCasualUnavailable] = useState(false);

  const handleJoinGame = async () => {
    const slug = gameId.trim();
    if (!slug || entering) return;
    setEntering(true);
    setJoinError(null);
    try {
      await initializeGuestProfile();
      setIsJoinModalOpen(false);
      setGameId("");
      router.push(`/room/${slug}`);
    } catch {
      setJoinError("Couldn't load your nickname. Please try again.");
    } finally {
      setEntering(false);
    }
  };

  const handleCreateGame = async () => {
    if (entering) return;
    setEntering(true);
    setError(null);
    try {
      const clientId = getOrCreateClientId();
      const profile = await initializeGuestProfile(clientId);
      const { value: created } = await withGuestProfileRecovery(
        profile,
        (current) =>
          apiFetch<{ slug: string }>(`/rooms`, {
            method: "POST",
            clientId,
            headers: { "x-profile-generation": current.generation },
            body: JSON.stringify({}),
          }),
      );
      router.push(`/room/${created.slug}`);
    } catch {
      setError("Couldn't create a game. Please try again.");
    } finally {
      setEntering(false);
    }
  };

  const handleCasualGame = async () => {
    if (entering || casualPending.current) return;
    casualPending.current = true;
    setEntering(true);
    setFinding(true);
    setError(null);
    try {
      const room = await enterCasualGame();
      if (room.status !== "open") completeCasualEntry();
      router.push(
        room.status === "open" ? `/room/${room.slug}` : `/game/${room.id}`,
      );
    } catch (error) {
      const unavailable = error instanceof CasualDestinationUnavailableError;
      setCasualUnavailable(unavailable);
      setError(
        unavailable
          ? error.message
          : "Couldn't find a game. Retry Casual Game to check the same attempt.",
      );
    } finally {
      casualPending.current = false;
      setEntering(false);
      setFinding(false);
    }
  };

  const creating = entering && !finding && !isJoinModalOpen;
  return (
    <div className="wild-print">
      <GuestHeaderIdentity />
      <div className="wild-print-poster">
        {/* The standalone SVG is already sized for the poster. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="wild-print-joker"
          src="/joker.svg"
          alt=""
          width={450}
          height={430}
        />
        <div>
          <div className="wild-print-bill">
            <h1>Montoncito</h1>
            <p>Kings and Jokers are wild.</p>
            <div className="home-ticket-menu">
              <HomeTicket
                label={finding ? "Finding a game..." : "Casual Game"}
                symbol="✸"
                disabled={entering || casualUnavailable}
                onClick={() => void handleCasualGame()}
              />
              <HomeTicket
                label="Join a Game"
                symbol="✦"
                disabled={entering}
                onClick={() => {
                  setJoinError(null);
                  setIsJoinModalOpen(true);
                }}
              />
              <HomeTicket
                label="Create a Game"
                symbol="✿"
                disabled={entering}
                onClick={() => void handleCreateGame()}
              />
            </div>
            <button
              type="button"
              className="wild-print-rules"
              onClick={() => setIsHowToPlayOpen(true)}
            >
              How to Play
            </button>
          </div>
          <p
            role="status"
            className={creating ? "wild-print-feedback" : "sr-only"}
          >
            {finding ? "Finding a game…" : creating ? "Creating a game…" : ""}
          </p>
          {(error || casualUnavailable) && (
            <div className="wild-print-feedback">
              {error && <p role="alert">{error}</p>}
              {casualUnavailable && (
                <button
                  type="button"
                  className="brutal-button mt-3 bg-card"
                  disabled={entering}
                  onClick={() => {
                    try {
                      startFreshCasualEntry();
                      setCasualUnavailable(false);
                      void handleCasualGame();
                    } catch {
                      setError(
                        "Couldn't start a fresh attempt. Please try again.",
                      );
                    }
                  }}
                >
                  Find another game
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <HowToPlayModal
        isOpen={isHowToPlayOpen}
        onClose={() => setIsHowToPlayOpen(false)}
      />

      <Modal
        isOpen={isJoinModalOpen}
        title="Join a Game"
        busy={entering}
        confirmText={entering ? "Joining..." : "Confirm"}
        onCancel={() => {
          setIsJoinModalOpen(false);
          setGameId("");
          setJoinError(null);
        }}
        onConfirm={() => void handleJoinGame()}
      >
        <input
          type="text"
          aria-label="Game ID"
          value={gameId}
          disabled={entering}
          onChange={(e) => setGameId(e.target.value)}
          maxLength={10}
          placeholder="Enter game ID"
          className="w-full brutal-border px-3 py-2 bg-card"
        />
        {joinError && (
          <p role="alert" className="mt-3">
            {joinError}
          </p>
        )}
      </Modal>
    </div>
  );
}
