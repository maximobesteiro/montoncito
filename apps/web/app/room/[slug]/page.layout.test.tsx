// @vitest-environment node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";
import { chromium, type Browser, type Page, type Route } from "playwright";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { build } from "vite";

let browser: Browser;
let css: string;
let clientScript: string;
const nickname = "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW";

beforeAll(async () => {
  const from = fileURLToPath(new URL("../../globals.css", import.meta.url));
  css = (
    await postcss([tailwind({ base: process.cwd() })]).process(
      await readFile(from, "utf8"),
      { from },
    )
  ).css;
  const bundle = await build({
    configFile: false,
    logLevel: "silent",
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_SERVER_URL": '"https://lobby.test"',
    },
    esbuild: { jsx: "automatic", jsxDev: false },
    resolve: { alias: { "@": process.cwd() } },
    plugins: [
      {
        name: "controlled-lobby-boundaries",
        enforce: "pre",
        resolveId(id) {
          if (id === "next/navigation") return "\0test-navigation";
          if (id === "next/link") return "\0test-link";
          if (id === "@/lib/socket-client" || id.endsWith("/lib/socket-client"))
            return "\0test-socket";
        },
        load(id) {
          if (id === "\0test-navigation")
            return 'const navigate = (path) => {history.pushState({}, "", path); window.dispatchEvent(new PopStateEvent("popstate"));}; const router = {push: navigate, replace: navigate}; export const useRouter = () => router; export const useParams = () => ({slug: "sample-room"});';
          if (id === "\0test-link")
            return 'import {createElement} from "react"; export default function Link({children,...props}) {return createElement("a",props,children);}';
          if (id === "\0test-socket")
            return `let handler; export const getSocketClient = () => ({
              isConnected: true,
              connect() {
                handler?.({type: "CHAT_HISTORY", messages: Array.from({length: 30}, (_, i) => ({
                  id: "history-" + i, playerId: "other", playerName: "A very long sender nickname",
                  text: "Recovered " + i + " " + "W".repeat(180), timestamp: i
                }))});
              },
              disconnect() {},
              on(next) {
                handler = next;
                const receive = (event) => handler?.(event.detail);
                window.addEventListener("test-room-event", receive);
                return () => {handler = undefined; window.removeEventListener("test-room-event", receive);};
              },
              sendChat(text) {handler?.({type: "CHAT_MESSAGE", id: "live", playerId: localStorage.getItem("montoncito:clientId"), playerName: "Me", text, timestamp: 100});}
            });`;
        },
      },
    ],
    build: {
      write: false,
      lib: {
        entry: fileURLToPath(
          new URL("./lobby.browser.fixture.tsx", import.meta.url),
        ),
        formats: ["iife"],
        name: "LobbyFixture",
      },
    },
  });
  const output = Array.isArray(bundle)
    ? bundle[0]!.output
    : "output" in bundle
      ? bundle.output
      : [];
  clientScript = output
    .flatMap((entry) => (entry.type === "chunk" ? [entry.code] : []))
    .join("\n");
  browser = await chromium.launch();
}, 30_000);
afterAll(async () => {
  await browser?.close();
});

