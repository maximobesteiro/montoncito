"use client";

// Throwaway: compare three places for the same disconnect countdown in the real Lobby shell.
import { useEffect, useState } from "react";
import { PrototypeSwitcher } from "@/components/PrototypeSwitcher";
import styles from "./lobby-presence.prototype.module.css";

const variants = [
  { key: "A", label: "On the seats" },
  { key: "B", label: "Under the seats" },
  { key: "C", label: "Floating notice" },
] as const;

const graceMs = 5_000;
const observer = "Carla";
const initialLobby = {
  host: "Ana",
  players: ["Ana", "Bruno", observer, "Diego"].map((name) => ({
    name,
    deadline: null as number | null,
    ready: true,
  })),
};
type Lobby = typeof initialLobby;
type Countdown = { name: string; seconds: number };

function expireDepartures(lobby: Lobby, now: number): Lobby {
  const players = lobby.players.filter(
    ({ deadline }) => deadline === null || deadline > now,
  );
  if (players.length === lobby.players.length) return lobby;

  const host = players.some(({ name }) => name === lobby.host)
    ? lobby.host
    : players.find(({ deadline }) => deadline === null)!.name;
  return {
    host,
    players: players.map((player) => ({ ...player, ready: false })),
  };
}

export function VariantA({ seconds }: { seconds: number }) {
  return <small className={styles.counter}>Disconnected · {seconds}s</small>;
}

