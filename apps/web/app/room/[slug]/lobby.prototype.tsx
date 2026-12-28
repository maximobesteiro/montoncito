// Throwaway: which Wild Print Lobby and Joker placement work best? /room/abc1234?variant=A|B|C|D|E
"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  HeaderIdentity,
  HeaderNickname,
} from "@/components/header/HeaderIdentity";
import { NicknameModal } from "@/components/NicknameModal";
import { PrototypeSwitcher } from "@/components/PrototypeSwitcher";
import "./lobby.prototype.css";

const variants = {
  A: "Bubblegum",
  B: "Scorecard",
  C: "Mango Punch",
  D: "Cream · List",
  E: "Cream · Cards",
};
type Parts = Record<
  "heading" | "invite" | "players" | "settings" | "chat",
  ReactNode
>;
export function VariantA({ heading, invite, players, settings, chat }: Parts) {
  return (
    <>
      <div className="bill">
        {heading}
        {invite}
      </div>
      <div className="columns">
        {players}
        {settings}
        {chat}
      </div>
    </>
  );
}
export function VariantB({ heading, invite, players, settings, chat }: Parts) {
  return (
    <>
      <div className="sheet">
        <div className="bill">
          {heading}
          {invite}
        </div>
        {players}
        {settings}
      </div>
      {chat}
    </>
  );
}
export function VariantC({ heading, invite, players, settings, chat }: Parts) {
  return (
    <>
      {heading}
      {invite}
      {players}
      {settings}
      {chat}
    </>
  );
}