async function mountLobby(
  page: Page,
  options: {
    admission?: boolean;
    guest?: boolean;
    capacity?: 2 | 3 | 4;
    code?: string;
    onReplacement?: (route: Route) => Promise<void>;
  } = {},
) {
  const joins: unknown[] = [];
  const profileWrites: string[] = [];
  const readyWrites: boolean[] = [];
  let settings = {
    visibility: "public",
    maxPlayers: options.capacity ?? 4,
    gameConfig: { discardPiles: 3 },
  };
  await page.route("https://lobby.test/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/joker.svg" || path === "/fonts/coiny.woff2") {
      return route.fulfill({
        contentType: path.endsWith(".svg") ? "image/svg+xml" : "font/woff2",
        body: await readFile(
          new URL(`../../../public${path}`, import.meta.url),
        ),
      });
    }
    const clientId = request.headers()["x-client-id"];
    if (path === "/profile") {
      if (request.method() === "PATCH") profileWrites.push(request.postData()!);
      return route.fulfill({
        json: {
          clientId,
          displayName: nickname,
          suggestions: ["Luna"],
          generation: "lobby-generation",
          revision: 0,
          updatedAt: "2026-10-19",
        },
      });
    }
    if (options.admission && path.endsWith("/nickname-suggestions"))
      return route.fulfill({ json: { suggestions: ["Luna"] } });
    if (options.admission && path.endsWith("/join")) {
      const body = request.postDataJSON();
      joins.push(body);
      if (body.displayName && options.onReplacement)
        return options.onReplacement(route);
      return route.fulfill({
        status: 409,
        json: { code: "NICKNAME_CONFLICT" },
      });
    }
    if (path.endsWith("/ready")) readyWrites.push(request.postDataJSON().ready);
    if (path === "/rooms/room-1" && request.method() === "PATCH")
      settings = { ...settings, ...request.postDataJSON() };
    if (path.startsWith("/rooms/"))
      return route.fulfill({
        json: {
          id: "room-1",
          slug: options.code ?? "sample-room",
          ownerId: options.admission || options.guest ? "host" : clientId,
          status: "open",
          ...settings,
          players: [
            {
              id: options.admission || options.guest ? "host" : clientId,
              displayName: options.guest ? "Host friend" : nickname,
              isOwner: true,
              isReady: false,
            },
            ...(options.guest
              ? [
                  {
                    id: clientId,
                    displayName: nickname,
                    isOwner: false,
                    isReady: readyWrites.at(-1) ?? false,
                  },
                ]
              : []),
            ...Array.from(
              { length: options.capacity ? options.capacity - 1 : 0 },
              (_, i) => ({
                id: `other-${i}`,
                displayName: nickname,
                isOwner: false,
                isReady: true,
              }),
            ),
          ],
          createdAt: "2026-10-19",
          wsJoinToken: "token",
        },
      });
    return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>',
    });
  });
  await page.goto("https://lobby.test/room/sample-room");
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: clientScript });
  if (options.admission)
    await page.getByRole("dialog", { name: "Edit nickname" }).waitFor();
  else
    await page
      .getByRole("button", { name: `Edit nickname: ${nickname}` })
      .waitFor();
  return { joins, profileWrites, readyWrites };
}

