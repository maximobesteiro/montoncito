import { useEffect, useRef, useState, type CSSProperties } from "react";

export function LobbyInvitation({ code }: { code: string }) {
  const [punches, setPunches] = useState(0);
  const [feedback, setFeedback] = useState<{
    result: "success" | "failure";
    attempt: number;
  } | null>(null);
  const latestAttempt = useRef({ id: 0, pending: false });

  useEffect(() => {
    if (feedback?.result !== "success") return;
    const timer = window.setTimeout(() => {
      setFeedback((current) => (current === feedback ? null : current));
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copyInvite() {
    const attempt = { id: latestAttempt.current.id + 1, pending: true };
    latestAttempt.current = attempt;
    setFeedback((current) => (current?.result === "success" ? null : current));

    try {
      const invitation = new URL(
        `/room/${encodeURIComponent(code)}`,
        window.location.origin,
      );
      await navigator.clipboard.writeText(invitation.href);
      attempt.pending = false;
      setPunches((count) => Math.min(count + 1, 4));
      if (latestAttempt.current.pending) {
        // Clear an older failure without confirming the still-pending attempt.
        setFeedback((current) =>
          current?.result === "failure" ? null : current,
        );
      } else {
        setFeedback({ result: "success", attempt: attempt.id });
      }
    } catch {
      attempt.pending = false;
      if (attempt === latestAttempt.current)
        setFeedback({ result: "failure", attempt: attempt.id });
    }
  }

  const failed = feedback?.result === "failure";

  return (
    <div className="lobby-invitation">
      <button
        type="button"
        onClick={copyInvite}
        className="lobby-invite"
        aria-label={`Copy invite link. Invite code: ${code}`}
      >
        <span className="lobby-invite-shadow" aria-hidden="true">
          <span
            className="home-ticket lobby-invite-paper"
            style={{ "--punch-count": punches } as CSSProperties}
          >
            <span className="home-ticket-label">
              <span className="lobby-invite-caption">
                <small data-visible={!failed}>Invite code</small>
                <small data-visible={failed}>Or share this code</small>
              </span>
              {code}
            </span>
            <span className="home-ticket-stub">
              <span data-visible={feedback === null}>Copy invite</span>
              <span data-visible={feedback?.result === "success"}>
                ✓ Link copied
              </span>
              <span data-visible={failed}>
                Copy failed.
                <br />
                Try again
              </span>
            </span>
          </span>
        </span>
      </button>
      <span className="sr-only" role="status">
        {feedback?.result === "success" && (
          <span key={feedback.attempt}>Invitation copied.</span>
        )}
      </span>
      {failed && (
        <span key={feedback.attempt} className="sr-only" role="alert">
          Couldn&apos;t copy the invitation. Try again, or share the code.
        </span>
      )}
    </div>
  );
}
