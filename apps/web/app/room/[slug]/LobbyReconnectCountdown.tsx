"use client";

import { useEffect, useState } from "react";

export function LobbyReconnectCountdown({
  remainingMs,
  localDeadline,
}: {
  remainingMs: number;
  localDeadline?: number;
}) {
  const [seconds, setSeconds] = useState(Math.ceil(remainingMs / 1000));

  useEffect(() => {
    // The server sends a duration so the countdown doesn't depend on clock skew.
    const deadline = localDeadline ?? performance.now() + remainingMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function tick() {
      const remaining = Math.max(0, deadline - performance.now());
      const next = Math.ceil(remaining / 1000);
      setSeconds(next);
      if (next > 0) timer = setTimeout(tick, remaining - (next - 1) * 1000);
    }
    tick();
    return () => clearTimeout(timer);
  }, [localDeadline, remainingMs]);

  return (
    <small className="lobby-reconnect-countdown" role="timer">
      {seconds > 0 ? `Disconnected · ${seconds}s` : "Disconnected"}
    </small>
  );
}