it.each([
  { width: 320, hasTouch: true },
  { width: 1100, hasTouch: false },
])(
  "keeps the invitation in place while copying at $width px",
  async ({ width, hasTouch }) => {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch,
    });
    page.setDefaultTimeout(3000);
    try {
      await page.addInitScript(() => {
        let attempts = 0;
        Object.defineProperty(navigator, "clipboard", {
          value: {
            async writeText() {
              attempts++;
              if (attempts === 1) throw new Error("Permission denied");
              if (attempts === 6) {
                await new Promise<void>((resolve) => {
                  window.addEventListener("resolve-copy", () => resolve(), {
                    once: true,
                  });
                });
              }
            },
          },
        });
      });
      await mountLobby(page);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.clock.install();
      const ticket = page.getByRole("button", {
        name: /Copy invite link.*sample-room/,
      });
      const paper = ticket.locator(".lobby-invite-paper");
      const readPunchCount = () =>
        paper.evaluate((element) =>
          getComputedStyle(element).getPropertyValue("--punch-count").trim(),
        );
      const status = page.locator(".lobby-invitation").getByRole("status");
      const panels = page.locator(".lobby-columns");
      const ticketBefore = await ticket.boundingBox();
      const panelsBefore = await panels.boundingBox();
      const activate = () => (hasTouch ? ticket.tap() : ticket.click());

      if (!hasTouch) {
        await ticket.hover();
        expect(await ticket.boundingBox()).toEqual(ticketBefore);
      }

      await activate();
      await ticket.getByText("Try again").waitFor();
      expect(await readPunchCount()).toBe("0");
      expect(await ticket.boundingBox()).toEqual(ticketBefore);
      expect(await panels.boundingBox()).toEqual(panelsBefore);

      for (const punches of ["1", "2", "3", "4"]) {
        await activate();
        await expect.poll(readPunchCount).toBe(punches);
      }

      await ticket.getByText("✓ Link copied").waitFor();
      if (hasTouch) {
        await activate();
      } else {
        await ticket.focus();
        await page.keyboard.press("Enter");
      }
      expect(
        await ticket.getByText("Copy invite", { exact: true }).isVisible(),
      ).toBe(true);
      expect(await status.textContent()).toBe("");
      expect(await readPunchCount()).toBe("4");

      await page.evaluate(() =>
        window.dispatchEvent(new Event("resolve-copy")),
      );
      await ticket.getByText("✓ Link copied").waitFor();
      expect(await status.textContent()).toBe("Invitation copied.");
      if (!hasTouch) {
        expect(
          await ticket.evaluate(
            (element) => element === document.activeElement,
          ),
        ).toBe(true);
      }
      expect(await readPunchCount()).toBe("4");
      expect(await ticket.boundingBox()).toEqual(ticketBefore);
      expect(await panels.boundingBox()).toEqual(panelsBefore);

      await page.clock.fastForward(2500);
      await ticket.getByText("Copy invite", { exact: true }).waitFor();
      expect(await readPunchCount()).toBe("4");

      await page
        .getByRole("button", { name: "Return Home", exact: true })
        .click();
      await page.getByRole("button", { name: "Create a Game" }).waitFor();
      await page.goBack();
      await ticket.getByText("Copy invite", { exact: true }).waitFor();
      expect(await readPunchCount()).toBe("0");
    } finally {
      await page.close();
    }
  },
);

it.each(["light", "dark"] as const)(
  "keeps settings legible, touch-sized and keyboard-operable at 320px in %s",
  async (colorScheme) => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 900 },
      colorScheme,
      hasTouch: true,
    });
    page.setDefaultTimeout(3000);
    try {
      await mountLobby(page);
      const visibility = page.getByRole("group", { name: "Visibility" });
      const publicChoice = visibility.getByRole("radio", {
        name: "Public",
        exact: true,
      });
      await publicChoice.focus();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() =>
          visibility.getByRole("radio", { name: "Private" }).isChecked(),
        )
        .toBe(true);
      expect(
        await visibility
          .getByRole("radio", { name: "Private" })
          .evaluate((el) => el === document.activeElement),
      ).toBe(true);
      for (const radio of await page.getByRole("radio").all()) {
        const box = await radio.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(320);
      }
      const selected = visibility.getByRole("radio", { name: "Private" });
      expect(
        await selected.evaluate((el) => {
          const style = getComputedStyle(el.parentElement!);
          return { outline: style.outlineStyle, width: style.outlineWidth };
        }),
      ).toEqual({ outline: "solid", width: "3px" });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
    } finally {
      await page.close();
    }
  },
);

it.each([
  { width: 390, hasTouch: true },
  { width: 1440, hasTouch: false },
])(
  "keeps the confirmed setting color under the pointer at $width px",
  async ({ width, hasTouch }) => {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: "light",
      hasTouch,
    });
    try {
      await mountLobby(page);
      const choice = page
        .getByRole("group", { name: "Visibility" })
        .getByRole("radio", { name: "Private" });
      const background = () =>
        choice.evaluate(
          (el) => getComputedStyle(el.parentElement!).backgroundColor,
        );
      if (hasTouch) {
        await choice.tap();
      } else {
        await choice.hover();
        expect(await background()).toBe("rgb(255, 173, 202)");
        await choice.click();
      }
      await expect.poll(() => choice.isChecked()).toBe(true);
      expect(await background()).toBe("rgb(34, 19, 27)");
    } finally {
      await page.close();
    }
  },
);