export function VariantB({ countdowns }: { countdowns: Countdown[] }) {
  return (
    <aside className={styles.ledger} aria-label="Disconnected players">
      <strong>Seats held for reconnecting players</strong>
      <dl>
        {countdowns.map(({ name, seconds }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{seconds}s left</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

export function VariantC({ countdowns }: { countdowns: Countdown[] }) {
  return (
    <aside className={styles.notice} aria-label="Disconnected players">
      <strong>Waiting for reconnection</strong>
      <ul>
        {countdowns.map(({ name, seconds }) => (
          <li key={name}>
            <span>{name} disconnected</span>
            <span>{seconds}s</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function LobbyPresencePrototype() {
  const [variantKey, setVariantKey] = useState<string | null>(null);
  const variant = variants.find(({ key }) => key === variantKey) ?? variants[0];
  const [lobby, setLobby] = useState(initialLobby);
  const [now, setNow] = useState(0);
  const hasCountdown = lobby.players.some(({ deadline }) => deadline !== null);
  const countdowns = lobby.players.flatMap(({ name, deadline }) =>
    deadline === null
      ? []
      : [{ name, seconds: Math.max(1, Math.ceil((deadline - now) / 1000)) }],
  );

  useEffect(() => {
    function syncVariant() {
      setVariantKey(new URLSearchParams(window.location.search).get("variant"));
    }
    syncVariant();
    window.addEventListener("popstate", syncVariant);
    return () => window.removeEventListener("popstate", syncVariant);
  }, []);

  useEffect(() => {
    if (!hasCountdown) return;
    const timer = window.setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      setLobby((current) => expireDepartures(current, currentTime));
    }, 100);
    return () => window.clearInterval(timer);
  }, [hasCountdown]);

  function toggleConnection(name: string) {
    const currentTime = Date.now();
    setNow(currentTime);
    setLobby((previous) => {
      const current = expireDepartures(previous, currentTime);
      return {
        ...current,
        players: current.players.map((player) =>
          player.name === name
            ? {
                ...player,
                deadline:
                  player.deadline === null ? currentTime + graceMs : null,
              }
            : player,
        ),
      };
    });
  }

  function toggleReady(name: string) {
    setLobby((current) => ({
      ...current,
      players: current.players.map((player) =>
        player.name === name ? { ...player, ready: !player.ready } : player,
      ),
    }));
  }

  const isHost = lobby.host === observer;
  const amReady = lobby.players.find(({ name }) => name === observer)?.ready;
  const everyoneReady = lobby.players.every(
    ({ name, ready, deadline }) =>
      name === lobby.host || (ready && deadline === null),
  );
  const waitingForHost = countdowns.some(({ name }) => name === lobby.host);
  const status = waitingForHost
    ? `Waiting for ${lobby.host} to reconnect. If they don’t, a connected player becomes host.`
    : isHost
      ? everyoneReady
        ? "You’re now the host. Everyone is ready."
        : "You’re now the host. Waiting for the other players to get ready."
      : lobby.host !== initialLobby.host
        ? `${lobby.host} is now the host.`
        : hasCountdown
          ? "Waiting for disconnected players to return."
          : everyoneReady
            ? "Everyone’s ready! Waiting for the host to start."
            : "Mark yourself ready when you’re ready to play.";

  return (
    <>
      <div className={styles.simulation}>
        <p>
          <strong>Presence prototype</strong> · Simulated lobby, 5-second grace
        </p>
        <div>
          {["Ana", "Bruno"].map((name) => {
            const player = lobby.players.find((player) => player.name === name);
            return (
              <button
                key={name}
                type="button"
                disabled={!player}
                onClick={() => toggleConnection(name)}
              >
                {player
                  ? `${player.deadline === null ? "Disconnect" : "Reconnect"} ${name}`
                  : `${name} left`}
              </button>
            );
          })}
          <button type="button" onClick={() => setLobby(initialLobby)}>
            Reset
          </button>
        </div>
        <small>
          You’re Carla. Disconnect Ana and Bruno in quick succession to compare
          overlapping countdowns.
        </small>
      </div>

      <p className="text-text-muted font-semibold mb-3">
        {lobby.players.length}/4 players
      </p>
      <ul className="lobby-seats" aria-label="Player seats">
        {Array.from({ length: 4 }, (_, index) => {
          const player = lobby.players[index];
          if (!player) {
            return (
              <li key={`open-${index}`} className="lobby-seat lobby-seat-open">
                <span className="lobby-seat-mark" aria-hidden="true">
                  +
                </span>
                <strong>Open seat</strong>
              </li>
            );
          }
          const { name, ready } = player;
          const host = name === lobby.host;
          const local = name === observer;
          const countdown = countdowns.find((entry) => entry.name === name);
          return (
            <li
              key={name}
              className={`lobby-seat${local ? " lobby-seat-mine" : ""}${countdown ? ` ${styles.offline}` : ""}`}
            >
              <span className="lobby-seat-mark" aria-hidden="true">
                {host ? (
                  <svg
                    viewBox="0 0 32 32"
                    width="30"
                    fill="var(--vermilion)"
                    stroke="#22131b"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  >
                    <path d="M5 23 2 7l8 6 6-10 6 10 8-6-3 16Z" />
                    <path d="M5 27h22" />
                  </svg>
                ) : countdown ? (
                  "−"
                ) : ready ? (
                  "✓"
                ) : (
                  "○"
                )}
              </span>
              <strong className="lobby-seat-name">{name}</strong>
              {local && <span>You</span>}
              {host && <small>Host</small>}
              {countdown ? (
                variant.key === "A" ? (
                  <VariantA seconds={countdown.seconds} />
                ) : (
                  <small>Disconnected</small>
                )
              ) : (
                !host && <small>{ready ? "Ready" : "Waiting"}</small>
              )}
            </li>
          );
        })}
      </ul>

      {hasCountdown && variant.key === "B" && (
        <VariantB countdowns={countdowns} />
      )}
      {hasCountdown && variant.key === "C" && (
        <VariantC countdowns={countdowns} />
      )}

      <div className="lobby-player-action">
        <p role="status">{status}</p>
        {isHost ? (
          <button
            type="button"
            disabled={!everyoneReady}
            onClick={() => window.alert("The game would start here.")}
          >
            Start game
          </button>
        ) : (
          <button
            type="button"
            aria-pressed={amReady}
            onClick={() => toggleReady(observer)}
          >
            {amReady ? "✓ Ready" : "I’m ready!"}
          </button>
        )}
      </div>

      <PrototypeSwitcher
        variants={variants}
        current={variant.key}
        onChange={(key) => {
          const next = new URL(window.location.href);
          next.searchParams.set("variant", key);
          window.history.replaceState(null, "", next);
          setVariantKey(key);
        }}
      />
    </>
  );
}