export function LobbyPrototype() {
  const query = useSearchParams(),
    router = useRouter(),
    path = usePathname();
  const variant =
    Object.keys(variants).find((key) => key === query.get("variant")) ?? "A";
  const Layout =
    variant === "B" ? VariantB : variant === "C" ? VariantC : VariantA;
  const comparing = variant === "D" || variant === "E";
  const top = comparing ? query.get("top") || "original" : "original";
  const joker = top === "brand" ? "host" : query.get("joker") || "host";
  const placement = comparing
    ? query.get("leave") || (top === "original" ? "inline" : "below")
    : "inline";
  const leave =
    top !== "brand" && placement === "back"
      ? "none"
      : top === "ticket" && placement === "inline"
        ? "below"
        : placement;
  const host = query.get("role") !== "guest";
  const me = host ? 0 : 1;
  function change(key: string, value: string) {
    const params = new URLSearchParams(query);
    params.set(key, value);
    router.replace(`${path}?${params}`, { scroll: false });
  }
  const [names, setNames] = useState(["Machi", "Tito", "Pepita", "Rulo"]);
  const [count, setCount] = useState(3);
  const [max, setMax] = useState(4);
  const [piles, setPiles] = useState(3);
  const [visibility, setVisibility] = useState("Public");
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [messages, setMessages] = useState([
    ["Machi", "Hey! One more round?"],
    ["Pepita", "I’m in!"],
    ["Tito", "Give me a sec…"],
  ]);
  const taken = Math.max(host ? 1 : 2, count);
  const [confirming, setConfirming] = useState(false);
  function exit() {
    if (taken > 1) setConfirming(true);
    else router.push("/");
  }
  useEffect(() => {
    if (leave !== "none" || taken === 1) return;
    const logo = document.querySelector<HTMLAnchorElement>(".header-brand");
    function intercept(event: MouseEvent) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      setConfirming(true);
    }
    logo?.addEventListener("click", intercept);
    return () => logo?.removeEventListener("click", intercept);
  }, [leave, taken]);
  const go = taken > 1 && ready;
  const status =
    taken === 1
      ? "Invite a friend to play"
      : !ready
        ? host
          ? `Waiting for ${names[1]}`
          : "Ready to play?"
        : host
          ? "Everyone’s ready!"
          : `Waiting for ${names[0]} to start`;
  const heading = (
    <div className="title">
      {joker === "host" && <img src="/joker.svg" alt="" />}
      <div>
        <h1 className={top === "ticket" || top === "brand" ? "sr-only" : ""}>
          Lobby
        </h1>
        {top === "brand" && (
          <a
            className="bill-logo"
            href="/"
            onClick={(e) => {
              if (leave === "none" || leave === "back") {
                e.preventDefault();
                exit();
              }
            }}
          >
            Montoncito
          </a>
        )}
        {leave === "inline" && (
          <button className="leave" onClick={exit}>
            Leave lobby
          </button>
        )}
      </div>
    </div>
  );
  const invite = (
    <button
      className="home-ticket invite"
      onClick={async () => {
        const url = new URL(location.href);
        url.searchParams.set("role", "guest");
        await navigator.clipboard.writeText(url.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
    >
      <span className="home-ticket-label">
        <small>Invite code</small>
        {path.split("/").pop()?.toUpperCase()}
      </span>
      <span className="home-ticket-stub" aria-live="polite">
        {copied ? "✓ Copied" : "Copy link"}
      </span>
    </button>
  );
  const players = (
    <section className="players">
      <h2>
        Players{" "}
        <span>
          {taken}/{max}
        </span>
      </h2>
      <div className="seats">
        {names.slice(0, max).map((name, i) => {
          const empty = i >= taken;
          const state = empty
            ? "open"
            : i === 0
              ? "king"
              : i !== 1 || ready
                ? "ready"
                : "waiting";
          return (
            <div key={i} className={`seat ${state} ${me === i ? "mine" : ""}`}>
              <span className="mark" aria-hidden>
                {state === "king" ? (
                  <svg
                    viewBox="0 0 32 32"
                    width="30"
                    fill="var(--vermilion)"
                    stroke="var(--stub-ink)"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  >
                    <path d="M5 23 2 7l8 6 6-10 6 10 8-6-3 16Z" />
                    <path d="M5 27h22" />
                  </svg>
                ) : state === "ready" ? (
                  <svg
                    viewBox="0 0 24 24"
                    width="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                ) : empty ? (
                  "+"
                ) : (
                  "○"
                )}
              </span>
              <strong title={empty ? undefined : name}>
                {empty ? "Open seat" : name}
              </strong>
              {me === i && (
                <button
                  className="edit"
                  onClick={() => setEditing(true)}
                  aria-label="Edit nickname"
                >
                  You ✎
                </button>
              )}
              {!empty && (
                <small>
                  {i === 0 ? "Host" : state === "ready" ? "Ready" : "Waiting"}
                </small>
              )}
              {host && i > 0 && !empty && (
                <button
                  className="kick"
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    setNames([...names.filter((_, idx) => idx !== i), name]);
                    setCount(taken - 1);
                    if (i === 1) setReady(taken > 2);
                  }}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="action">
        <div role="status">
          {joker === "companion" && (
            <img className={go ? "cheer" : ""} src="/joker.svg" alt="" />
          )}
          {status}
        </div>
        <button
          disabled={host && (!go || starting)}
          aria-pressed={host ? undefined : ready}
          onClick={() => {
            if (!host) return setReady(!ready);
            setStarting(true);
            setTimeout(() => setStarting(false), 1500);
          }}
        >
          {host
            ? starting
              ? "Starting…"
              : "Start game"
            : ready
              ? "✓ Ready"
              : "I’m ready!"}
        </button>
      </div>
    </section>
  );
  function choices<T extends string | number>(
    label: string,
    options: T[],
    value: T,
    set: (x: T) => void,
  ) {
    return (
      <fieldset>
        <legend>{label}</legend>
        <div>
          {options.map((x) => (
            <button
              key={x}
              aria-pressed={x === value}
              disabled={!host || (label === "Max players" && Number(x) < taken)}
              onClick={() => set(x)}
            >
              {x}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  const settings = (
    <section className="settings">
      <h2>Game settings</h2>
      {choices("Visibility", ["Public", "Private"], visibility, setVisibility)}
      {choices("Max players", [2, 3, 4], max, setMax)}
      {choices("Discard piles", [1, 2, 3, 4], piles, setPiles)}
    </section>
  );
  const chat = (
    <section className="chat">
      <h2>Chat</h2>
      <div className="messages">
        {messages.map(([name, text], i) => (
          <p key={i}>
            <b>{name}</b> {text}
          </p>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            text = String(new FormData(form).get("message")).trim();
          if (!text) return;
          setMessages([...messages, [names[me]!, text]]);
          form.reset();
          requestAnimationFrame(() =>
            form.previousElementSibling?.lastElementChild?.scrollIntoView({
              block: "nearest",
            }),
          );
        }}
      >
        <input
          name="message"
          aria-label="Message"
          placeholder="Say something…"
        />
        <button aria-label="Send message">➤</button>
      </form>
    </section>
  );
  return (
    <>
      <HeaderIdentity>
        {leave === "back" && (
          <button
            className="lobby-back"
            title="Leave lobby and go home"
            aria-label="Leave lobby and go home"
            onClick={exit}
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 12H4m7-7-7 7 7 7" />
            </svg>
          </button>
        )}
        <HeaderNickname nickname={names[me]!} onEdit={() => setEditing(true)} />
        {leave === "header" && (
          <button
            className="exit-icon"
            title="Leave lobby"
            aria-label="Leave lobby"
            onClick={exit}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            >
              <path d="M10 3H3v18h7M9 12h13m-6-6 6 6-6 6" />
            </svg>
          </button>
        )}
      </HeaderIdentity>
      <ConfirmationModal
        isOpen={confirming}
        title="Leave lobby?"
        message="You’ll give up your seat and return to Home."
        confirmText="Leave"
        onConfirm={() => router.push("/")}
        onCancel={() => setConfirming(false)}
      />
      {editing && (
        <NicknameModal
          nickname={names[me]!}
          suggestions={["Pipa", "Coco", "Pancho"]}
          onCancel={() => setEditing(false)}
          onSave={async (name) => {
            setNames(names.map((n, i) => (i === me ? name.trim() : n)));
            setEditing(false);
          }}
        />
      )}
      <div
        className={`wild-print study ${variant}`}
        data-joker={joker}
        data-top={top}
      >
        <Layout {...{ heading, invite, players, settings, chat }} />
        {leave === "below" && (
          <button className="leave" onClick={exit}>
            Leave lobby
          </button>
        )}
      </div>
      <PrototypeSwitcher current={variant} variants={variants}>
        {comparing && (
          <span className="composition">
            <select
              aria-label="Upper composition"
              value={top}
              onChange={(e) => change("top", e.target.value)}
            >
              <option value="original">Original</option>
              <option value="ticket">Ticket</option>
              <option value="compact">Compact</option>
              <option value="brand">Brand</option>
            </select>
            <select
              aria-label="Leave action"
              value={leave}
              onChange={(e) => change("leave", e.target.value)}
            >
              {top !== "ticket" && (
                <option value="inline">Leave · Original</option>
              )}
              <option value="below">Leave · Below</option>
              <option value="header">Leave · Header</option>
              <option value="none">Leave · None</option>
              {top === "brand" && <option value="back">Back arrow</option>}
            </select>
          </span>
        )}
        {top !== "brand" && (
          <select
            aria-label="Joker placement"
            value={joker}
            onChange={(e) => change("joker", e.target.value)}
          >
            <option value="brand">Joker · Brand</option>
            <option value="host">Joker · Host</option>
            <option value="companion">Joker · Companion</option>
          </select>
        )}
        <select
          aria-label="Your role"
          value={host ? "host" : "guest"}
          onChange={(e) => change("role", e.target.value)}
        >
          <option value="host">Host</option>
          <option value="guest">Guest</option>
        </select>
        <select
          aria-label="Players present"
          value={taken}
          onChange={(e) => setCount(+e.target.value)}
        >
          {[1, 2, 3, 4]
            .filter((i) => i <= max && (host || i > 1))
            .map((i) => (
              <option key={i} value={i}>
                {i}/{max}
              </option>
            ))}
        </select>
        <button disabled={taken === 1} onClick={() => setReady(!ready)}>
          {go ? "All ready ✓" : "Waiting"}
        </button>
      </PrototypeSwitcher>
    </>
  );
}