it.each([740, 980, 981])(
  "links all three Lobby panel heights only in the three-column layout at %ipx",
  async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      await mountLobby(page);
      await page.evaluate(() => document.fonts.ready);
      const heights = () =>
        page
          .locator(".lobby-players, .lobby-settings, .lobby-chat")
          .evaluateAll((panels) =>
            panels.map((panel) => panel.getBoundingClientRect().height),
          );
      const capacity = page.getByRole("group", { name: "Max players" });
      await capacity.getByRole("radio", { name: "2", exact: true }).click();
      await page.getByText("1/2 players", { exact: true }).waitFor();
      const [smallPlayers, smallSettings, smallChat] = await heights();
      await capacity.getByRole("radio", { name: "4", exact: true }).click();
      await page.getByText("1/4 players", { exact: true }).waitFor();
      const [largePlayers, largeSettings, largeChat] = await heights();

      expect(largePlayers).toBeGreaterThan(smallPlayers!);
      if (width > 980) {
        expect(smallSettings).toBe(smallPlayers);
        expect(smallChat).toBe(smallPlayers);
        expect(largeSettings).toBe(largePlayers);
        expect(largeChat).toBe(largePlayers);
      } else {
        expect(largeSettings).toBe(smallSettings);
        expect(largeChat).toBe(smallChat);
      }
    } finally {
      await page.close();
    }
  },
);

it.each(["light", "dark"] as const)(
  "renders full-contrast read-only guest settings at 320px in %s",
  async (colorScheme) => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 900 },
      colorScheme,
    });
    try {
      await mountLobby(page, { guest: true });
      const visibility = page.getByRole("group", { name: "Visibility" });
      expect(await visibility.getByRole("radio").count()).toBe(0);
      const choice = visibility.getByText("Public (selected)", { exact: true });
      await choice.waitFor();
      expect(
        await choice.evaluate((el) => {
          const style = getComputedStyle(el);
          return {
            opacity: style.opacity,
            color: style.color,
            background: style.backgroundColor,
          };
        }),
      ).toEqual({
        opacity: "1",
        color:
          colorScheme === "light" ? "rgb(255, 249, 230)" : "rgb(38, 20, 35)",
        background:
          colorScheme === "light" ? "rgb(34, 19, 27)" : "rgb(255, 173, 202)",
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      await page.getByRole("button", { name: "I’m ready!" }).waitFor();
    } finally {
      await page.close();
    }
  },
);

it.each([320, 360, 390, 768])(
  "keeps Lobby identity and theme in one bounded header row at %ipx with full-name access",
  async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    page.setDefaultTimeout(3000);
    try {
      await mountLobby(page);
      const header = page.getByRole("banner");
      const brand = header.getByRole("button", {
        name: "Return Home",
        exact: true,
      });
      const edit = header.getByRole("button", {
        name: `Edit nickname: ${nickname}`,
      });
      const theme = header.getByRole("button", { name: "Toggle theme" });
      const [b, e, t] = await Promise.all([
        brand.boundingBox(),
        edit.boundingBox(),
        theme.boundingBox(),
      ]);
      expect(b!.x + b!.width).toBeLessThanOrEqual(e!.x);
      expect(e!.x + e!.width).toBeLessThanOrEqual(t!.x);
      expect(
        Math.abs(b!.y + b!.height / 2 - e!.y - e!.height / 2),
      ).toBeLessThan(2);
      expect(
        Math.abs(e!.y + e!.height / 2 - t!.y - t!.height / 2),
      ).toBeLessThan(2);
      expect(t!.x + t!.width).toBeLessThanOrEqual(width);
      expect(e!.width).toBeGreaterThan(30);
      expect(t!.width).toBeGreaterThanOrEqual(40);
      expect(await edit.getAttribute("title")).toBe(nickname);
      if (width < 640)
        expect(
          await edit
            .locator("span")
            .first()
            .evaluate((element) => element.scrollWidth > element.clientWidth),
        ).toBe(true);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await edit.click();
      expect(
        await page.getByRole("textbox", { name: "Nickname" }).inputValue(),
      ).toBe(nickname);
    } finally {
      await page.close();
    }
  },
);

it.each([
  { width: 320, mode: "light", capacity: 4 },
  { width: 390, mode: "dark", capacity: 2 },
  { width: 800, mode: "light", capacity: 3 },
  { width: 1440, mode: "dark", capacity: 4 },
] as const)(
  "lays out the real Lobby at $width px in $mode mode with long content",
  async ({ width, mode, capacity }) => {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: mode,
    });
    try {
      await mountLobby(page, { capacity, code: "WWWWWWWWWWWWWWW" });
      await page.evaluate(() => document.fonts.ready);
      const seatList = page.getByRole("list", { name: "Player seats" });
      const seats = seatList.getByRole("listitem");
      expect(await seats.count()).toBe(capacity);
      const first = await seats.nth(0).boundingBox();
      const second = await seats.nth(1).boundingBox();
      expect(first!.x + first!.width).toBeLessThan(second!.x);
      expect(Math.abs(first!.y - second!.y)).toBeLessThan(12);
      if (capacity > 2) {
        const third = await seats.nth(2).boundingBox();
        expect(third!.y).toBeGreaterThan(first!.y + first!.height);
        expect(Math.abs(third!.x - first!.x)).toBeLessThan(8);
      }
      for (const seat of await seats.all()) {
        expect(
          await seat
            .getByText(nickname, { exact: true })
            .evaluate(
              (el) =>
                el.scrollWidth <= el.clientWidth &&
                getComputedStyle(el).overflow !== "hidden",
            ),
        ).toBe(true);
      }
      const action = page.getByRole("button", { name: "Start game" });
      const actionBox = await action.boundingBox();
      const listBox = await seatList.boundingBox();
      expect(actionBox!.y).toBeGreaterThan(listBox!.y + listBox!.height);
      expect(actionBox!.height).toBeGreaterThanOrEqual(44);
      const players = await page
        .getByRole("heading", { name: "Players", exact: true })
        .boundingBox();
      const settings = await page
        .getByRole("heading", { name: "Game settings" })
        .boundingBox();
      const chat = await page
        .getByRole("heading", { name: "Chat", exact: true })
        .boundingBox();
      const brand = await page
        .getByRole("button", { name: "Montoncito: return Home" })
        .boundingBox();
      const ticket = await page
        .getByRole("button", { name: /Copy invite link/ })
        .boundingBox();
      if (width <= 740) {
        expect(brand!.y + brand!.height).toBeLessThan(ticket!.y);
        expect(ticket!.y + ticket!.height).toBeLessThan(players!.y);
        expect(players!.y).toBeLessThan(settings!.y);
        expect(settings!.y).toBeLessThan(chat!.y);
      } else {
        expect(Math.abs(players!.y - settings!.y)).toBeLessThan(2);
        expect(players!.x).toBeLessThan(settings!.x);
        expect(players!.width).toBeGreaterThan(settings!.width);
        if (width <= 980) {
          expect(chat!.y).toBeGreaterThan(settings!.y);
          expect(chat!.width).toBeGreaterThan(players!.width);
        } else {
          expect(Math.abs(settings!.y - chat!.y)).toBeLessThan(2);
          expect(settings!.x).toBeLessThan(chat!.x);
        }
      }
      expect(
        await page
          .getByRole("banner")
          .getByRole("link", { name: "Montoncito" })
          .count(),
      ).toBe(0);
      const paper = mode === "light" ? "rgb(255, 243, 204)" : "rgb(72, 36, 59)";
      for (const role of ["banner", "contentinfo"] as const) {
        expect(
          await page
            .getByRole(role)
            .evaluate((el) => getComputedStyle(el).backgroundColor),
        ).toBe(paper);
      }
      const log = page.getByRole("log", { name: "Chat messages" });
      await log
        .getByText("A very long sender nickname:", { exact: true })
        .first()
        .waitFor();
      expect(
        await log.evaluate((el) => el.scrollHeight > el.clientHeight),
      ).toBe(true);
      const input = page.getByRole("textbox", { name: "Chat message" });
      await input.fill("Live reply");
      await input.press("Enter");
      await log.getByText("Live reply", { exact: true }).waitFor();
      expect(await log.innerText()).toContain("Me (you)");
      expect(await input.inputValue()).toBe("");
      await expect
        .poll(() =>
          log.evaluate((el) =>
            Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop),
          ),
        )
        .toBeLessThan(2);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    } finally {
      await page.close();
    }
  },
);

it.each([
  { width: 320, mode: "light" },
  { width: 1440, mode: "dark" },
] as const)(
  "supports guest touch and keyboard readiness with live seats at $width px in $mode",
  async ({ width, mode }) => {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: mode,
      hasTouch: true,
    });
    try {
      const calls = await mountLobby(page, { guest: true });
      const players = page.getByRole("region", { name: "Players" });
      const seats = players.getByRole("listitem");
      expect(await seats.count()).toBe(4);
      expect(
        await players.getByText("Open seat", { exact: true }).count(),
      ).toBe(2);
      expect(
        await players.getByRole("button", { name: /^Remove / }).count(),
      ).toBe(0);
      const edit = players.getByRole("button", {
        name: "Edit nickname",
        exact: true,
      });
      const editBox = await edit.boundingBox();
      expect(editBox!.height).toBeGreaterThanOrEqual(44);
      await edit.tap();
      expect(
        await page.getByRole("textbox", { name: "Nickname" }).inputValue(),
      ).toBe(nickname);
      await page.keyboard.press("Escape");
      expect(await edit.evaluate((el) => el === document.activeElement)).toBe(
        true,
      );
      const ready = players.getByRole("button", { name: "I’m ready!" });
      await ready.focus();
      await page.keyboard.press("Space");
      const unready = players.getByRole("button", { name: "✓ Ready" });
      await unready.waitFor();
      expect(await unready.getAttribute("aria-pressed")).toBe("true");
      expect(await players.getByRole("status").innerText()).toContain(
        "Waiting for the host",
      );
      expect(calls.readyWrites).toEqual([true]);
      await unready.tap();
      await ready.waitFor();
      expect(calls.readyWrites).toEqual([true, false]);
      await page.evaluate(() => {
        const clientId = localStorage.getItem("montoncito:clientId");
        window.dispatchEvent(
          new CustomEvent("test-room-event", {
            detail: {
              type: "ROOM_UPDATED",
              room: {
                id: "room-1",
                slug: "sample-room",
                ownerId: "host",
                status: "open",
                visibility: "private",
                maxPlayers: 3,
                gameConfig: { discardPiles: 2 },
                players: [
                  {
                    id: "host",
                    displayName: "Host friend",
                    isOwner: true,
                    isReady: false,
                  },
                  {
                    id: clientId,
                    displayName: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
                    isOwner: false,
                    isReady: true,
                  },
                  {
                    id: "new-friend",
                    displayName: "Joined friend",
                    isOwner: false,
                    isReady: false,
                  },
                ],
              },
            },
          }),
        );
      });
      await players.getByText("3/3 players").waitFor();
      expect(await seats.count()).toBe(3);
      await players.getByText("Joined friend", { exact: true }).waitFor();
      expect(await players.getByRole("status").innerText()).toContain(
        "other players",
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    } finally {
      await page.close();
    }
  },
);

it("keeps named removal confirmation inside a narrow viewport and restores keyboard focus after cancellation", async () => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 700 },
    colorScheme: "dark",
  });
  try {
    await mountLobby(page, { capacity: 2 });
    const remove = page.getByRole("button", { name: `Remove ${nickname}` });
    const box = await remove.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await remove.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Remove player?" });
    await dialog.waitFor();
    expect(await dialog.innerText()).toContain(nickname);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.keyboard.press("Escape");
    expect(await dialog.count()).toBe(0);
    expect(await remove.evaluate((el) => el === document.activeElement)).toBe(
      true,
    );
  } finally {
    await page.close();
  }
});

it.each([
  {
    source: "header",
    colorScheme: "light",
    surface: "rgb(255, 249, 230)",
    primary: "rgb(255, 173, 202)",
  },
  {
    source: "row",
    colorScheme: "dark",
    surface: "rgb(38, 20, 35)",
    primary: "rgb(255, 173, 202)",
  },
] as const)(
  "uses the $colorScheme Lobby theme and restores focus to the $source opener after dismissal",
  async ({ source, colorScheme, surface, primary }) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 800 },
      colorScheme,
    });
    page.setDefaultTimeout(3000);
    try {
      await mountLobby(page);
      const opener = page.getByRole("button", {
        name:
          source === "header" ? `Edit nickname: ${nickname}` : "Edit nickname",
        exact: true,
      });
      if (source === "row") {
        await opener.focus();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Shift+Tab");
        expect(
          await opener.evaluate((el) => getComputedStyle(el).outlineColor),
        ).toBe("rgb(34, 19, 27)");
      }
      for (const dismissal of [
        "Escape",
        "Cancel",
        "backdrop",
        "Close dialog",
      ]) {
        await opener.click();
        await page.mouse.move(2, 2);
        const dialog = page.getByRole("dialog", { name: "Edit nickname" });
        const input = dialog.getByRole("textbox", { name: "Nickname" });
        const close = dialog.getByRole("button", { name: "Close dialog" });
        const background = (element: Element) =>
          getComputedStyle(element).backgroundColor;
        expect(await dialog.evaluate(background)).toBe(surface);
        expect(await close.evaluate(background)).toBe(surface);
        expect(
          await dialog
            .getByRole("button", { name: "Save" })
            .evaluate(background),
        ).toBe(primary);
        expect(await input.inputValue()).toBe(nickname);
        expect(
          await input.evaluate((element) => element === document.activeElement),
        ).toBe(true);
        expect(
          await dialog.evaluate((element) => element.matches(":modal")),
        ).toBe(true);
        await input.press("Shift+Tab");
        expect(
          await close.evaluate((element) => element === document.activeElement),
        ).toBe(true);
        await page.keyboard.press("Tab");
        expect(
          await input.evaluate((element) => element === document.activeElement),
        ).toBe(true);
        await input.fill("Discard this draft");
        if (dismissal === "backdrop") await page.mouse.click(2, 2);
        else if (dismissal === "Escape") await input.press("Escape");
        else await dialog.getByRole("button", { name: dismissal }).click();
        expect(await dialog.count()).toBe(0);
        expect(
          await opener.evaluate(
            (element) => element === document.activeElement,
          ),
        ).toBe(true);
      }
    } finally {
      await page.close();
    }
  },
);

it("follows System changes and explicit Light/Dark choices, including an open dialog and keyboard focus", async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 800 },
    colorScheme: "light",
  });
  try {
    await mountLobby(page);
    const header = page.getByRole("banner");
    const background = () =>
      header.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await background()).toBe("rgb(255, 243, 204)");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect.poll(background).toBe("rgb(72, 36, 59)");
    const edit = header.getByRole("button", {
      name: `Edit nickname: ${nickname}`,
    });
    await edit.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Edit nickname" });
    expect(
      await dialog.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgb(38, 20, 35)");
    await page.emulateMedia({ colorScheme: "light" });
    await expect
      .poll(() => dialog.evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe("rgb(255, 249, 230)");
    await page.keyboard.press("Escape");
    const mode = header.getByRole("button", { name: "Toggle theme" });
    await mode.click();
    expect(
      await page
        .getByRole("option", { name: "System" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    await page.getByRole("option", { name: "Dark", exact: true }).click();
    await expect.poll(background).toBe("rgb(72, 36, 59)");
    await mode.click();
    await page.getByRole("option", { name: "Light", exact: true }).click();
    await expect.poll(background).toBe("rgb(255, 243, 204)");
    const back = header.getByRole("button", {
      name: "Return Home",
      exact: true,
    });
    await back.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    expect(await back.evaluate((el) => el.matches(":focus-visible"))).toBe(
      true,
    );
    expect(await back.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
      "solid",
    );
  } finally {
    await page.close();
  }
});

it.each(["Escape", "Cancel", "backdrop", "Close dialog"])(
  "contains admission focus and returns Home on %s without confirming the draft",
  async (dismissal) => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 640 },
    });
    page.setDefaultTimeout(3000);
    try {
      const calls = await mountLobby(page, { admission: true });
      const dialog = page.getByRole("dialog", { name: "Edit nickname" });
      const input = dialog.getByRole("textbox", { name: "Nickname" });
      expect(await dialog.innerText()).toContain("You have not joined");
      expect(await input.inputValue()).toBe("Luna");
      expect(
        await input.evaluate((element) => element === document.activeElement),
      ).toBe(true);
      expect(
        await dialog.evaluate((element) => element.matches(":modal")),
      ).toBe(true);
      await input.press("Shift+Tab");
      expect(
        await dialog
          .getByRole("button", { name: "Close dialog" })
          .evaluate((element) => element === document.activeElement),
      ).toBe(true);
      await page.keyboard.press("Tab");
      expect(
        await input.evaluate((element) => element === document.activeElement),
      ).toBe(true);
      // Native modal inertness prevents even programmatic focus on the header.
      await page
        .getByRole("button", { name: "Toggle theme" })
        .evaluate((element: HTMLElement) => element.focus());
      expect(
        await input.evaluate((element) => element === document.activeElement),
      ).toBe(true);
      expect(
        await page.getByRole("button", { name: /^Edit nickname/ }).count(),
      ).toBe(0);
      await input.fill(nickname);
      const box = await dialog.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
      expect(
        await dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      if (dismissal === "backdrop") await page.mouse.click(2, 2);
      else if (dismissal === "Escape") await input.press("Escape");
      else await dialog.getByRole("button", { name: dismissal }).click();
      await page.getByRole("button", { name: /Casual Game/ }).waitFor();
      expect(new URL(page.url()).pathname).toBe("/");
      expect(await dialog.count()).toBe(0);
      expect(calls.joins).toEqual([{}]);
      expect(calls.profileWrites).toEqual([]);
      await page
        .getByRole("button", { name: `Edit nickname: ${nickname}` })
        .waitFor();
    } finally {
      await page.close();
    }
  },
);

it("submits admission with Enter once and blocks Escape, backdrop and controls until rejection", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.setDefaultTimeout(3000);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    const calls = await mountLobby(page, {
      admission: true,
      onReplacement: async (route) => {
        await pending;
        await route.fulfill({
          status: 409,
          json: { code: "NICKNAME_CONFLICT" },
        });
      },
    });
    const dialog = page.getByRole("dialog", { name: "Edit nickname" });
    const input = dialog.getByRole("textbox", { name: "Nickname" });
    await input.fill("My draft");
    await input.press("Enter");
    await dialog.getByRole("button", { name: "Saving..." }).waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.mouse.click(2, 2);
    expect(await dialog.count()).toBe(1);
    expect(await input.isDisabled()).toBe(true);
    expect(
      await dialog.getByRole("button", { name: "Cancel" }).isDisabled(),
    ).toBe(true);
    expect(
      await dialog.getByRole("button", { name: "Close dialog" }).isDisabled(),
    ).toBe(true);
    expect(
      await dialog.getByRole("button", { name: "Shuffle" }).isDisabled(),
    ).toBe(true);
    release();
    await dialog.getByRole("alert").waitFor();
    expect(calls.joins).toHaveLength(2);
    expect(await input.inputValue()).toBe("My draft");
    expect(await dialog.innerText()).toContain(
      `Confirmed nickname: ${nickname}`,
    );
    expect(calls.profileWrites).toEqual([]);
    await input.press("Escape");
    await page.getByRole("button", { name: /Casual Game/ }).waitFor();
  } finally {
    release();
    await page.close();
  }
});
