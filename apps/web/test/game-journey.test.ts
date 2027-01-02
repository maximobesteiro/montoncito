// @vitest-environment node
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
  type Locator,
} from "playwright";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { build } from "vite";
import type { GameState } from "@mont/core-game";
import { getValidMoves } from "@/lib/game-actions";
import type { GuestProfile } from "@/lib/guest-profile";

type CasualDestination = {
  id: string;
  slug: string;
  ownerId: string;
  profile: GuestProfile;
};

let browser: Browser;
let server: {
  url: string;
  scenario: (scenario: "seeded" | "controlled" | "fallback") => void;
  close: () => Promise<void>;
  restart: () => Promise<void>;
};
let css: string;
let script: string;
let actionLog: ReturnType<typeof vi.spyOn>;
beforeAll(async () => {
  // Build dependencies as well so the real Nest app runs in a clean checkout.
  execFileSync(
    "pnpm",
    ["exec", "turbo", "run", "build", "--filter=server..."],
    { cwd: new URL("../../..", import.meta.url), stdio: "pipe" },
  );
  vi.stubEnv("WS_SECRET", "journey-test-secret");
  const require = createRequire(import.meta.url);
  server = await require("./journey-server.fixture.cjs").start();
  actionLog = vi.spyOn(console, "info").mockImplementation(() => {});
  const from = new URL("../app/globals.css", import.meta.url).pathname;
  css = (
    await postcss([tailwind({ base: process.cwd() })]).process(
      await readFile(from, "utf8"),
      { from },
    )
  ).css;
  const entry = new URL("./journey.browser.fixture.tsx", import.meta.url)
    .pathname;
  const bundle = await build({
    configFile: false,
    logLevel: "silent",
    define: {
      "process.env.NODE_ENV": '"production"',
      "process.env.NEXT_PUBLIC_SERVER_URL": JSON.stringify(server.url),
    },
    esbuild: { jsx: "automatic", jsxDev: false },
    resolve: { alias: { "@": process.cwd() } },
    plugins: [
      {
        name: "browser-router",
        enforce: "pre",
        resolveId(id) {
          if (id === "next/navigation") return entry;
          if (id === "next/link") return "\0journey-link";
        },
        load(id) {
          if (id === "\0journey-link")
            return 'import {createElement} from "react"; export default function Link({children,...props}) { return createElement("a",props,children); }';
        },
      },
    ],
    build: { write: false, lib: { entry, formats: ["iife"], name: "Journey" } },
  });
  const output = Array.isArray(bundle)
    ? bundle[0]!.output
    : "output" in bundle
      ? bundle.output
      : [];
  script = output
    .flatMap((item) => (item.type === "chunk" ? [item.code] : []))
    .join("\n");
  for (const item of output) {
    if (item.type === "asset" && item.fileName.endsWith(".css"))
      css += "\n" + item.source;
  }
  browser = await chromium.launch();
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await server?.close();
  actionLog?.mockRestore();
  vi.unstubAllEnvs();
});

async function client(width: number, name?: string) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    hasTouch: width < 1024,
    permissions: ["local-network-access"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  let snapshot: { state: GameState; seq: number } | undefined;
  page.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => {
      const text = String(payload);
      if (!text.startsWith("42/ws,")) return;
      const [, frame] = JSON.parse(text.slice(6));
      if (frame?.state) snapshot = frame;
    }),
  );
  await context.route("http://localhost:4173/**", (route) =>
    route.fulfill({ contentType: "text/html", body: '<div id="root"></div>' }),
  );
  await page.goto("http://localhost:4173/");
  const id = await page.evaluate(() => {
    const id = crypto.randomUUID();
    localStorage.setItem("montoncito:clientId", id);
    return id;
  });
  if (name) {
    const response = await page.request.patch(`${server.url}/profile`, {
      headers: { "x-client-id": id },
      data: { displayName: name },
    });
    expect(response.ok()).toBe(true);
  }
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: script });
  return {
    page,
    openPage: async (path = "/") => {
      const next = await context.newPage();
      next.setDefaultTimeout(5000);
      next.on("pageerror", (error) => errors.push(error.message));
      await next.goto(`http://localhost:4173${path}`);
      await next.addStyleTag({ content: css });
      await next.addScriptTag({ content: script });
      return next;
    },
    id,
    errors,
    snapshot: () => snapshot,
    close: () => context.close(),
  };
}

async function tap(page: Page, target: Locator) {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await target.tap();
  else await target.click();
}

async function delayProfileResponse(
  target: Page | BrowserContext,
  method: "POST" | "PATCH",
) {
  let release!: () => void;
  let captured!: () => void;
  const intercepted = new Promise<void>((resolve) => {
    captured = resolve;
  });
  const delivery = new Promise<void>((resolve) => {
    release = resolve;
  });
  let delayNext = true;
  await target.route(`${server.url}/profile`, async (route) => {
    if (route.request().method() !== method || !delayNext)
      return route.continue();
    delayNext = false;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    captured();
    await delivery;
    await route.fulfill({ response });
  });
  return { intercepted, release };
}

function blockNicknameStorageWrites() {
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (
      key.startsWith("montoncito:profile:") ||
      key.startsWith("montoncito:nickname:")
    )
      throw new DOMException("Full", "QuotaExceededError");
    return original.call(this, key, value);
  };
}

it.each([320, 1440])(
  "reviews Studio studies at %ipx",
  async (width) => {
    const touch = width === 320;
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: touch,
    });
    const open = (locator: Locator) =>
      touch ? locator.tap() : locator.click();
    const button = (name: string) => page.getByRole("button", { name });
    const preview = page.getByRole("region", { name: "Preview" });
    const variant = page.getByRole("combobox", { name: /Variant/ });
    const compare = page.getByRole("combobox", { name: "Compare with" });
    const fits = async () =>
      expect(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      ).toBe(true);
    page.setDefaultTimeout(4000);
    try {
      await page.route("http://localhost:4173/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<meta charset="utf-8"><style>${css}</style><div id="root"></div><script src="/journey.js"></script>`,
        }),
      );
      await page.route("**/journey.js", (route) =>
        route.fulfill({ contentType: "text/javascript", body: script }),
      );
      await page.route("**/joker.svg", (route) =>
        route.fulfill({ path: "public/joker.svg", contentType: "image/svg+xml" }),
      );
      await page.goto("http://localhost:4173/studio");
      const foundation = page.getByRole("link", { name: /Studio foundation/ });
      await foundation.waitFor();
      expect(await foundation.innerText()).toContain("Selected");
      expect(await page.getByRole("link").count()).toBe(6);
      expect(await page.getByText("Upcoming", { exact: true }).count()).toBe(3);
      await page.getByRole("link", { name: /Themes and surfaces Selected/ }).waitFor();
      await page.getByText("Shape and character", { exact: true }).waitFor();
      await page.getByRole("link", { name: /Board layout Selected/ }).waitFor();
      await page
        .getByRole("link", { name: /Game components Selected/ })
        .waitFor();
      await page.getByRole("link", { name: "Playground" }).waitFor();
      await fits();
      if (touch) await foundation.tap();
      else {
        await page.keyboard.press("Tab");
        expect(
          await foundation.evaluate((el) => el === document.activeElement),
        ).toBe(true);
        await page.keyboard.press("Enter");
      }
      await preview.getByText("Solid").waitFor();
      if (touch) await variant.selectOption("dots");
      else await page.keyboard.press("ArrowRight");
      await preview.getByText("Dots").waitFor();
      await compare.selectOption("stripes");
      const url = page.url();
      await page.reload();
      const left = await preview.getByText("Dots").boundingBox();
      const right = await preview.getByText("Stripes").boundingBox();
      expect(left!.x).toBeLessThan(right!.x);
      await fits();
      await open(button("Reset"));
      await preview.getByText("Solid").waitFor();
      expect(await compare.inputValue()).toBe("");
      await page.goBack();
      await preview.getByText("Stripes").waitFor();
      await page.goForward();
      await preview.getByText("Solid").waitFor();
      await page.goBack();
      await preview.getByText("Dots").waitFor();
      await open(button("Clean view"));
      await button("Show controls").waitFor();
      expect(await preview.boundingBox()).toMatchObject({
        x: 0,
        y: 0,
        width,
        height: 800,
      });
      if (touch) {
        await button("Show controls").waitFor({ state: "hidden" });
        await preview.tap();
        await button("Show controls").tap();
      } else await page.keyboard.press("Escape");
      await button("Clean view").waitFor();
      expect(
        await button("Clean view").evaluate(
          (el) => el === document.activeElement,
        ),
      ).toBe(true);
      expect(page.url()).toBe(url);
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            async writeText(text: string) {
              if (text !== location.href) throw new Error("Unexpected URL");
            },
          },
        }),
      );
      await open(button("Copy link"));
      await page.getByText("Link copied").waitFor();
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", { value: undefined }),
      );
      await open(button("Copy link"));
      const manual = page.getByRole("textbox", { name: /manually/ });
      expect(await manual.inputValue()).toBe(url);
      await manual.press("ArrowLeft");
      expect(await variant.inputValue()).toBe("dots");
      await open(page.getByRole("link", { name: "Back to Studio" }));
      await foundation.waitFor();
      await page.goto(
        "http://localhost:4173/studio/foundation?variant=old&compare=solid&clean=false",
      );
      await preview.getByText("Solid").waitFor();
      expect(await compare.inputValue()).toBe("");
      await open(page.getByRole("link", { name: "Back to Studio" }));
      await open(page.getByRole("link", { name: /Deck Selected/ }));
      const card = page.getByRole("combobox", { name: "Card" });
      const size = page.getByLabel("Proof size");
      const overlap = page.getByLabel("Hand overlap");
      const proof = preview.getByRole("group", { name: "Proof" });
      await proof.getByRole("img", { name: "Jack of clubs" }).waitFor();
      await card.selectOption("joker");
      await size.selectOption("opponent");
      await overlap.selectOption("none");
      await compare.selectOption("bold");
      await variant.selectOption("numeric");
      await page.reload();
      await preview.getByText("Numeric").waitFor();
      await preview.getByText("Bold French").waitFor();
      const jokers = proof.getByRole("img", { name: "Joker" });
      expect(await jokers.count()).toBe(2);
      for (const joker of await jokers.all())
        expect(await joker.boundingBox()).toMatchObject({
          width: 48,
          height: 64,
        });
      const hand = preview.getByRole("figure", { name: "Hand" }).first();
      const ten = hand.getByRole("img", { name: "Ten of diamonds" });
      const jack = hand.getByRole("img", { name: "Jack of clubs" });
      const spacing = async () =>
        (await jack.boundingBox())!.x - (await ten.boundingBox())!.x;
      expect(await ten.boundingBox()).toMatchObject({ width: 56, height: 80 });
      expect(await spacing()).toBeGreaterThanOrEqual(56);
      await fits();
      await overlap.selectOption("tight");
      expect(await spacing()).toBeLessThan(56);
      expect(await spacing()).toBeGreaterThanOrEqual(18);
      await open(button("Clean view"));
      await button("Show controls").waitFor();
      if (!touch) await page.keyboard.press("ArrowRight");
      expect(await jokers.count()).toBe(2);
      await open(button("Show controls"));
      await open(button("Reset"));
      expect(await variant.inputValue()).toBe("wild-wink");
      await open(preview.getByText("Full Card pack"));
      const pack = preview.getByRole("group", { name: "Full Card pack" });
      expect(await pack.getByRole("img").count()).toBe(55);
      expect(await pack.getByRole("img", { name: "Joker" }).count()).toBe(2);
      for (const name of ["Two of clubs", "Seven of diamonds", "Nine of spades", "King of hearts", "Card back"])
        await pack.getByRole("img", { name }).waitFor();
      await fits();
      expect(await compare.inputValue()).toBe("");
      expect(await size.inputValue()).toBe("large");
      expect(await card.inputValue()).toBe("J");
      expect(await overlap.inputValue()).toBe("tight");
      await variant.selectOption("blend");
      await compare.selectOption("wild");
      await card.selectOption("court");
      await page.reload();
      await preview.getByText("Wild Court").waitFor();
      for (const name of ["Jack of clubs", "Queen of hearts", "King of spades", "Joker"])
        expect(await proof.getByRole("img", { name }).count()).toBe(2);
      await fits();
      await card.selectOption("suits");
      await variant.selectOption("wild-line");
      for (const name of ["Ace of spades", "Three of hearts", "Eight of clubs", "Ten of diamonds"])
        expect(await proof.getByRole("img", { name }).count()).toBe(2);
      await fits();
      await compare.selectOption("wild-wink");
      for (const id of ["living", "stack", "monster", "misprint"]) {
        await variant.selectOption(id);
        expect(await proof.getByRole("img", { name: "Ten of diamonds" }).count()).toBe(2);
        await preview.getByText("Wink Court", { exact: true }).waitFor();
        await fits();
      }
      await variant.selectOption("wild-wink-line");
      const playground = page.getByRole("link", { name: "Open in Playground" });
      await open(playground);
      const deck = page.getByRole("combobox", { name: /Deck/ });
      expect(await deck.inputValue()).toBe("wild-wink-line");
      await open(page.getByRole("link", { name: "Back to Studio" }));
      await open(page.getByRole("link", { name: /Game components/ }));
      const component = page.getByRole("combobox", {
        name: "Component",
        exact: true,
      });
      const cards = page.getByRole("combobox", { name: "Cards", exact: true });
      const stock = preview.getByRole("figure", { name: /Stock pile/ }).first();
      const bounds = await stock.boundingBox();
      for (const n of [10, 3, 1, 20]) {
        await cards.selectOption(String(n));
        await stock.getByText(String(n), { exact: true }).waitFor();
        expect(await stock.boundingBox()).toEqual(bounds);
      }
      await compare.selectOption("progress");
      await fits();
      await component.selectOption("build");
      expect(await variant.inputValue()).toBe("pointer");
      await preview.getByText("As 7").waitFor();
      await preview.getByRole("figure", { name: /New Build pile/ }).waitFor();
      await page.getByLabel("Effective rank").selectOption("3");
      for (const style of ["caption", "tint", "number"]) {
        await compare.selectOption(style);
        expect(await preview.getByText("As 3", { exact: true }).count()).toBe(2);
        await fits();
      }
      await page.getByLabel("Top card").selectOption("natural");
      expect(await preview.getByText("As 3").count()).toBe(0);
      await compare.selectOption("");
      await page.getByLabel("Top card").selectOption("king");
      await page.getByLabel("Effective rank").selectOption("11");
      await preview.getByText("As 11").waitFor();
      await open(button("Play Q"));
      await preview.getByText(/Pile cleared/).waitFor();
      expect(await preview.getByRole("img").count()).toBe(0);
      await component.selectOption("discard");
      expect(await variant.inputValue()).toBe("direct");
      expect(await preview.getByText("Show all").count()).toBe(0);
      await variant.selectOption("cascade");
      expect(await preview.getByRole("img").count()).toBe(touch ? 6 : 9);
      const inspect = button("Show all");
      expect(await inspect.count()).toBe(touch ? 1 : 0);
      const view = page.getByRole("combobox", { name: "View" });
      await view.selectOption("six");
      const history = page.getByLabel("History");
      await history.selectOption("6");
      expect(await inspect.count()).toBe(0);
      await history.selectOption("9");
      const topCard = button("Four of hearts");
      const pileHeight = async () =>
        (await preview.getByRole("figure").boundingBox())!.height;
      const collapsed = await pileHeight();
      expect((await inspect.boundingBox())!.width).toBeGreaterThanOrEqual(44);
      expect((await inspect.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      if (touch) await inspect.tap();
      else await inspect.press("Enter");
      expect(await preview.getByRole("img").count()).toBe(9);
      const waitForMotion = () =>
        preview.evaluate(async (el) => {
          await Promise.all(
            el.getAnimations({ subtree: true }).map((a) => a.finished),
          );
        });
      await waitForMotion();
      expect(await pileHeight()).toBeGreaterThan(collapsed);
      expect(await preview.getByRole("button").count()).toBe(2);
      await open(button("Show less"));
      await waitForMotion();
      expect(await pileHeight()).toEqual(collapsed);
      await variant.selectOption("direct");
      const resting = await topCard.boundingBox();
      const covered = preview.getByRole("img", { name: "Five of spades" });
      const position = await covered.boundingBox();
      await open(topCard);
      const lifted = await topCard.boundingBox();
      expect(lifted!.y).toBeLessThan(resting!.y);
      expect(await covered.boundingBox()).toEqual(position);
      const hit = await inspect.boundingBox();
      expect(hit!.y + hit!.height).toBeLessThanOrEqual(lifted!.y);
      expect(await topCard.getAttribute("aria-pressed")).toBe("true");
      expect(await preview.getByRole("img").count()).toBe(6);
      await open(inspect);
      await waitForMotion();
      expect(await preview.getByRole("img").count()).toBe(9);
      expect(await topCard.getAttribute("aria-pressed")).toBe("true");
      await view.selectOption("rival");
      await history.selectOption("3");
      expect(await inspect.count()).toBe(0);
      await history.selectOption("6");
      expect((await inspect.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await open(inspect);
      expect(await preview.getByRole("img").count()).toBe(6);
      await page.getByLabel("History").selectOption("0");
      await preview.getByRole("img", { name: "Empty Discard pile" }).waitFor();
      await component.selectOption("opponent");
      await page
        .getByRole("combobox", { name: "Discard piles", exact: true })
        .selectOption("4");
      await preview.getByText("Valentina").waitFor();
      expect(await preview.getByText(/Hand/).count()).toBe(0);
      const rivalPile = preview.getByRole("figure", { name: /Discard pile 1/ });
      expect(await rivalPile.getByRole("img").count()).toBe(3);
      await open(rivalPile.getByRole("button"));
      expect(await rivalPile.getByRole("img").count()).toBe(6);
      await open(rivalPile.getByRole("button"));
      expect(await rivalPile.getByRole("img").count()).toBe(3);
      expect(
        await preview.getByRole("button", { name: /of clubs/ }).count(),
      ).toBe(0);
      await fits();
      await component.selectOption("hand");
      expect(await variant.inputValue()).toBe("arc");
      await variant.selectOption("fan");
      await page.getByLabel("Width").selectOption("tight");
      const first = button("Ten of diamonds");
      if (touch) await first.tap({ position: { x: 8, y: 12 } });
      else await first.press("Space");
      expect(await first.getAttribute("aria-pressed")).toBe("true");
      await cards.selectOption("0");
      await preview.getByText("Empty Hand").waitFor();
      await open(playground);
      const choice = (name: string) =>
        page.getByRole("combobox", { name, exact: true });
      expect(await choice("Hand").inputValue()).toBe("fan");
      await choice("Stock").selectOption("counter");
      await deck.selectOption("wild-wink-line");
      await open(button("Clean view"));
      await page.reload();
      await preview.getByText("As 9").waitFor();
      await fits();
      await open(button("Show controls"));
      expect(await choice("Stock").inputValue()).toBe("counter");
      expect(await deck.inputValue()).toBe("wild-wink-line");
      await open(button("Reset"));
      expect(await choice("Stock").inputValue()).toBe("physical");
      expect(await choice("Build").inputValue()).toBe("pointer");
      expect(await choice("Layout").inputValue()).toBe("compact");
      expect(await choice("Discard").inputValue()).toBe("direct");
      expect(await choice("Hand").inputValue()).toBe("arc");
      expect(await choice("Opponent").inputValue()).toBe("row");
      expect(await deck.inputValue()).toBe("wild-wink");
      await page.goto(
        "http://localhost:4173/studio/playground?variant=monster&stock=progress&hand=fan",
      );
      await page.getByText(/Unsupported choices/).waitFor();
      expect(await deck.inputValue()).toBe("wild-wink");
      expect(await choice("Hand").inputValue()).toBe("fan");
    } finally {
      await page.close();
    }
  },
  20_000,
);

it("keeps Studio surfaces legible across themes and follows System locally", async () => {
  const page = await browser.newPage({ hasTouch: true, colorScheme: "light" });
  page.setDefaultTimeout(3000);
  try {
    await page.route("http://localhost:4173/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<meta charset="utf-8"><style>${css}</style><div id="root"></div><script src="/journey.js"></script>`,
      }),
    );
    await page.route("**/journey.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: script }),
    );
    await page.goto(
      "http://localhost:4173/studio/themes?viewport=phone&scenario=dense&texture=dots",
    );
    const surface = (name: string) => page.getByRole("region", { name });
    const shared = surface("Shared Build piles");
    const own = surface("Your cards");
    const choose = (name: string, value: string) =>
      page.getByRole("combobox", { name, exact: true }).selectOption(value);
    const measure = (area: Locator) =>
      area.evaluate((el) => {
        const style = getComputedStyle(el);
        const ctx = document.createElement("canvas").getContext("2d")!;
        function luminance(rgb: string) {
          ctx.fillStyle = rgb;
          ctx.fillRect(0, 0, 1, 1);
          return [...ctx.getImageData(0, 0, 1, 1).data]
            .slice(0, 3)
            .reduce((total, c, i) => {
              const v = c / 255;
              return (
                total +
                [0.2126, 0.7152, 0.0722][i]! *
                  (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
              );
            }, 0);
        }
        const background = luminance(style.backgroundColor);
        const contrast = (color: string) => {
          const ink = luminance(color);
          return (
            (Math.max(ink, background) + 0.05) /
            (Math.min(ink, background) + 0.05)
          );
        };
        return {
          background,
          text: contrast(style.color),
          outline: contrast(style.outlineColor),
        };
      });
    await shared.waitFor();
    const original = await shared.boundingBox();
    for (const theme of ["bubblegum", "blue-raspberry", "mint-pop"]) {
      await choose("Theme", theme);
      for (const mode of ["light", "dark"]) {
        await choose("Mode", mode);
        for (const composition of [
          "candy",
          "paper",
          "soft",
          "ink",
          "minimal",
        ]) {
          await page
            .getByRole("combobox", { name: /Composition/ })
            .selectOption(composition);
          const table = await measure(shared);
          const player = await measure(own);
          expect(table.text).toBeGreaterThanOrEqual(4.5);
          expect(player.text).toBeGreaterThanOrEqual(4.5);
          expect(player.outline).toBeGreaterThanOrEqual(3);
          expect(table.background).not.toBe(player.background);
          expect(await shared.boundingBox()).toEqual(original);
        }
      }
    }
    await choose("Mode", "system");
    const light = await measure(own);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect
      .poll(async () => (await measure(own)).background)
      .toBeLessThan(light.background);
    await choose("Texture", "hatch");
    await choose("Placement", "mixed");
    await choose("Treatment", "printed");
    await choose("Density", "heavy");
    await choose("View", "gray");
    await choose("Deck", "wild-wink-line");
    await choose("State sample", "active");
    await page.getByText("Joker → New Build").waitFor();
    await choose("Compare treatment", "flat");
    const activeSlots = page
      .getByRole("figure", { name: /New Build pile/ })
      .getByText("+");
    await activeSlots.nth(1).waitFor();
    const colors = await activeSlots.evaluateAll((slots) =>
      slots.map((slot) => getComputedStyle(slot).backgroundColor),
    );
    expect(colors[0]).toBe(colors[1]);
    const printed = await shared.first().boundingBox();
    expect(printed?.width).toBe(original?.width);
    expect(printed?.height).toBe(original?.height);
    await choose("Compare treatment", "none");
    const joker = own.getByRole("button", { pressed: true });
    await joker.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    expect(await joker.evaluate((el) => el.matches(":focus-visible"))).toBe(
      true,
    );
    await page.getByRole("link", { name: "Open in Playground" }).tap();
    await page.getByRole("heading", { name: "Playground" }).waitFor();
    await page.reload();
    await page.getByText("Joker → New Build").waitFor();
    expect(
      await page.getByRole("combobox", { name: /Deck/ }).inputValue(),
    ).toBe("wild-wink-line");
    expect(await page.getByLabel("Texture").inputValue()).toBe("hatch");
    expect(await page.getByLabel("Placement").inputValue()).toBe("mixed");
    expect(await page.getByLabel("Treatment").inputValue()).toBe("printed");
    expect(await page.getByLabel("Density").inputValue()).toBe("heavy");
    await page.goto(
      "http://localhost:4173/studio/themes?variant=minimal&texture=dots&placement=builds&treatment=duotone&density=light&scenario=full&players=three&viewport=phone&clean=1",
    );
    const rival = page.getByRole("region", { name: "Opponent" }).first();
    const turn = page.getByRole("button", { name: /Next turn/ });
    await turn.tap();
    await page.getByText("Valentina’s turn").waitFor();
    const bounds = await rival.boundingBox();
    const hasTurnFrame = (area: Locator) =>
      area.evaluate((el) => {
        const style = getComputedStyle(el);
        return style.outlineStyle === "solid" && style.outlineWidth === "3px";
      });
    for (const surface of [
      "hairline",
      "tint",
      "corners",
      "cut",
      "edge",
      "combined",
    ]) {
      await page.keyboard.press("Shift+ArrowRight");
      await page.waitForURL(
        (url) => url.searchParams.get("surface") === surface,
      );
      expect(await rival.boundingBox()).toEqual(bounds);
      expect(await hasTurnFrame(rival)).toBe(true);
      expect(await hasTurnFrame(own)).toBe(false);
    }
    await turn.tap();
    await page.getByText("Nico’s turn").waitFor();
    expect(await hasTurnFrame(rival)).toBe(false);
    await page.keyboard.press("Escape");
    expect(await page.getByLabel("Player surface").inputValue()).toBe(
      "combined",
    );
    for (const route of ["themes", "playground"]) {
      await page.goto(`http://localhost:4173/studio/${route}`);
      const surfaceChoice = page.getByLabel("Player surface");
      expect(await surfaceChoice.inputValue()).toBe("hairline");
      await surfaceChoice.selectOption("plain");
      await page.getByRole("button", { name: "Reset" }).click();
      expect(await surfaceChoice.inputValue()).toBe("hairline");
      expect(
        await page.getByLabel(/Composition|Board surfaces/).inputValue(),
      ).toBe("minimal");
      for (const [name, value] of Object.entries({
        Theme: "bubblegum",
        Texture: "dots",
        Placement: "builds",
        Treatment: "duotone",
        Density: "light",
      })) {
        expect(
          await page.getByRole("combobox", { name, exact: true }).inputValue(),
        ).toBe(value);
      }
    }
  } finally {
    await page.close();
  }
}, 30_000);

it("compares Studio board layouts with the same cards and a single reachable board", async () => {
  const page = await browser.newPage({
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(3000);
  const board = page.getByRole("region", { name: "Game board" });
  const own = board.getByRole("region", { name: "Your cards" });
  const rivals = board.getByRole("group", { name: "Opponents" });
  const chat = page.getByRole("button", { name: "Chat", exact: true });
  const bounds = (locator: Locator) =>
    locator.evaluate((el) => {
      const { x, y, right, bottom, height } = el.getBoundingClientRect();
      return { x, y, right, bottom, height };
    });
  const visit = (query: string) =>
    page.goto(`http://localhost:4173/studio/layout?${query}`);
  try {
    await page.route("http://localhost:4173/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<meta charset="utf-8"><style>${css}</style><div id="root"></div><script src="/journey.js"></script>`,
      }),
    );
    await page.route("**/journey.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: script }),
    );
    for (const [width, height] of [
      [1440, 900],
      [1280, 640],
      [1024, 768],
      [1023, 768],
      [768, 1024],
      [320, 568],
      [667, 375],
    ] as const) {
      await page.setViewportSize({ width, height });
      await visit("variant=compact&scenario=names&clean=1");
      for (const variant of ["compact", "first", "table", "adaptive"]) {
        await page.waitForURL(
          (url) => url.searchParams.get("variant") === variant,
        );
        await board.waitFor();
        expect(
          await board.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        const area = await bounds(own);
        const first = await bounds(
          rivals.getByRole("region", { name: "Opponent" }).first(),
        );
        const toggle = await bounds(chat);
        if (variant === "table") expect(first.y).toBeLessThan(area.y);
        else if (width < 1024)
          expect(first.y).toBeGreaterThanOrEqual(area.bottom);
        else {
          expect(first.x).toBeGreaterThan(area.right);
          expect(toggle.y < first.y).toBe(variant === "compact");
        }
        if (width < 1024) expect(toggle.y).toBe((await bounds(board)).bottom);
        const hand = own.getByRole("group", { name: "Your Hand" });
        const before = await bounds(hand);
        if (variant === "compact" && width === 320) {
          const builds = board.getByRole("region", {
            name: "Shared Build piles",
          });
          const rows = await builds
            .getByRole("figure")
            .evaluateAll((piles) =>
              piles.map((pile) => pile.getBoundingClientRect().top),
            );
          expect(rows).toHaveLength(5);
          expect(new Set(rows).size).toBe(1);
          expect(before.bottom).toBeLessThanOrEqual(toggle.y);
        }
        const owner = await board.getByRole("status").innerText();
        await page.getByRole("button", { name: /Next turn/ }).press("Enter");
        expect(await bounds(hand)).toEqual(before);
        expect(await board.getByRole("status").innerText()).not.toBe(owner);
        await page.keyboard.press("ArrowRight");
      }
    }
    await visit("variant=compact&scenario=dense&clean=1");
    const last = board.getByRole("figure", { name: /New Build/ });
    expect(
      await board
        .getByRole("figure", { name: "Build pile", exact: true })
        .count(),
    ).toBe(24);
    await last.scrollIntoViewIfNeeded();
    expect((await bounds(last)).bottom).toBeLessThanOrEqual(
      (await bounds(chat)).y,
    );
    await chat.tap();
    await page.getByRole("dialog", { name: "Chat" }).waitFor();
    await page.keyboard.press("Escape");
    expect(await chat.evaluate((el) => el === document.activeElement)).toBe(
      true,
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const build of ["tab", "pointer"]) {
      await page.goto(
        `http://localhost:4173/studio/playground?build=${build}&layout=compact&viewport=phone&scenario=dense`,
      );
      const piles = board.getByRole("figure", {
        name: "Build pile",
        exact: true,
      });
      // Check the exposed edge beside the label, below the face of the card.
      const showsStack = (pile: Locator) =>
        pile.evaluate((figure) => {
          const face = figure.querySelector("svg")!.getBoundingClientRect();
          const edge = document.elementFromPoint(
            face.left + 1,
            face.bottom + 5,
          );
          return (
            edge !== figure &&
            figure.contains(edge) &&
            !edge?.closest("figcaption")
          );
        });
      expect(await showsStack(piles.nth(7))).toBe(false); // Ace
      expect(await showsStack(piles.nth(2))).toBe(true); // King as 10
      for (const index of [1, 2]) {
        const pile = piles.nth(index);
        const card = await bounds(pile.getByRole("img"));
        const label = await bounds(pile.getByText(/^As /));
        const next = await bounds(piles.nth(index + 5).getByRole("img"));
        expect(label.y).toBeGreaterThanOrEqual(card.bottom);
        expect(label.y - card.bottom).toBeLessThan(next.y - label.bottom);
        expect(label.x).toBeGreaterThanOrEqual(card.x);
        expect(label.right).toBeLessThanOrEqual(card.right);
      }
    }
    await visit(
      "variant=compact&scenario=histories&viewport=phone&players=three&piles=two",
    );
    const collapse = own.getByRole("button", { name: /Show less/ });
    await collapse.first().waitFor();
    expect(await collapse.count()).toBe(2);
    const expanded = await bounds(own);
    await collapse.first().tap();
    await collapse.first().tap();
    expect((await bounds(own)).height).toBeLessThan(expanded.height);
    await page.getByRole("link", { name: "Open in Playground" }).click();
    await page.reload();
    await collapse.first().waitFor();
    expect(await rivals.getByRole("region", { name: "Opponent" }).count()).toBe(
      2,
    );
    await visit("variant=compact&scenario=finish&clean=1");
    const nearWin = rivals.getByRole("figure", {
      name: "Stock pile, 1 card",
      exact: true,
    });
    const start = await bounds(nearWin);
    await chat.press("Enter");
    expect((await bounds(nearWin)).y).toBeLessThan(start.y);
  } finally {
    await page.close();
  }
}, 30_000);

it("Casual Game creates a public default Lobby, joins it live, recovers a ready member and retains host start", async () => {
  await server.restart();
  const host = await client(1440, "Casual host");
  const guest = await client(390, "Casual guest");
  try {
    await host.page.route(`${server.url}/rooms/casual`, async (route) => {
      const response = await route.fetch();
      const room = await response.json();
      await host.page.evaluate(
        (slug) =>
          localStorage.setItem(
            `montoncito:room:${slug}`,
            JSON.stringify({
              visibility: "private",
              maxPlayers: 4,
              discardPiles: 1,
            }),
          ),
        room.slug,
      );
      await route.fulfill({ response });
    });
    const studio = host.page.getByText(
      /Studio controls|Game room Studio|Back to Studio|Clean view/,
    );
    await host.page.getByRole("button", { name: /Casual Game/ }).waitFor();
    expect(await studio.count()).toBe(0);
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await host.page.waitForURL("**/room/**");
    await host.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Casual host", { exact: true })
      .waitFor();
    expect(await studio.count()).toBe(0);
    const rooms = await (await fetch(`${server.url}/rooms`)).json();
    expect(rooms.items).toHaveLength(1);
    expect(rooms.items[0]).toMatchObject({
      visibility: "public",
      maxPlayers: 2,
      gameConfig: { discardPiles: 3 },
      status: "open",
    });
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page.waitForURL(host.page.url());
    await host.page.getByText("Casual guest", { exact: true }).waitFor();
    await guest.page.getByRole("button", { name: "I’m ready!" }).click();
    await host.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Ready", { exact: true })
      .waitFor();
    const hostHome = await host.openPage();
    await hostHome.getByRole("button", { name: /Casual Game/ }).click();
    await hostHome.waitForURL(host.page.url());
    await hostHome.getByText("Casual guest", { exact: true }).waitFor();
    expect(
      (
        await (await fetch(`${server.url}/rooms/${rooms.items[0].id}`)).json()
      ).players.find((player: { id: string }) => player.id === guest.id)
        .isReady,
    ).toBe(true);
    const home = await guest.openPage();
    await home.getByRole("button", { name: /Casual Game/ }).click();
    await home.waitForURL(host.page.url());
    await home.getByRole("button", { name: "✓ Ready" }).waitFor();
    expect(
      await home
        .getByRole("button", { name: "✓ Ready" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await home
      .getByRole("button", { name: /^Edit nickname:/ })
      .click();
    const input = home.getByRole("textbox", { name: "Nickname", exact: true });
    await input.fill("Casual renamed");
    await input.press("Enter");
    await host.page.getByText("Casual renamed", { exact: true }).waitFor();
    await host.page.getByRole("button", { name: /Start game/i }).click();
    await host.page.waitForURL("**/game/**");
    await home.waitForURL(host.page.url());
    await host.page
      .getByText("Shared Build piles", { exact: true })
      .first()
      .waitFor();
    expect(await studio.count()).toBe(0);
    expect(host.errors).toEqual([]);
    expect(guest.errors).toEqual([]);
  } finally {
    await guest.close();
    await host.close();
  }
}, 30_000);

it("Casual handoff does not re-admit a guest kicked after the destination read", async () => {
  await server.restart();
  const host = await client(1440, "Host");
  const guest = await client(390, "Guest");
  let destination!: CasualDestination;
  const admissions: string[] = [];
  try {
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await host.page.waitForURL("**/room/**");
    await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
      const response = await route.fetch();
      destination = await response.json();
      await guest.page.route(
        `${server.url}/rooms/${destination.id}`,
        async (read) => {
          const snapshot = await read.fetch();
          const kicked = await host.page.request.post(
            `${server.url}/rooms/${destination.id}/kick/${guest.id}`,
            { headers: { "x-client-id": host.id } },
          );
          expect(kicked.ok()).toBe(true);
          await read.fulfill({ response: snapshot });
        },
      );
      await route.fulfill({ response });
    });
    guest.page.on("request", (request) => {
      if (request.url().endsWith("/join")) admissions.push(request.url());
    });
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page.getByText(/membership is no longer available/).waitFor();
    expect(admissions).toEqual([]);
    const room = await (
      await fetch(`${server.url}/rooms/${destination.id}`)
    ).json();
    expect(room.players.map((player: { id: string }) => player.id)).toEqual([
      host.id,
    ]);
    await guest.page.unroute(`${server.url}/rooms/${destination.id}`);
    await guest.page.unroute(`${server.url}/rooms/casual`);
    await guest.page.getByRole("button", { name: "Find another game" }).click();
    await guest.page.waitForURL("http://localhost:4173/");
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Guest", { exact: true })
      .waitFor();
  } finally {
    await guest.close();
    await host.close();
  }
}, 20_000);

it("Casual handoff reload reports a deleted destination without creating a replacement", async () => {
  await server.restart();
  const guest = await client(390, "Guest");
  let destination!: CasualDestination;
  let intercepted!: () => void;
  const bootRead = new Promise<void>((resolve) => {
    intercepted = resolve;
  });
  const creatingReads: string[] = [];
  try {
    await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
      const response = await route.fetch();
      destination = await response.json();
      await guest.page.route(
        `${server.url}/rooms/${destination.id}`,
        async (read) => {
          intercepted();
          await read.abort("failed");
        },
      );
      await route.fulfill({ response });
    });
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await bootRead;
    const deleted = await guest.page.request.post(
      `${server.url}/rooms/${destination.id}/leave`,
      {
        headers: { "x-client-id": guest.id },
      },
    );
    expect(deleted.ok()).toBe(true);
    await guest.page.unroute(`${server.url}/rooms/${destination.id}`);
    guest.page.on("request", (request) => {
      if (request.url().includes("/by-slug/"))
        creatingReads.push(request.url());
    });
    await guest.page.reload();
    await guest.page.addStyleTag({ content: css });
    await guest.page.addScriptTag({ content: script });
    await guest.page
      .getByText(/original game or membership is no longer available/)
      .waitFor();
    expect(creatingReads).toEqual([]);
    expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(0);
  } finally {
    await guest.close();
  }
}, 20_000);

it("Casual handoff reload preserves server settings through boot and later Lobby reloads", async () => {
  await server.restart();
  const host = await client(1440, "Host");
  let destination!: CasualDestination;
  let intercepted!: () => void;
  const bootRead = new Promise<void>((resolve) => {
    intercepted = resolve;
  });
  const mutations: string[] = [];
  try {
    await host.page.route(`${server.url}/rooms/casual`, async (route) => {
      const response = await route.fetch();
      destination = await response.json();
      const changed = await host.page.request.patch(
        `${server.url}/rooms/${destination.id}`,
        {
          headers: { "x-client-id": host.id },
          data: {
            visibility: "private",
            maxPlayers: 3,
            gameConfig: { discardPiles: 4 },
          },
        },
      );
      expect(changed.ok()).toBe(true);
      await host.page.evaluate(
        (slug) =>
          localStorage.setItem(
            `montoncito:room:${slug}`,
            JSON.stringify({
              visibility: "public",
              maxPlayers: 4,
              discardPiles: 1,
            }),
          ),
        destination.slug,
      );
      await host.page.route(
        `${server.url}/rooms/${destination.id}`,
        async (read) => {
          intercepted();
          await read.abort("failed");
        },
      );
      await route.fulfill({ response });
    });
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await bootRead;
    await host.page.unroute(`${server.url}/rooms/${destination.id}`);
    host.page.on("request", (request) => {
      if (
        request.url().includes("/by-slug/") ||
        request.url().endsWith("/join") ||
        request.method() === "PATCH"
      )
        mutations.push(request.url());
    });
    for (let reload = 0; reload < 2; reload++) {
      await host.page.reload();
      await host.page.addStyleTag({ content: css });
      await host.page.addScriptTag({ content: script });
      await host.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Host", { exact: true })
        .first()
        .waitFor();
      const current = await (
        await fetch(`${server.url}/rooms/${destination.id}`)
      ).json();
      expect(current).toMatchObject({
        id: destination.id,
        visibility: "private",
        maxPlayers: 3,
        gameConfig: { discardPiles: 4 },
      });
    }
    expect(mutations).toEqual([]);
    // A completed handoff permits a fresh operation on subsequent menu entry.
    await host.page.unroute(`${server.url}/rooms/casual`);
    await host.page.locator('[title="Exit room"]').click();
    await host.page.waitForURL("http://localhost:4173/");
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await host.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Host", { exact: true })
      .first()
      .waitFor();
    const rooms = await (await fetch(`${server.url}/rooms`)).json();
    expect(rooms.items).toHaveLength(1);
    expect(rooms.items[0].id).not.toBe(destination.id);
  } finally {
    await host.close();
  }
}, 20_000);

it.each(["session read", "identity read", "malformed destination"])(
  "Lobby entry fails closed and recovers after a %s failure",
  async (failure) => {
    await server.restart();
    const guest = await client(390, "Guest");
    const slug = "storage-failure";
    const admissions: string[] = [];
    try {
      await guest.page.goto(`http://localhost:4173/room/${slug}`);
      await guest.page.evaluate(
        ({ failure, id }) => {
          if (failure === "malformed destination") {
            sessionStorage.setItem(`montoncito:casual-destination:${id}`, "{");
            return;
          }
          const original = Storage.prototype.getItem;
          Storage.prototype.getItem = function (key) {
            if (
              (failure === "session read" && this === sessionStorage) ||
              (failure === "identity read" && key === "montoncito:clientId")
            )
              throw new DOMException("Blocked", "SecurityError");
            return original.call(this, key);
          };
          Object.assign(window, {
            restoreStorageReads: () => {
              Storage.prototype.getItem = original;
            },
          });
        },
        { failure, id: guest.id },
      );
      guest.page.on("request", (request) => {
        if (
          request.url().includes("/by-slug/") ||
          request.url().endsWith("/join")
        )
          admissions.push(request.url());
      });
      await guest.page.addStyleTag({ content: css });
      await guest.page.addScriptTag({ content: script });
      await guest.page
        .getByText(/Couldn't read your stored game entry/)
        .waitFor();
      expect(admissions).toEqual([]);
      expect(guest.errors).toEqual([]);
      expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(0);
      await guest.page.evaluate((id) => {
        (
          window as Window & { restoreStorageReads?: () => void }
        ).restoreStorageReads?.();
        sessionStorage.removeItem(`montoncito:casual-destination:${id}`);
      }, guest.id);
      await guest.page.getByRole("button", { name: "Retry entry" }).click();
      await guest.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Guest", { exact: true })
        .waitFor();
      expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(1);
    } finally {
      await guest.close();
    }
  },
  20_000,
);

it.each(["host", "guest"])(
  "A non-Casual %s reopens a started match through its Lobby URL without admission",
  async (member) => {
    await server.restart();
    const host = await client(1440, "Host");
    const guest = await client(390, "Guest");
    const outsider = await client(390, "Outsider");
    try {
      const created = await host.page.request.post(`${server.url}/rooms`, {
        headers: { "x-client-id": host.id },
      });
      const room = await created.json();
      expect(created.ok()).toBe(true);
      expect(
        (
          await guest.page.request.post(`${server.url}/rooms/${room.id}/join`, {
            headers: { "x-client-id": guest.id },
          })
        ).ok(),
      ).toBe(true);
      expect(
        (
          await guest.page.request.post(
            `${server.url}/rooms/${room.id}/ready`,
            {
              headers: { "x-client-id": guest.id },
              data: { ready: true },
            },
          )
        ).ok(),
      ).toBe(true);
      expect(
        (
          await host.page.request.post(`${server.url}/rooms/${room.id}/start`, {
            headers: { "x-client-id": host.id },
          })
        ).ok(),
      ).toBe(true);
      const returning = member === "host" ? host : guest;
      const admissions: string[] = [];
      returning.page.on("request", (request) => {
        if (request.url().endsWith("/join")) admissions.push(request.url());
      });
      await returning.page.goto(`http://localhost:4173/room/${room.slug}`);
      await returning.page.addStyleTag({ content: css });
      await returning.page.addScriptTag({ content: script });
      await returning.page.waitForURL(`**/game/${room.id}`);
      await returning.page
        .getByRole("region", { name: "Game board" })
        .waitFor();
      expect(admissions).toEqual([]);
      const denied = await outsider.openPage(`/room/${room.slug}`);
      await denied.getByText(/Room is not open for joining/).waitFor();
      expect(denied.url()).toContain(`/room/${room.slug}`);
      const current = await (
        await fetch(`${server.url}/rooms/${room.id}`)
      ).json();
      expect(
        current.players.map((player: { id: string }) => player.id),
      ).toEqual([host.id, guest.id]);
    } finally {
      await outsider.close();
      await guest.close();
      await host.close();
    }
  },
  20_000,
);

it("Casual handoff synchronizes after connecting when the host starts during delivery of the boot read", async () => {
  await server.restart();
  const host = await client(1440, "Host");
  const guest = await client(390, "Guest");
  let destination!: CasualDestination;
  let connected = false;
  const readsAfterConnection: boolean[] = [];
  const admissions: string[] = [];
  try {
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await host.page.waitForURL("**/room/**");
    guest.page.on("websocket", (socket) =>
      socket.on("framereceived", ({ payload }) => {
        if (String(payload).startsWith("40/ws,")) connected = true;
      }),
    );
    guest.page.on("request", (request) => {
      if (
        request.url() === `${server.url}/rooms/${destination?.id}` &&
        request.method() === "GET"
      )
        readsAfterConnection.push(connected);
      if (request.url().endsWith("/join")) admissions.push(request.url());
    });
    await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
      const response = await route.fetch();
      destination = await response.json();
      let firstRead = true;
      await guest.page.route(
        `${server.url}/rooms/${destination.id}`,
        async (read) => {
          if (!firstRead) return read.continue();
          firstRead = false;
          const snapshot = await read.fetch();
          expect((await snapshot.json()).status).toBe("open");
          expect(
            (
              await guest.page.request.post(
                `${server.url}/rooms/${destination.id}/ready`,
                {
                  headers: { "x-client-id": guest.id },
                  data: { ready: true },
                },
              )
            ).ok(),
          ).toBe(true);
          expect(
            (
              await host.page.request.post(
                `${server.url}/rooms/${destination.id}/start`,
                {
                  headers: { "x-client-id": host.id },
                },
              )
            ).ok(),
          ).toBe(true);
          await read.fulfill({ response: snapshot });
        },
      );
      await route.fulfill({ response });
    });
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await vi.waitFor(() => expect(destination).toBeDefined());
    await guest.page.waitForURL(`**/game/${destination.id}`);
    await guest.page.getByRole("region", { name: "Game board" }).waitFor();
    expect(admissions).toEqual([]);
    expect(readsAfterConnection).toEqual([false, true]);
    const current = await (
      await fetch(`${server.url}/rooms/${destination.id}`)
    ).json();
    expect(current).toMatchObject({
      id: destination.id,
      status: "in_progress",
    });
    expect(current.players.map((player: { id: string }) => player.id)).toEqual([
      host.id,
      guest.id,
    ]);
  } finally {
    await guest.close();
    await host.close();
  }
}, 20_000);

it("Casual Game admits a conflicting nickname immediately, persists its canonical profile across tabs, and allows Lobby editing", async () => {
  await server.restart();
  const host = await client(1440, "alex");
  const guest = await client(390, "Alex");
  let accepted = false;
  let release!: () => void;
  const delivery = new Promise<void>((resolve) => {
    release = resolve;
  });
  await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
    const response = await route.fetch();
    accepted = true;
    await route.fulfill({ response });
  });
  await guest.page.route(`${server.url}/profile`, async (route) => {
    if (accepted && route.request().method() === "POST") await delivery;
    await route.continue();
  });
  try {
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const home = await guest.openPage();
    await home.getByText("Alex", { exact: true }).waitFor();
    const response = guest.page.waitForResponse(`${server.url}/rooms/casual`);
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    const canonical = (await (await response).json()).profile;
    await guest.page.waitForURL(host.page.url());
    await home.getByText("Alex_2", { exact: true }).waitFor();
    release();
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Alex_2", { exact: true })
      .waitFor();
    expect(
      await guest.page
        .getByRole("textbox", { name: "Nickname", exact: true })
        .count(),
    ).toBe(0);
    await host.page.getByText("Alex_2", { exact: true }).waitFor();
    await home.getByText("Alex_2", { exact: true }).waitFor();
    expect(
      await guest.page.evaluate(
        (id) => JSON.parse(localStorage.getItem(`montoncito:profile:${id}`)!),
        guest.id,
      ),
    ).toEqual(canonical);
    expect(
      await guest.page.evaluate(
        (id) => localStorage.getItem(`montoncito:nickname:${id}`),
        guest.id,
      ),
    ).toBe("Alex_2");
    await guest.page
      .getByRole("button", { name: /^Edit nickname:/ })
      .click();
    const input = guest.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await input.fill("  After entry  ");
    await input.press("Enter");
    await host.page.getByText("After entry", { exact: true }).waitFor();
    await home.getByText("After entry", { exact: true }).waitFor();
    await home.close();
    const reopened = await guest.openPage();
    await reopened.getByText("After entry", { exact: true }).waitFor();
    expect(host.errors).toEqual([]);
    expect(guest.errors).toEqual([]);
  } finally {
    release();
    await guest.close();
    await host.close();
  }
}, 20_000);

it.each(["revision", "generation"] as const)(
  "ignores a delayed Casual Game profile from an older %s",
  async (ordering) => {
    await server.restart();
    const host = await client(1440, "Alex");
    const guest = await client(390, "alex");
    let captured!: () => void;
    let release!: () => void;
    const accepted = new Promise<void>((resolve) => {
      captured = resolve;
    });
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
      const response = await route.fetch();
      expect((await response.json()).profile.displayName).toBe("alex_2");
      captured();
      await delivery;
      await route.fulfill({ response });
    });
    try {
      await host.page.getByRole("button", { name: /Casual Game/ }).click();
      await host.page.waitForURL("**/room/**");
      await guest.page.getByRole("button", { name: /Casual Game/ }).click();
      await accepted;
      if (ordering === "generation") await server.restart();
      const save = await guest.page.request.patch(`${server.url}/profile`, {
        headers: { "x-client-id": guest.id },
        data: { displayName: "Newer confirmation" },
      });
      expect(save.ok()).toBe(true);
      const home = await guest.openPage();
      await home.getByText("Newer confirmation", { exact: true }).waitFor();
      const latest = await guest.page.evaluate(
        (id) => JSON.parse(localStorage.getItem(`montoncito:profile:${id}`)!),
        guest.id,
      );
      release();
      await guest.page.waitForURL("**/room/**");
      if (ordering === "revision") {
        await guest.page
          .getByRole("list", { name: "Player seats" })
          .getByText("Newer confirmation", { exact: true })
          .waitFor();
      } else {
        await guest.page
          .getByRole("button", { name: "Find another game" })
          .waitFor();
      }
      expect(
        await guest.page.evaluate(
          (id) => JSON.parse(localStorage.getItem(`montoncito:profile:${id}`)!),
          guest.id,
        ),
      ).toEqual(latest);
      expect(
        await home.getByText("Newer confirmation", { exact: true }).isVisible(),
      ).toBe(true);
    } finally {
      release();
      await guest.close();
      await host.close();
    }
  },
  20_000,
);

it.each(["ordinary", "fallback", "conflicting"])(
  "Casual Game replays lost %s entry after reload without another seat, Lobby or rename",
  async (kind) => {
    await server.restart();
    const host = await client(1440, kind === "conflicting" ? "Alex" : "Host");
    const guest = await client(390, kind === "conflicting" ? "alex" : "Guest");
    const attempts: { operationId: string }[] = [];
    let destination!: CasualDestination;
    try {
      if (kind !== "fallback") {
        await host.page.getByRole("button", { name: /Casual Game/ }).click();
        await host.page.waitForURL("**/room/**");
      }
      await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
        attempts.push(route.request().postDataJSON());
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        destination = await response.json();
        await route.abort("failed");
      });
      await guest.page.getByRole("button", { name: /Casual Game/ }).click();
      await guest.page
        .getByRole("alert")
        .getByText(/Couldn't find a game/)
        .waitFor();
      const changed = await guest.page.request.patch(
        `${server.url}/rooms/${destination.id}`,
        {
          headers: { "x-client-id": destination.ownerId },
          data: { visibility: "private" },
        },
      );
      expect(changed.ok()).toBe(true);
      await guest.page.unroute(`${server.url}/rooms/casual`);
      await guest.page.reload();
      await guest.page.addStyleTag({ content: css });
      await guest.page.addScriptTag({ content: script });
      await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
        attempts.push(route.request().postDataJSON());
        await route.continue();
      });
      await guest.page.getByRole("button", { name: /Casual Game/ }).click();
      await guest.page.waitForURL(`**/room/${destination.slug}`);
      await guest.page
        .getByRole("list", { name: "Player seats" })
        .getByText(destination.profile.displayName, { exact: true })
        .waitFor();
      expect(attempts[0]!.operationId).toMatch(/^[a-f0-9-]{36}$/);
      expect(attempts[1]!.operationId).toBe(attempts[0]!.operationId);
      const room = await (
        await fetch(`${server.url}/rooms/${destination.id}`)
      ).json();
      expect(
        room.players.filter((player: { id: string }) => player.id === guest.id),
      ).toHaveLength(1);
      expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(0);
      const profile = await (
        await fetch(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        })
      ).json();
      expect(profile.revision).toBe(destination.profile.revision);
      expect(
        await guest.page.evaluate(
          (id) => localStorage.getItem(`montoncito:nickname:${id}`),
          guest.id,
        ),
      ).toBe(destination.profile.displayName);
    } finally {
      await guest.close();
      await host.close();
    }
  },
  20_000,
);

it("Casual Game reaches the original Game room if the host starts before lost-response recovery", async () => {
  await server.restart();
  const host = await client(1440, "Host");
  const guest = await client(390, "Guest");
  let destination!: CasualDestination;
  try {
    await host.page.getByRole("button", { name: /Casual Game/ }).click();
    await host.page.waitForURL("**/room/**");
    await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
      destination = await (await route.fetch()).json();
      await route.abort("failed");
    });
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page.getByRole("alert").waitFor();
    expect(
      (
        await guest.page.request.post(
          `${server.url}/rooms/${destination.id}/ready`,
          { headers: { "x-client-id": guest.id }, data: { ready: true } },
        )
      ).ok(),
    ).toBe(true);
    await host.page.getByRole("button", { name: "Start Game" }).click();
    await host.page.waitForURL(`**/game/${destination.id}`);
    await guest.page.unroute(`${server.url}/rooms/casual`);
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page.waitForURL(`**/game/${destination.id}`);
    await vi.waitFor(() =>
      expect(guest.snapshot()?.state.byId[guest.id]?.name).toBe("Guest"),
    );
    expect(Object.keys(guest.snapshot()!.state.byId)).toHaveLength(2);
    expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(0);
  } finally {
    await guest.close();
    await host.close();
  }
}, 20_000);

it.each(["deleted", "departed", "restarted"])(
  "Casual Game explains an uncertain %s destination and requires explicit fresh entry",
  async (failure) => {
    await server.restart();
    const host = await client(1440, "Host");
    const guest = await client(390, "Remembered guest");
    let destination!: CasualDestination;
    let operationId!: string;
    try {
      if (failure === "departed") {
        await host.page.getByRole("button", { name: /Casual Game/ }).click();
        await host.page.waitForURL("**/room/**");
      }
      await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
        operationId = route.request().postDataJSON().operationId;
        destination = await (await route.fetch()).json();
        await route.abort("failed");
      });
      await guest.page.getByRole("button", { name: /Casual Game/ }).click();
      await guest.page.getByRole("alert").waitFor();
      await guest.page.unroute(`${server.url}/rooms/casual`);
      if (failure === "restarted") await server.restart();
      else
        expect(
          (
            await guest.page.request.post(
              `${server.url}/rooms/${destination.id}/leave`,
              { headers: { "x-client-id": guest.id } },
            )
          ).ok(),
        ).toBe(true);
      await guest.page.getByRole("button", { name: /Casual Game/ }).click();
      await guest.page
        .getByRole("alert")
        .getByText(/original game or membership is no longer available/)
        .waitFor();
      expect(new URL(guest.page.url()).pathname).toBe("/");
      expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(
        failure === "departed" ? 1 : 0,
      );
      await guest.page.getByText("Remembered guest", { exact: true }).waitFor();
      let freshId!: string;
      await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
        freshId = route.request().postDataJSON().operationId;
        await route.continue();
      });
      await guest.page
        .getByRole("button", { name: "Find another game" })
        .click();
      await guest.page.waitForURL("**/room/**");
      await guest.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Remembered guest", { exact: true })
        .waitFor();
      expect(freshId).not.toBe(operationId);
      expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(1);
    } finally {
      await guest.close();
      await host.close();
    }
  },
  20_000,
);

it("Casual Game prevents duplicate requests while pending and allows retry after a visible failure", async () => {
  await server.restart();
  const guest = await client(1440, "Pending guest");
  let release!: () => void;
  const delivery = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
    requests++;
    await delivery;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ message: "Unavailable" }),
    });
  });
  try {
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    const pending = guest.page.getByRole("button", { name: /Finding a game/ });
    await pending.waitFor();
    expect(await pending.isDisabled()).toBe(true);
    expect(
      await guest.page
        .getByRole("button", { name: /Create a Game/ })
        .isDisabled(),
    ).toBe(true);
    release();
    await guest.page
      .getByRole("alert")
      .getByText(/Couldn't find a game/)
      .waitFor();
    expect(requests).toBe(1);
    expect(new URL(guest.page.url()).pathname).toBe("/");
    await guest.page.unroute(`${server.url}/rooms/casual`);
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page.waitForURL("**/room/**");
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Pending guest", { exact: true })
      .waitFor();
  } finally {
    release();
    await guest.close();
  }
}, 20_000);

it("Casual Game restores the confirmed nickname when the server restarts between initialization and entry", async () => {
  await server.restart();
  const guest = await client(390, "Remembered casual");
  let restart = true;
  await guest.page.route(`${server.url}/rooms/casual`, async (route) => {
    if (restart) {
      restart = false;
      await server.restart();
    }
    await route.continue();
  });
  try {
    await guest.page.getByRole("button", { name: /Casual Game/ }).click();
    await guest.page.waitForURL("**/room/**");
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Remembered casual", { exact: true })
      .waitFor();
    const profile = await (
      await fetch(`${server.url}/profile`, {
        headers: { "x-client-id": guest.id },
      })
    ).json();
    expect(profile.displayName).toBe("Remembered casual");
    expect(
      await guest.page.evaluate(
        (id) => JSON.parse(localStorage.getItem(`montoncito:profile:${id}`)!),
        guest.id,
      ),
    ).toMatchObject({
      generation: profile.generation,
      displayName: "Remembered casual",
    });
    expect((await (await fetch(`${server.url}/rooms`)).json()).total).toBe(1);
  } finally {
    await guest.close();
  }
}, 20_000);

it("initializes a playful profile and validates canonical nickname saves through REST", async () => {
  const headers = { "x-client-id": crypto.randomUUID() };
  const initial = await fetch(`${server.url}/profile`, { headers });
  expect(initial.status).toBe(200);
  const profile = await initial.json();
  expect(profile.displayName).toMatch(/^[A-Za-z]{3,8}$/);
  const save = (displayName: string) =>
    fetch(`${server.url}/profile`, {
      method: "PATCH",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
  const saved = await save("  小 Moki!  ");
  expect(saved.status).toBe(200);
  expect(await saved.json()).toMatchObject({
    clientId: headers["x-client-id"],
    displayName: "小 Moki!",
  });
  expect((await save("   ")).status).toBe(400);
  expect((await save("x".repeat(33))).status).toBe(400);
  expect(
    await (await fetch(`${server.url}/profile`, { headers })).json(),
  ).toMatchObject({ displayName: "小 Moki!" });
  const initialized = await fetch(`${server.url}/profile`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ displayName: "Older cached name" }),
  });
  expect(await initialized.json()).toMatchObject({ displayName: "小 Moki!" });
  expect((await save("x".repeat(32))).status).toBe(200);
});

it("rejects stale nickname writes and preserves a newer profile during restoration", async () => {
  const headers = {
    "x-client-id": crypto.randomUUID(),
    "content-type": "application/json",
  };
  const initialize = (displayName: string) =>
    fetch(`${server.url}/profile`, {
      method: "POST",
      headers,
      body: JSON.stringify({ displayName }),
    }).then((response) => response.json());
  const [first, second] = await Promise.all([
    initialize("Remembered"),
    initialize("Older cache"),
  ]);
  expect(second).toMatchObject({
    displayName: first.displayName,
    generation: first.generation,
    revision: first.revision,
  });
  const save = (displayName: string, base: typeof first) =>
    fetch(`${server.url}/profile`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        displayName,
        base: { generation: base.generation, revision: base.revision },
      }),
    });
  expect((await save("Latest", first)).status).toBe(200);
  const stale = await save("Stale draft", second);
  expect(stale.status).toBe(409);
  expect(await stale.json()).toMatchObject({ code: "STALE_PROFILE" });
  expect(await initialize("Remembered")).toMatchObject({
    displayName: "Latest",
    revision: first.revision + 1,
  });
  const latest = await initialize("Older cache");
  const contenders = await Promise.all([
    save("First contender", latest),
    save("Second contender", latest),
  ]);
  expect(contenders.map((response) => response.status).sort()).toEqual([
    200, 409,
  ]);
  const winner = await contenders
    .find((response) => response.status === 200)!
    .json();
  expect(await initialize("Remembered")).toMatchObject({
    displayName: winner.displayName,
    revision: latest.revision + 1,
  });

  const hostHeaders = {
    "x-client-id": crypto.randomUUID(),
    "content-type": "application/json",
  };
  const room = await (
    await fetch(`${server.url}/rooms`, {
      method: "POST",
      headers: hostHeaders,
      body: "{}",
    })
  ).json();
  const admission = await fetch(`${server.url}/rooms/${room.id}/join`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      displayName: "Stale admission",
      base: { generation: first.generation, revision: first.revision },
    }),
  });
  expect(admission.status).toBe(409);
  expect(await admission.json()).toMatchObject({ code: "STALE_PROFILE" });
  const unchanged = await (
    await fetch(`${server.url}/rooms/${room.id}`, { headers: hostHeaders })
  ).json();
  expect(
    unchanged.players.map((player: { id: string }) => player.id),
  ).not.toContain(headers["x-client-id"]);
});

it("synchronizes confirmed names across tabs without saving another tab's draft", async () => {
  const guest = await client(1440);
  try {
    await guest.page.getByRole("button", { name: /^Edit nickname:/ }).waitFor();
    const other = await guest.openPage();
    await other.getByRole("button", { name: /^Edit nickname:/ }).waitFor();
    await other.getByRole("button", { name: "Edit nickname" }).click();
    const draft = other.getByRole("textbox", { name: "Nickname", exact: true });
    await draft.fill("Unsaved in second tab");
    await guest.page.getByRole("button", { name: "Edit nickname" }).click();
    await guest.page
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Latest across tabs");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await other.getByText("Latest across tabs", { exact: true }).waitFor();
    expect(await draft.inputValue()).toBe("Unsaved in second tab");
    await draft.press("Enter");
    await other
      .getByRole("alert")
      .getByText(/nickname changed/)
      .waitFor();
    expect(await draft.inputValue()).toBe("Unsaved in second tab");
    expect(
      await (
        await other.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        })
      ).json(),
    ).toMatchObject({ displayName: "Latest across tabs" });
    await guest.page.close();
    await other.close();
    const reopened = await guest.openPage();
    await reopened.getByText("Latest across tabs", { exact: true }).waitFor();
  } finally {
    await guest.close();
  }
});

it("restores the latest preference after server restart before simultaneous tab entry", async () => {
  const guest = await client(1440);
  try {
    await guest.page.getByRole("button", { name: /^Edit nickname:/ }).waitFor();
    await guest.page.getByRole("button", { name: "Edit nickname" }).click();
    await guest.page
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Remember after restart");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await guest.page
      .getByText("Remember after restart", { exact: true })
      .waitFor();
    const before = await (
      await guest.page.request.get(`${server.url}/profile`, {
        headers: { "x-client-id": guest.id },
      })
    ).json();
    await guest.page.close();
    await server.restart();
    const [first, second] = await Promise.all([
      guest.openPage(),
      guest.openPage(),
    ]);
    for (const page of [first, second])
      await page.getByText("Remember after restart", { exact: true }).waitFor();
    const after = await (
      await first.request.get(`${server.url}/profile`, {
        headers: { "x-client-id": guest.id },
      })
    ).json();
    expect(after.generation).not.toBe(before.generation);
    expect(after.revision).toBe(0);
    const stale = await first.request.patch(`${server.url}/profile`, {
      headers: { "x-client-id": guest.id },
      data: {
        displayName: "Old generation",
        base: { generation: before.generation, revision: before.revision },
      },
    });
    expect(stale.status()).toBe(409);
    await first.getByRole("button", { name: /Create a Game/ }).click();
    await first.getByRole("heading", { name: "Lobby", exact: true }).waitFor();
    await first
      .getByRole("list", { name: "Player seats" })
      .getByText("Remember after restart", { exact: true })
      .waitFor();
    const room = await (
      await first.request.get(
        `${server.url}/rooms/by-slug/${new URL(first.url()).pathname.split("/").pop()}`,
        { headers: { "x-client-id": guest.id } },
      )
    ).json();
    expect(room.players).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: guest.id,
          displayName: "Remember after restart",
        }),
      ]),
    );
  } finally {
    await guest.close();
  }
}, 15000);

it("keeps the remembered nickname recoverable when restoration fails after restart", async () => {
  const guest = await client(1440, "Retained on failure");
  try {
    await guest.page
      .getByText("Retained on failure", { exact: true })
      .waitFor();
    await guest.page.close();
    await server.restart();
    await guest.page
      .context()
      .route(`${server.url}/profile`, (route) => route.abort("failed"));
    const reopened = await guest.openPage();
    await reopened.getByRole("button", { name: "Retry nickname" }).waitFor();
    await guest.page.context().unroute(`${server.url}/profile`);
    await reopened.getByRole("button", { name: "Retry nickname" }).click();
    await reopened
      .getByRole("button", {
        name: "Edit nickname: Retained on failure",
        exact: true,
      })
      .waitFor();
    await reopened.getByRole("button", { name: /Create a Game/ }).click();
    await reopened
      .getByRole("list", { name: "Player seats" })
      .getByText("Retained on failure", { exact: true })
      .waitFor();
    expect(
      await (
        await reopened.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        })
      ).json(),
    ).toMatchObject({ displayName: "Retained on failure" });
  } finally {
    await guest.close();
  }
}, 15000);

it("keeps a new-generation confirmation when a reopened tab cannot update old stored data", async () => {
  const guest = await client(1440, "Old stored name");
  try {
    await guest.page.getByText("Old stored name", { exact: true }).waitFor();
    await guest.page.close();
    await server.restart();
    await guest.page.context().addInitScript(blockNicknameStorageWrites);
    const reopened = await guest.openPage();
    await reopened.getByText("Old stored name", { exact: true }).waitFor();
    await reopened.getByRole("button", { name: "Edit nickname" }).click();
    await reopened
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Newest without storage");
    await reopened.getByRole("button", { name: "Save", exact: true }).click();
    await reopened
      .getByText("Newest without storage", { exact: true })
      .waitFor();
    expect(
      await (
        await reopened.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        })
      ).json(),
    ).toMatchObject({ displayName: "Newest without storage" });
  } finally {
    await guest.close();
  }
}, 15000);

it("queues a save behind a delayed initialization without restoring its older response", async () => {
  const guest = await client(1440);
  let release = () => {};
  try {
    await guest.page.getByRole("button", { name: /^Edit nickname:/ }).waitFor();
    const delay = await delayProfileResponse(guest.page.context(), "POST");
    release = delay.release;
    const opening = guest.openPage();
    await delay.intercepted;
    await guest.page.getByRole("button", { name: "Edit nickname" }).click();
    await guest.page
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("After delayed read");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await guest.page
      .getByRole("button", { name: "Saving...", exact: true })
      .waitFor();
    release();
    const other = await opening;
    await other.getByText("After delayed read", { exact: true }).waitFor();
    await guest.page.getByText("After delayed read", { exact: true }).waitFor();
    await guest.page.context().unroute(`${server.url}/profile`);
    await other.close();
    await guest.page.close();
    const reopened = await guest.openPage();
    await reopened.getByText("After delayed read", { exact: true }).waitFor();
  } finally {
    release();
    await guest.close();
  }
}, 15000);

it("ignores an older save response after a stale tab reviews and confirms a newer draft", async () => {
  const guest = await client(1440);
  let release = () => {};
  try {
    await guest.page.getByRole("button", { name: /^Edit nickname:/ }).waitFor();
    const other = await guest.openPage();
    await other.getByRole("button", { name: /^Edit nickname:/ }).waitFor();
    for (const page of [guest.page, other])
      await page.getByRole("button", { name: "Edit nickname" }).click();
    const delay = await delayProfileResponse(guest.page, "PATCH");
    release = delay.release;
    await guest.page
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Delayed accepted name");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await delay.intercepted;
    const input = other.getByRole("textbox", { name: "Nickname", exact: true });
    await input.fill("Newer reviewed name");
    await input.press("Enter");
    await other
      .getByRole("alert")
      .getByText(/nickname changed/)
      .waitFor();
    await other.getByText("Delayed accepted name", { exact: true }).waitFor();
    expect(await input.inputValue()).toBe("Newer reviewed name");
    await input.press("Enter");
    await other.getByText("Newer reviewed name", { exact: true }).waitFor();
    release();
    await guest.page.getByRole("button", { name: "Edit nickname" }).waitFor();
    await guest.page
      .getByText("Newer reviewed name", { exact: true })
      .waitFor();
    await guest.page.close();
    await other.close();
    const reopened = await guest.openPage();
    await reopened.getByText("Newer reviewed name", { exact: true }).waitFor();
  } finally {
    release();
    await guest.close();
  }
}, 15000);

it("ignores a delayed save from a previous server generation", async () => {
  const guest = await client(1440, "Before restart");
  let release = () => {};
  try {
    await guest.page.getByText("Before restart", { exact: true }).waitFor();
    const delay = await delayProfileResponse(guest.page, "PATCH");
    release = delay.release;
    await guest.page.getByRole("button", { name: "Edit nickname" }).click();
    await guest.page
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Lost with old server");
    await guest.page.getByRole("button", { name: "Save", exact: true }).click();
    await delay.intercepted;
    await server.restart();
    const other = await guest.openPage();
    await other.getByText("Before restart", { exact: true }).waitFor();
    await other.getByRole("button", { name: "Edit nickname" }).click();
    await other
      .getByRole("textbox", { name: "Nickname", exact: true })
      .fill("Confirmed on new server");
    await other.getByRole("button", { name: "Save", exact: true }).click();
    await other.getByText("Confirmed on new server", { exact: true }).waitFor();
    release();
    await guest.page.getByRole("button", { name: "Edit nickname" }).waitFor();
    await guest.page
      .getByText("Confirmed on new server", { exact: true })
      .waitFor();
    await guest.page.close();
    await other.close();
    const reopened = await guest.openPage();
    await reopened
      .getByText("Confirmed on new server", { exact: true })
      .waitFor();
  } finally {
    release();
    await guest.close();
  }
}, 15000);

it("restores an invite nickname when initialization delivery spans a server restart", async () => {
  const guest = await client(1440, "Restore before invite");
  let release = () => {};
  try {
    await guest.page
      .getByText("Restore before invite", { exact: true })
      .waitFor();
    await guest.page.close();
    const delay = await delayProfileResponse(guest.page.context(), "POST");
    release = delay.release;
    const opening = guest.openPage("/room/restart-invite");
    await delay.intercepted;
    await server.restart();
    release();
    const invite = await opening;
    await invite
      .getByRole("list", { name: "Player seats" })
      .getByText("Restore before invite", { exact: true })
      .waitFor();
    expect(
      await (
        await invite.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        })
      ).json(),
    ).toMatchObject({ displayName: "Restore before invite" });
  } finally {
    release();
    await guest.close();
  }
}, 15000);

it("restores the confirmed nickname when Lobby Shuffle runs after a server restart", async () => {
  const guest = await client(1440, "Remember through Shuffle");
  let release = () => {};
  try {
    await guest.page
      .getByText("Remember through Shuffle", { exact: true })
      .waitFor();
    await guest.page.getByRole("button", { name: /Create a Game/ }).click();
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Remember through Shuffle", { exact: true })
      .waitFor();
    await guest.page
      .getByRole("button", { name: /^Edit nickname:/ })
      .click();
    let started = () => {};
    const renewing = new Promise<void>((resolve) => {
      started = resolve;
    });
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    await guest.page.route(
      `${server.url}/rooms/*/socket-token`,
      async (route) => {
        started();
        await delivery;
        await route.abort("failed").catch(() => {});
      },
    );
    await server.restart();
    await renewing;
    await guest.page
      .getByRole("button", { name: "Shuffle", exact: true })
      .click();
    await guest.page
      .getByRole("button", { name: "Shuffle", exact: true })
      .waitFor();
    const home = await guest.openPage();
    await home.getByText("Remember through Shuffle", { exact: true }).waitFor();
    expect(
      await (
        await home.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        })
      ).json(),
    ).toMatchObject({ displayName: "Remember through Shuffle" });
  } finally {
    release();
    await guest.close();
  }
}, 15000);

it.each([1440, 390])(
  "chooses and remembers a confirmed nickname at %ipx",
  async (width) => {
    const guest = await client(width);
    const page = guest.page;
    try {
      const playing = page
        .getByRole("banner")
        .getByRole("button", { name: /^Edit nickname:/ });
      await playing.waitFor();
      const original = await playing.getAttribute("title");
      expect(original).toMatch(/^[A-Za-z]{3,8}$/);
      const storedNickname = () =>
        page.evaluate(
          (id) => localStorage.getItem(`montoncito:nickname:${id}`),
          guest.id,
        );
      expect(await storedNickname()).toBe(original);
      await page.getByRole("button", { name: "Edit nickname" }).click();
      const input = page.getByRole("textbox", {
        name: "Nickname",
        exact: true,
      });
      expect(await input.inputValue()).toBe(original);
      await page.getByRole("button", { name: "Shuffle" }).click();
      expect(await input.inputValue()).not.toBe(original);
      expect(await playing.getAttribute("title")).toBe(original);
      await input.press("Escape");
      expect(await playing.getAttribute("title")).toBe(original);
      expect(await storedNickname()).toBe(original);
      await page.getByRole("button", { name: "Edit nickname" }).click();
      await input.fill("   ");
      await input.press("Enter");
      await page.getByRole("alert").getByText("Enter a nickname.").waitFor();
      await input.fill("x".repeat(33));
      await input.press("Enter");
      await page
        .getByRole("alert")
        .getByText("Use 32 characters or fewer.")
        .waitFor();
      await input.fill("  小 Moki!  ");
      await input.press("Enter");
      await page.getByText("小 Moki!", { exact: true }).waitFor();
      expect(await storedNickname()).toBe("小 Moki!");
      expect(
        await (
          await page.request.get(`${server.url}/profile`, {
            headers: { "x-client-id": guest.id },
          })
        ).json(),
      ).toMatchObject({ clientId: guest.id, displayName: "小 Moki!" });
      // Reopen with retained browser storage, as a normal returning guest.
      const next = await page.context().newPage();
      next.setDefaultTimeout(5000);
      next.on("pageerror", (error) => guest.errors.push(error.message));
      await page.close();
      await next.goto("http://localhost:4173/");
      await next.addStyleTag({ content: css });
      await next.addScriptTag({ content: script });
      await next
        .getByText("小 Moki!", { exact: true })
        .waitFor()
        .catch(async (error) => {
          throw new Error(
            `${error}\n${guest.errors.join("\n")}\n${await next.locator("body").innerText()}`,
          );
        });
      await next.getByRole("button", { name: /Create a Game/ }).click();
      await next.waitForURL("**/room/**");
      await next
        .getByRole("list", { name: "Player seats" })
        .getByText("小 Moki!", { exact: true })
        .waitFor();
    } finally {
      await guest.close();
    }
  },
  20_000,
);

it("retains the draft and confirmed nickname on failure and prevents duplicate saves", async () => {
  const guest = await client(390, "Moki");
  const page = guest.page;
  try {
    await page.getByText("Moki", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Edit nickname" }).click();
    const input = page.getByRole("textbox", { name: "Nickname", exact: true });
    await input.fill("Zibble");
    let submissions = 0;
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`${server.url}/profile`, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      submissions++;
      await delivery;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await input.press("Enter");
    await page.getByRole("button", { name: "Saving..." }).waitFor();
    expect(await input.isDisabled()).toBe(true);
    expect(
      await page
        .getByRole("button", { name: "Cancel", exact: true })
        .isDisabled(),
    ).toBe(true);
    await input.press("Enter");
    release();
    await page
      .getByRole("alert")
      .getByText("Couldn't save your nickname. Please try again.")
      .waitFor();
    expect(submissions).toBe(1);
    expect(await input.inputValue()).toBe("Zibble");
    expect(
      await page.evaluate(
        (id) => localStorage.getItem(`montoncito:nickname:${id}`),
        guest.id,
      ),
    ).toBe("Moki");
    expect(await page.getByText("Moki", { exact: true }).isVisible()).toBe(
      true,
    );
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.unroute(`${server.url}/profile`);
    await page.getByRole("button", { name: "Edit nickname" }).click();
    expect(await input.inputValue()).toBe("Moki");
    await page.getByRole("button", { name: "Shuffle" }).click();
    const suggestion = await input.inputValue();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText(suggestion, { exact: true }).waitFor();
  } finally {
    await guest.close();
  }
}, 20_000);

it("edits Lobby nicknames from the header, delivers live renames, preserves readiness and rejects capitalization conflicts", async () => {
  const host = await client(1440, "Boppo");
  const guest = await client(390, "Moki");
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    await guest.page.getByRole("button", { name: /Join a Game/ }).click();
    await guest.page.getByPlaceholder("Enter game ID").fill(slug);
    await guest.page.getByRole("button", { name: "Join", exact: true }).click();
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Moki", { exact: true })
      .waitFor();
    await host.page.getByText("Moki", { exact: true }).waitFor();
    for (const player of [host, guest]) {
      expect(
        await player.page
          .getByRole("button", { name: /^Edit nickname/ })
          .count(),
      ).toBe(1);
      expect(
        await player.page.getByText(player.id, { exact: true }).count(),
      ).toBe(0);
    }
    const ready = guest.page.getByRole("button", {
      name: /^(I’m ready!|✓ Ready)$/,
    });
    await ready.click();
    await host.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Ready", { exact: true })
      .waitFor();
    await guest.page
      .getByRole("button", { name: "Edit nickname: Moki" })
      .click();
    const input = guest.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await input.fill(" boppo ");
    await input.press("Enter");
    await guest.page
      .getByRole("alert")
      .getByText(/already used in a Lobby/)
      .waitFor();
    expect(await input.inputValue()).toBe(" boppo ");
    expect(await ready.getAttribute("aria-pressed")).toBe("true");
    expect(await host.page.getByText("Moki", { exact: true }).isVisible()).toBe(
      true,
    );
    expect(
      await guest.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Moki", { exact: true })
        .isVisible(),
    ).toBe(true);
    await guest.page.getByRole("button", { name: "Shuffle" }).click();
    await guest.page
      .getByRole("button", { name: "Shuffle", exact: true })
      .waitFor();
    const suggestion = await input.inputValue();
    expect(suggestion.toLowerCase()).not.toBe("boppo");
    await input.fill(" 小 Zibble! ");
    await input.press("Enter");
    await host.page.getByText("小 Zibble!", { exact: true }).waitFor();
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("小 Zibble!", { exact: true })
      .waitFor();
    expect(await ready.getAttribute("aria-pressed")).toBe("true");
    await host.page
      .getByRole("button", { name: "Edit nickname: Boppo" })
      .click();
    const hostInput = host.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await hostInput.fill("Host draft");
    await hostInput.press("Escape");
    await host.page
      .getByRole("button", { name: "Edit nickname: Boppo" })
      .click();
    expect(await hostInput.inputValue()).toBe("Boppo");
    await hostInput.fill("Fizzi");
    await hostInput.press("Enter");
    await guest.page.getByText("Fizzi", { exact: true }).waitFor();
    expect(host.errors).toEqual([]);
    expect(guest.errors.filter((error) => !error.includes("409"))).toEqual([]);
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it.each(["ready", "settings"])(
  "retains a live nickname after a delayed %s response",
  async (operation) => {
    const host = await client(1440, "Boppo");
    const guest = await client(390, "Moki");
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await host.page.getByRole("button", { name: /Create a Game/ }).click();
      await host.page.waitForURL("**/room/**");
      const slug = host.page.url().split("/").pop()!;
      await guest.page.getByRole("button", { name: /Join a Game/ }).click();
      await guest.page.getByPlaceholder("Enter game ID").fill(slug);
      await guest.page
        .getByRole("button", { name: "Join", exact: true })
        .click();
      await guest.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Moki", { exact: true })
        .waitFor();
      const target = operation === "ready" ? guest : host;
      const path =
        operation === "ready"
          ? `${server.url}/rooms/*/ready`
          : `${server.url}/rooms/*`;
      await target.page.route(path, async (route) => {
        if (
          route.request().method() !==
          (operation === "ready" ? "POST" : "PATCH")
        )
          return route.continue();
        const response = await route.fetch();
        await delivery;
        await route.fulfill({ response });
      });
      if (operation === "ready") {
        await guest.page.getByRole("button", { name: "I’m ready!" }).click();
        await host.page
          .getByRole("list", { name: "Player seats" })
          .getByText("Ready", { exact: true })
          .waitFor();
      } else {
        await host.page
          .getByRole("group", { name: "Visibility" })
          .getByRole("radio", { name: "Private" })
          .click();
        await guest.page
          .getByRole("group", { name: "Visibility" })
          .getByText("Private (selected)", { exact: true })
          .waitFor();
      }
      await target.page
        .getByRole("button", { name: /^Edit nickname:/ })
        .click();
      await target.page
        .getByRole("textbox", { name: "Nickname", exact: true })
        .fill("Zibble");
      await target.page
        .getByRole("button", { name: "Save", exact: true })
        .click();
      await target.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Zibble", { exact: true })
        .waitFor();
      const completed = target.page.waitForResponse(
        (response) =>
          response.url().includes("/rooms/") &&
          response.request().method() ===
            (operation === "ready" ? "POST" : "PATCH"),
      );
      release();
      await completed;
      await target.page.waitForTimeout(50);
      expect(
        await target.page
          .getByRole("list", { name: "Player seats" })
          .getByText("Zibble", { exact: true })
          .isVisible(),
      ).toBe(true);
      expect(
        await target.page
          .getByRole("list", { name: "Player seats" })
          .getByText(operation === "ready" ? "Moki" : "Boppo", {
            exact: true,
          })
          .count(),
      ).toBe(0);
    } finally {
      release();
      await host.close();
      await guest.close();
    }
  },
  20_000,
);

it("handles exhausted generated names across joined Lobbies and explains a conflict in another Lobby", async () => {
  const guest = await client(390, "Custom nickname");
  const page = guest.page;
  try {
    await page.getByRole("button", { name: /Create a Game/ }).click();
    await page.waitForURL("**/room/**");
    await page
      .getByRole("list", { name: "Player seats" })
      .getByText("Custom nickname", { exact: true })
      .waitFor();
    const profile = await (
      await page.request.get(`${server.url}/profile`, {
        headers: { "x-client-id": guest.id },
      })
    ).json();
    for (const name of profile.suggestions as string[]) {
      if (name === "Moki") continue;
      const id = crypto.randomUUID();
      const headers = { "x-client-id": id };
      await page.request.patch(`${server.url}/profile`, {
        headers,
        data: { displayName: name },
      });
      const room = await (
        await page.request.post(`${server.url}/rooms`, { headers })
      ).json();
      const joined = await page.request.post(
        `${server.url}/rooms/${room.id}/join`,
        { headers: { "x-client-id": guest.id } },
      );
      expect(joined.status()).toBe(201);
    }
    await page
      .getByRole("button", { name: /^Edit nickname:/ })
      .click();
    const input = page.getByRole("textbox", { name: "Nickname", exact: true });
    await input.fill("Moki");
    await page.getByRole("button", { name: "Shuffle" }).click();
    await page
      .getByRole("alert")
      .getByText(
        "Your draft is the only available generated nickname. You can save it or enter your own.",
      )
      .waitFor();
    expect(await input.inputValue()).toBe("Moki");
    const otherId = crypto.randomUUID();
    const otherHeaders = { "x-client-id": otherId };
    await page.request.patch(`${server.url}/profile`, {
      headers: otherHeaders,
      data: { displayName: "Moki" },
    });
    const lastRoom = await (
      await page.request.post(`${server.url}/rooms`, { headers: otherHeaders })
    ).json();
    expect(
      (
        await page.request.post(`${server.url}/rooms/${lastRoom.id}/join`, {
          headers: { "x-client-id": guest.id },
        })
      ).status(),
    ).toBe(201);
    await input.fill("Custom nickname");
    await page.getByRole("button", { name: "Shuffle" }).click();
    await page
      .getByRole("alert")
      .getByText(
        "No generated nicknames are available. Enter your own nickname.",
      )
      .waitFor();
    expect(await input.inputValue()).toBe("Custom nickname");
    await input.fill("moki");
    await input.press("Enter");
    await page
      .getByRole("alert")
      .getByText(/It may be another Lobby/)
      .waitFor();
    expect(await input.inputValue()).toBe("moki");
    expect(
      await page
        .getByRole("list", { name: "Player seats" })
        .getByText("Custom nickname", { exact: true })
        .isVisible(),
    ).toBe(true);
    await input.fill("A custom replacement!");
    await input.press("Enter");
    await page
      .getByRole("list", { name: "Player seats" })
      .getByText("A custom replacement!", { exact: true })
      .waitFor();
  } finally {
    await guest.close();
  }
}, 20_000);

it.each([false, true])(
  "ignores a late Lobby save after departure with failed storage writes=%s",
  async (failStorageWrites) => {
    const guest = await client(1440, "Moki");
    const page = guest.page;
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await page.getByRole("button", { name: /Create a Game/ }).click();
      await page.waitForURL("**/room/**");
      await page
        .getByRole("button", { name: /^Edit nickname:/ })
        .click();
      let firstSave = true;
      await page.route(`${server.url}/profile`, async (route) => {
        if (route.request().method() !== "PATCH" || !firstSave)
          return route.continue();
        firstSave = false;
        const response = await route.fetch();
        await delivery;
        await route.fulfill({ response });
      });
      await page
        .getByRole("textbox", { name: "Nickname", exact: true })
        .fill("Zibble");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page
        .getByRole("list", { name: "Player seats" })
        .getByText("Zibble", { exact: true })
        .waitFor();
      // A pending modal intentionally blocks background Exit. Route departure
      // (e.g. browser navigation) must still invalidate the editing session.
      await page.evaluate(() => {
        history.pushState({}, "", "/");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      await page.getByText("Zibble", { exact: true }).waitFor();
      if (failStorageWrites) await page.evaluate(blockNicknameStorageWrites);
      await page.getByRole("button", { name: "Edit nickname" }).click();
      await page
        .getByRole("textbox", { name: "Nickname", exact: true })
        .fill("Fizzi");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.getByText("Fizzi", { exact: true }).waitFor();
      release();
      await page.waitForTimeout(100);
      expect(await page.getByText("Fizzi", { exact: true }).isVisible()).toBe(
        true,
      );
      expect(
        await page
          .getByRole("textbox", { name: "Nickname", exact: true })
          .count(),
      ).toBe(0);
      expect(
        await page.evaluate(
          (id) => localStorage.getItem(`montoncito:nickname:${id}`),
          guest.id,
        ),
      ).toBe(failStorageWrites ? "Zibble" : "Fizzi");
    } finally {
      release();
      await guest.close();
    }
  },
  20_000,
);

it.each(["before", "after"] as const)(
  "discards a delayed Lobby save accepted %s match start",
  async (ordering) => {
    const host = await client(1440, "Boppo");
    const guest = await client(390, "Moki");
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    let accepted!: () => void;
    const saved = new Promise<void>((resolve) => {
      accepted = resolve;
    });
    try {
      await host.page.getByRole("button", { name: /Create a Game/ }).click();
      await host.page.waitForURL("**/room/**");
      const slug = host.page.url().split("/").pop()!;
      await guest.page.getByRole("button", { name: /Join a Game/ }).click();
      await guest.page.getByPlaceholder("Enter game ID").fill(slug);
      await guest.page
        .getByRole("button", { name: "Join", exact: true })
        .click();
      await guest.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Moki", { exact: true })
        .waitFor();
      await guest.page.getByRole("button", { name: "I’m ready!" }).click();
      await host.page
        .getByRole("list", { name: "Player seats" })
        .getByText("Ready", { exact: true })
        .waitFor();
      await guest.page
        .getByRole("button", { name: /^Edit nickname:/ })
        .click();
      await guest.page.route(`${server.url}/profile`, async (route) => {
        if (route.request().method() !== "PATCH") return route.continue();
        if (ordering === "before") {
          const response = await route.fetch();
          accepted();
          await delivery;
          await route.fulfill({ response });
        } else {
          await delivery;
          await route.continue();
        }
      });
      await guest.page
        .getByRole("textbox", { name: "Nickname", exact: true })
        .fill("Zibble");
      await guest.page
        .getByRole("button", { name: "Save", exact: true })
        .click();
      await guest.page.getByRole("button", { name: "Saving..." }).waitFor();
      if (ordering === "before") await saved;
      await host.page
        .getByRole("button", { name: "Start game", exact: true })
        .click();
      await guest.page.waitForURL("**/game/**");
      await vi.waitFor(() =>
        expect(guest.snapshot()?.state.byId[guest.id]?.name).toBe(
          ordering === "before" ? "Zibble" : "Moki",
        ),
      );
      const snapshot = guest.snapshot();
      release();
      await vi.waitFor(async () => {
        const response = await guest.page.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": guest.id },
        });
        expect(await response.json()).toMatchObject({ displayName: "Zibble" });
      });
      expect(guest.snapshot()).toEqual(snapshot);
      expect(
        await guest.page
          .getByRole("textbox", { name: "Nickname", exact: true })
          .count(),
      ).toBe(0);
      await vi.waitFor(async () =>
        expect(
          await guest.page.evaluate(
            (id) => localStorage.getItem(`montoncito:nickname:${id}`),
            guest.id,
          ),
        ).toBe("Zibble"),
      );
      const home = await guest.page.context().newPage();
      await home.goto("http://localhost:4173/");
      await home.addStyleTag({ content: css });
      await home.addScriptTag({ content: script });
      await home.getByText("Zibble", { exact: true }).waitFor();
    } finally {
      release();
      await host.close();
      await guest.close();
    }
  },
  20_000,
);

it("restores a browser nickname before joining a direct invite", async () => {
  const host = await client(1440, "Boppo");
  const guest = await client(390);
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    const id = await guest.page.evaluate(() => {
      const id = crypto.randomUUID();
      localStorage.setItem("montoncito:clientId", id);
      localStorage.setItem(`montoncito:nickname:${id}`, "Invite Moki!");
      return id;
    });
    await guest.page.goto(`http://localhost:4173/room/${slug}`);
    await guest.page.addStyleTag({ content: css });
    await guest.page.addScriptTag({ content: script });
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Invite Moki!", { exact: true })
      .waitFor();
    await host.page.getByText("Invite Moki!", { exact: true }).waitFor();
    expect(
      await (
        await guest.page.request.get(`${server.url}/profile`, {
          headers: { "x-client-id": id },
        })
      ).json(),
    ).toMatchObject({ clientId: id, displayName: "Invite Moki!" });
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it("resolves a direct-invite capitalization conflict only after explicit confirmation", async () => {
  const host = await client(1440, "Moki");
  const guest = await client(390, "moki");
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    const openInvite = async () => {
      await guest.page.goto(`http://localhost:4173/room/${slug}`);
      await guest.page.addStyleTag({ content: css });
      await guest.page.addScriptTag({ content: script });
    };
    const stored = () =>
      guest.page.evaluate(
        (id) => localStorage.getItem(`montoncito:nickname:${id}`),
        guest.id,
      );
    await openInvite();
    const input = guest.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await input.waitFor();
    expect(await input.inputValue()).not.toBe("Moki");
    expect(await stored()).toBe("moki");
    expect(
      await guest.page
        .getByRole("button", { name: /^(I’m ready!|✓ Ready)$/ })
        .count(),
    ).toBe(0);
    await guest.page
      .getByRole("button", { name: "Shuffle", exact: true })
      .click();
    expect(await stored()).toBe("moki");
    await guest.page
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await guest.page.waitForURL("http://localhost:4173/");
    expect(await stored()).toBe("moki");
    await openInvite();
    await input.fill("MOKI");
    await input.press("Enter");
    await guest.page
      .getByRole("alert")
      .getByText(/already used/)
      .waitFor();
    expect(await input.inputValue()).toBe("MOKI");
    expect(await stored()).toBe("moki");
    await input.fill("  Invite guest!  ");
    await input.press("Enter");
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Invite guest!", { exact: true })
      .waitFor();
    await host.page.getByText("Invite guest!", { exact: true }).waitFor();
    expect(await stored()).toBe("Invite guest!");
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it("keeps the invite draft recoverable when a suggestion is taken, then reconciles a lost admission response", async () => {
  const host = await client(1440, "Moki");
  const guest = await client(390, "moki");
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    // The homepage flow reaches the same pre-admission editor.
    await guest.page.getByRole("button", { name: /Join a Game/ }).click();
    await guest.page.getByPlaceholder("Enter game ID").fill(slug);
    await guest.page.getByRole("button", { name: "Join", exact: true }).click();
    const input = guest.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await input.waitFor();
    const suggested = await input.inputValue();
    // Public ordering: the host takes the suggestion before Save reaches admission.
    expect(
      (
        await host.page.request.patch(`${server.url}/profile`, {
          headers: { "x-client-id": host.id },
          data: { displayName: suggested.toUpperCase() },
        })
      ).ok(),
    ).toBe(true);
    await input.press("Enter");
    await guest.page
      .getByRole("alert")
      .getByText(/already used/)
      .waitFor();
    expect(await input.inputValue()).toBe(suggested);
    const headers = { "x-client-id": guest.id };
    expect(
      await (
        await guest.page.request.get(`${server.url}/profile`, { headers })
      ).json(),
    ).toMatchObject({ displayName: "moki" });
    const view = await (
      await guest.page.request.get(`${server.url}/rooms/by-slug/${slug}`, {
        headers,
      })
    ).json();
    expect(view.players).toHaveLength(1);
    expect(
      await guest.page.evaluate(
        (id) => localStorage.getItem(`montoncito:nickname:${id}`),
        guest.id,
      ),
    ).toBe("moki");
    await guest.page
      .getByRole("button", { name: "Shuffle", exact: true })
      .click();
    await expect
      .poll(async () => (await input.inputValue()).toLowerCase())
      .not.toBe(suggested.toLowerCase());
    await input.fill("Recovered guest");
    let replacements = 0;
    await guest.page.route(
      `${server.url}/rooms/${view.id}/join`,
      async (route) => {
        if (route.request().postDataJSON().displayName) {
          replacements++;
          const response = await route.fetch();
          expect(response.status()).toBe(201);
          await route.abort("failed");
        } else await route.continue();
      },
    );
    await input.press("Enter");
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Recovered guest", { exact: true })
      .waitFor();
    await host.page.getByText("Recovered guest", { exact: true }).waitFor();
    const joined = await (
      await guest.page.request.get(`${server.url}/rooms/by-slug/${slug}`, {
        headers,
      })
    ).json();
    expect(
      joined.players.filter((p: { id: string }) => p.id === guest.id),
    ).toHaveLength(1);
    expect(replacements).toBe(1);
    expect(
      await guest.page.evaluate(
        (id) => localStorage.getItem(`montoncito:nickname:${id}`),
        guest.id,
      ),
    ).toBe("Recovered guest");
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it("shows pending join initialization and a recoverable error inside the join dialog", async () => {
  const guest = await client(390, "Moki");
  const page = guest.page;
  try {
    await page.getByText("Moki", { exact: true }).waitFor();
    let release!: () => void;
    const delivery = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`${server.url}/profile`, async (route) => {
      await delivery;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: "{}",
      });
    });
    await page.getByRole("button", { name: /Join a Game/ }).click();
    await page.getByPlaceholder("Enter game ID").fill("test-1234");
    await page.getByRole("button", { name: "Join", exact: true }).click();
    const joining = page.getByRole("button", { name: "Joining..." });
    await joining.waitFor();
    expect(await joining.isDisabled()).toBe(true);
    expect(
      await page
        .getByRole("button", { name: "Cancel", exact: true })
        .isDisabled(),
    ).toBe(true);
    await page.keyboard.press("Escape");
    expect(await joining.isVisible()).toBe(true);
    release();
    await page
      .getByRole("alert")
      .getByText("Couldn't load your nickname. Please try again.")
      .waitFor();
    expect(
      await page.getByRole("button", { name: "Join", exact: true }).isEnabled(),
    ).toBe(true);
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    expect(new URL(page.url()).pathname).toBe("/");
  } finally {
    await guest.close();
  }
}, 20_000);

it("allows a custom invite replacement when target and joined Lobbies exhaust generated suggestions", async () => {
  const host = await client(1440, "Moki");
  const guest = await client(390, "moki");
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    const headers = { "x-client-id": guest.id };
    const profile = await (
      await guest.page.request.get(`${server.url}/profile`, { headers })
    ).json();
    for (const name of profile.suggestions as string[]) {
      if (name === "Moki") continue;
      const otherHeaders = { "x-client-id": crypto.randomUUID() };
      await guest.page.request.patch(`${server.url}/profile`, {
        headers: otherHeaders,
        data: { displayName: name },
      });
      const room = await (
        await guest.page.request.post(`${server.url}/rooms`, {
          headers: otherHeaders,
        })
      ).json();
      expect(
        (
          await guest.page.request.post(`${server.url}/rooms/${room.id}/join`, {
            headers,
          })
        ).status(),
      ).toBe(201);
    }
    await guest.page.goto(`http://localhost:4173/room/${slug}`);
    await guest.page.addStyleTag({ content: css });
    await guest.page.addScriptTag({ content: script });
    const input = guest.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await input.waitFor();
    expect(await input.inputValue()).toBe("moki");
    await guest.page
      .getByRole("button", { name: "Shuffle", exact: true })
      .click();
    await guest.page
      .getByRole("alert")
      .getByText(
        "No generated nicknames are available. Enter your own nickname.",
      )
      .waitFor();
    await input.fill("BOPPO");
    await input.press("Enter");
    await guest.page
      .getByRole("alert")
      .getByText(/another Lobby you have joined/)
      .waitFor();
    expect(await input.inputValue()).toBe("BOPPO");
    await input.fill("My custom invite name");
    await input.press("Enter");
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("My custom invite name", { exact: true })
      .waitFor();
    await host.page
      .getByText("My custom invite name", { exact: true })
      .waitFor();
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it.each(["started", "kicked", "deleted"] as const)(
  "reconciles a lost replacement response after the Lobby is %s",
  async (outcome) => {
    server.scenario("seeded");
    const host = await client(1440, "Moki");
    const guest = await client(390, "moki");
    try {
      await host.page.getByRole("button", { name: /Create a Game/ }).click();
      await host.page.waitForURL("**/room/**");
      const slug = host.page.url().split("/").pop()!;
      const hostHeaders = { "x-client-id": host.id };
      const guestHeaders = { "x-client-id": guest.id };
      const room = await (
        await host.page.request.get(`${server.url}/rooms/by-slug/${slug}`, {
          headers: hostHeaders,
        })
      ).json();
      await guest.page.goto(`http://localhost:4173/room/${slug}`);
      await guest.page.addStyleTag({ content: css });
      await guest.page.addScriptTag({ content: script });
      const input = guest.page.getByRole("textbox", {
        name: "Nickname",
        exact: true,
      });
      await input.fill("Confirmed replacement");
      await guest.page.route(
        `${server.url}/rooms/${room.id}/join`,
        async (route) => {
          const response = await route.fetch();
          expect(response.status()).toBe(201);
          if (outcome === "started") {
            await host.page.request.post(
              `${server.url}/rooms/${room.id}/ready`,
              { headers: guestHeaders, data: { ready: true } },
            );
            expect(
              (
                await host.page.request.post(
                  `${server.url}/rooms/${room.id}/start`,
                  { headers: hostHeaders },
                )
              ).ok(),
            ).toBe(true);
          } else if (outcome === "kicked") {
            expect(
              (
                await host.page.request.post(
                  `${server.url}/rooms/${room.id}/kick/${guest.id}`,
                  { headers: hostHeaders },
                )
              ).ok(),
            ).toBe(true);
          } else {
            await host.page.request.post(
              `${server.url}/rooms/${room.id}/leave`,
              { headers: hostHeaders },
            );
            await host.page.request.post(
              `${server.url}/rooms/${room.id}/leave`,
              { headers: guestHeaders },
            );
          }
          await route.abort("failed");
        },
      );
      await input.press("Enter");
      if (outcome === "started") {
        await guest.page.waitForURL(`**/game/${room.id}`);
      } else if (outcome === "kicked") {
        await guest.page
          .getByRole("alert")
          .getByText(/Your confirmed nickname is Confirmed replacement/)
          .waitFor();
        expect(await input.inputValue()).toBe("Confirmed replacement");
        expect(
          await guest.page.evaluate(
            (id) => localStorage.getItem(`montoncito:nickname:${id}`),
            guest.id,
          ),
        ).toBe("Confirmed replacement");
        const view = await (
          await host.page.request.get(`${server.url}/rooms/${room.id}`, {
            headers: hostHeaders,
          })
        ).json();
        expect(view.players).not.toContainEqual(
          expect.objectContaining({ id: guest.id }),
        );
      } else {
        await guest.page
          .getByRole("alert")
          .getByText(/This Lobby no longer exists/)
          .waitFor();
        expect(
          (
            await guest.page.request.get(`${server.url}/rooms/${room.id}`, {
              headers: guestHeaders,
            })
          ).status(),
        ).toBe(404);
        let pageCount = 1;
        for (let page = 1; page <= pageCount; page++) {
          const listed = await (
            await guest.page.request.get(
              `${server.url}/rooms?limit=50&page=${page}`,
            )
          ).json();
          pageCount = listed.pages;
          expect(listed.items).not.toContainEqual(
            expect.objectContaining({ slug }),
          );
        }
      }
    } finally {
      await host.close();
      await guest.close();
    }
  },
  20_000,
);

it("checks unresolved admission before retrying Save after the match starts", async () => {
  server.scenario("seeded");
  const host = await client(1440, "Moki");
  const guest = await client(390, "moki");
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    const hostHeaders = { "x-client-id": host.id };
    const guestHeaders = { "x-client-id": guest.id };
    const room = await (
      await host.page.request.get(`${server.url}/rooms/by-slug/${slug}`, {
        headers: hostHeaders,
      })
    ).json();
    await guest.page.goto(`http://localhost:4173/room/${slug}`);
    await guest.page.addStyleTag({ content: css });
    await guest.page.addScriptTag({ content: script });
    const input = guest.page.getByRole("textbox", {
      name: "Nickname",
      exact: true,
    });
    await input.fill("Unresolved replacement");
    let joins = 0;
    await guest.page.route(
      `${server.url}/rooms/${room.id}/join`,
      async (route) => {
        joins++;
        expect((await route.fetch()).status()).toBe(201);
        await route.abort("failed");
      },
    );
    await guest.page.route(`${server.url}/profile`, async (route) => {
      if (["GET", "POST"].includes(route.request().method()))
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: "{}",
        });
      else await route.continue();
    });
    await input.press("Enter");
    await guest.page
      .getByRole("alert")
      .getByText(/Couldn't confirm whether you joined/)
      .waitFor();
    expect(await input.inputValue()).toBe("Unresolved replacement");
    await host.page.request.post(`${server.url}/rooms/${room.id}/ready`, {
      headers: guestHeaders,
      data: { ready: true },
    });
    expect(
      (
        await host.page.request.post(`${server.url}/rooms/${room.id}/start`, {
          headers: hostHeaders,
        })
      ).ok(),
    ).toBe(true);
    await guest.page.unroute(`${server.url}/profile`);
    await input.press("Enter");
    await guest.page.waitForURL(`**/game/${room.id}`);
    expect(joins).toBe(1);
    expect(
      await guest.page.evaluate(
        (id) => localStorage.getItem(`montoncito:nickname:${id}`),
        guest.id,
      ),
    ).toBe("Unresolved replacement");
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it("recovers an ordinary admission when its response is lost", async () => {
  const host = await client(1440, "Ordinary host");
  const guest = await client(390, "Ordinary guest");
  try {
    await host.page.getByRole("button", { name: /Create a Game/ }).click();
    await host.page.waitForURL("**/room/**");
    const slug = host.page.url().split("/").pop()!;
    let joins = 0;
    await guest.page.route(`${server.url}/rooms/*/join`, async (route) => {
      joins++;
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort("failed");
    });
    await guest.page.goto(`http://localhost:4173/room/${slug}`);
    await guest.page.addStyleTag({ content: css });
    await guest.page.addScriptTag({ content: script });
    await guest.page
      .getByRole("list", { name: "Player seats" })
      .getByText("Ordinary guest", { exact: true })
      .waitFor();
    expect(joins).toBe(1);
    await host.page.getByText("Ordinary guest", { exact: true }).waitFor();
  } finally {
    await host.close();
    await guest.close();
  }
}, 20_000);

it.each(["full", "started"] as const)(
  "retains a %s admission error when loading conflict suggestions",
  async (outcome) => {
    const host = await client(1440, "Moki");
    const guest = await client(390, "moki");
    try {
      await host.page.getByRole("button", { name: /Create a Game/ }).click();
      await host.page.waitForURL("**/room/**");
      const slug = host.page.url().split("/").pop()!;
      const hostHeaders = { "x-client-id": host.id };
      const otherHeaders = { "x-client-id": crypto.randomUUID() };
      const room = await (
        await host.page.request.get(`${server.url}/rooms/by-slug/${slug}`, {
          headers: hostHeaders,
        })
      ).json();
      await guest.page.route(
        `${server.url}/rooms/${room.id}/nickname-suggestions`,
        async (route) => {
          await host.page.request.patch(`${server.url}/profile`, {
            headers: otherHeaders,
            data: { displayName: "Other guest" },
          });
          await host.page.request.post(`${server.url}/rooms/${room.id}/join`, {
            headers: otherHeaders,
          });
          if (outcome === "full") {
            await host.page.request.patch(`${server.url}/rooms/${room.id}`, {
              headers: hostHeaders,
              data: { maxPlayers: 2 },
            });
          } else {
            await host.page.request.post(
              `${server.url}/rooms/${room.id}/ready`,
              { headers: otherHeaders, data: { ready: true } },
            );
            await host.page.request.post(
              `${server.url}/rooms/${room.id}/start`,
              { headers: hostHeaders },
            );
          }
          await route.continue();
        },
      );
      await guest.page.goto(`http://localhost:4173/room/${slug}`);
      await guest.page.addStyleTag({ content: css });
      await guest.page.addScriptTag({ content: script });
      await guest.page
        .getByText(
          outcome === "full" ? /Room is full/ : /Room is not open for joining/,
        )
        .waitFor();
      expect(
        await guest.page
          .getByRole("textbox", { name: "Nickname", exact: true })
          .count(),
      ).toBe(0);
      expect(
        await guest.page
          .getByRole("button", { name: "Retry admission", exact: true })
          .isEnabled(),
      ).toBe(true);
    } finally {
      await host.close();
      await guest.close();
    }
  },
  20_000,
);

async function chat(page: Page, text?: string) {
  const open = page.getByRole("button", { name: /Open chat/ });
  if (await open.isVisible()) await open.click();
  if (text) {
    await page.getByRole("textbox", { name: "Chat message" }).fill(text);
    await page.getByRole("button", { name: "Send" }).click();
  }
}
async function closeChat(page: Page) {
  const close = page.getByRole("button", { name: "Close chat" });
  if (await close.isVisible()) await close.click();
}

async function lobby(
  alice: Awaited<ReturnType<typeof client>>,
  bob: Awaited<ReturnType<typeof client>>,
) {
  await alice.page.getByRole("button", { name: /Create a Game/ }).click();
  await alice.page.waitForURL("**/room/**").catch(() => {
    throw new Error(alice.errors.join("\n"));
  });
  const slug = alice.page.url().split("/").pop()!;
  await alice.page.getByText("Discard piles", { exact: true }).waitFor();
  await alice.page
    .getByRole("group", { name: "Discard piles" })
    .getByRole("radio", { name: "2" })
    .click();
  await bob.page.getByRole("button", { name: /Join a Game/ }).click();
  await bob.page.getByPlaceholder("Enter game ID").fill(slug);
  await bob.page.getByRole("button", { name: "Join", exact: true }).click();
  await bob.page.getByText("Alice", { exact: true }).waitFor();
  await alice.page.getByText("Bob", { exact: true }).waitFor();
  await chat(alice.page, "From the Lobby");
  await bob.page.getByText("From the Lobby", { exact: true }).waitFor();
  await bob.page.getByRole("button", { name: "I’m ready!" }).click();
  await alice.page
    .getByRole("button", { name: "Start game", exact: true })
    .click();
  await Promise.all([
    alice.page.waitForURL("**/game/**"),
    bob.page.waitForURL("**/game/**"),
  ]);
  expect(alice.page.url()).toBe(bob.page.url());
  await Promise.all([
    alice.page.getByRole("region", { name: "Game board" }).waitFor(),
    bob.page.getByRole("region", { name: "Game board" }).waitFor(),
  ]);
  await chat(bob.page);
  await bob.page.getByText("From the Lobby", { exact: true }).waitFor();
  await closeChat(bob.page);
  expect(
    await alice.page
      .getByRole("group", { name: /Your Discard piles/ })
      .getByRole("group")
      .count(),
  ).toBe(2);
}

async function synced(
  alice: Awaited<ReturnType<typeof client>>,
  bob: Awaited<ReturnType<typeof client>>,
  seq: number,
) {
  await Promise.all([
    expect.poll(() => alice.snapshot()?.seq).toBe(seq),
    expect.poll(() => bob.snapshot()?.seq).toBe(seq),
  ]);
  // Sequence numbers are no longer administrative chrome. Observe the public
  // room frames and wait for the page to finish its pending presentation.
  await Promise.all(
    [alice, bob].map(({ page }) =>
      page
        .getByText(
          "Action pending. Waiting for the server before you can play again.",
          { exact: true },
        )
        .waitFor({ state: "hidden" }),
    ),
  );
  expect(alice.snapshot()).toEqual(bob.snapshot());
}

it.each([1440, 390])(
  "keeps match board and chat names across a rename in another tab at %ipx",
  async (width) => {
    server.scenario("seeded");
    const alice = await client(width, "Alice");
    const bob = await client(width, "Bob");
    try {
      await lobby(alice, bob);
      await synced(alice, bob, 0);
      const captured = alice.snapshot();
      const nextTab = async (page: Page) => {
        const tab = await page.context().newPage();
        tab.setDefaultTimeout(5000);
        await tab.goto("http://localhost:4173/");
        await tab.addStyleTag({ content: css });
        await tab.addScriptTag({ content: script });
        return tab;
      };
      const nextAlice = await nextTab(alice.page);
      await nextAlice.getByRole("button", { name: /Create a Game/ }).click();
      await nextAlice.waitForURL("**/room/**");
      const nextSlug = nextAlice.url().split("/").pop()!;
      const nextBob = await nextTab(bob.page);
      await nextBob.getByRole("button", { name: /Join a Game/ }).click();
      await nextBob.getByPlaceholder("Enter game ID").fill(nextSlug);
      await nextBob.getByRole("button", { name: "Join", exact: true }).click();
      await nextBob.getByText("Alice", { exact: true }).waitFor();
      await nextAlice
        .getByRole("button", { name: /^Edit nickname:/ })
        .click();
      await nextAlice
        .getByRole("textbox", { name: "Nickname", exact: true })
        .fill("Future Alice");
      await nextAlice
        .getByRole("button", { name: "Save", exact: true })
        .click();
      await nextAlice
        .getByRole("list", { name: "Player seats" })
        .getByText("Future Alice", { exact: true })
        .waitFor();
      await nextBob.getByText("Future Alice", { exact: true }).waitFor();
      expect(
        await nextAlice.evaluate(
          (id) => localStorage.getItem(`montoncito:nickname:${id}`),
          alice.id,
        ),
      ).toBe("Future Alice");
      expect(alice.snapshot()).toEqual(captured);
      expect(bob.snapshot()).toEqual(captured);
      for (const page of [alice.page, bob.page]) {
        expect(
          await page.getByRole("button", { name: "Edit nickname" }).count(),
        ).toBe(0);
        expect(
          await page.getByRole("region", { name: "Game board" }).innerText(),
        ).not.toContain("Future Alice");
      }
      await chat(alice.page, "Still Alice in this match");
      await chat(bob.page);
      const log = bob.page.getByRole("log", { name: "Chat messages" });
      await log
        .getByText("Still Alice in this match", { exact: true })
        .waitFor();
      expect(
        await log
          .getByText("Still Alice in this match", { exact: true })
          .locator("..")
          .innerText(),
      ).toBe("Alice: Still Alice in this match");
      expect(
        await log
          .getByText("From the Lobby", { exact: true })
          .locator("..")
          .innerText(),
      ).toBe("Alice: From the Lobby");
      await nextBob.getByRole("button", { name: "I’m ready!" }).click();
      await nextAlice
        .getByRole("button", { name: "Start game", exact: true })
        .click();
      await nextBob.waitForURL("**/game/**");
      await nextBob.getByRole("region", { name: "Game board" }).waitFor();
      await nextBob
        .getByRole("heading", { name: "Future Alice", exact: true })
        .waitFor();
      await chat(nextAlice, "New match name");
      await chat(nextBob);
      const nextMessage = nextBob
        .getByRole("log")
        .getByText("New match name", { exact: true });
      await nextMessage.waitFor();
      expect(await nextMessage.locator("..").innerText()).toBe(
        "Future Alice: New match name",
      );
      expect(alice.snapshot()).toEqual(captured);
      expect(alice.errors).toEqual([]);
      expect(bob.errors).toEqual([]);
    } finally {
      await alice.close();
      await bob.close();
    }
  },
  30_000,
);

it.each([1440, 390])(
  "plays a seeded Lobby-to-winner match with two live clients at %ipx",
  async (width) => {
    server.scenario("seeded");
    const alice = await client(width, "Alice");
    const bob = await client(width, "Bob");
    try {
      await lobby(alice, bob);
      await synced(alice, bob, 0);
      expect(
        alice.snapshot()!.state.byId[alice.id]!.stock.faceDown,
      ).toHaveLength(20);
      expect(alice.snapshot()!.state.byId[bob.id]!.stock.faceDown).toHaveLength(
        20,
      );
      let seq = 0;
      while (alice.snapshot()!.state.phase !== "gameover" && seq < 1500) {
        const state = alice.snapshot()!.state;
        const active = state.turn.activePlayer === alice.id ? alice : bob;
        const passive = active === alice ? bob : alice;
        expect(await passive.page.locator("[data-drag-source]").count()).toBe(
          0,
        );
        const moves = getValidMoves(state, active.id);
        const stock = moves.stockToBuild[0];
        const discard = moves.discardToBuild[0];
        const hand = moves.handToBuild[0];
        let target: string | undefined;
        if (stock) {
          await tap(
            active.page,
            active.page.getByRole("button", { name: /^Stock top / }),
          );
          target = stock.buildId;
        } else if (discard) {
          await tap(
            active.page,
            active.page
              .getByRole("group", {
                name: `${active === alice ? "Alice" : "Bob"} Discard pile ${discard.pileIndex + 1}`,
              })
              .getByRole("button", { name: /^Discard pile / }),
          );
          target = discard.buildId;
        } else if (hand) {
          await tap(
            active.page,
            active.page.locator(`[data-drag-source="hand:${hand.cardId}"]`),
          );
          target = hand.buildId;
        } else if (moves.canDiscard[0]) {
          const move = moves.canDiscard[0];
          await tap(
            active.page,
            active.page.locator(`[data-drag-source="hand:${move.cardId}"]`),
          );
          await tap(
            active.page,
            active.page.getByRole("group", {
              name: `${active === alice ? "Alice" : "Bob"} Discard pile ${move.pileIndex + 1}`,
            }),
          );
        } else {
          await tap(
            active.page,
            active.page.getByRole("button", { name: "End Turn", exact: true }),
          );
        }
        if (target)
          await tap(
            active.page,
            active.page.getByRole("button", {
              name:
                target === "new"
                  ? "New Build pile"
                  : new RegExp(`^Build pile ${target},`),
            }),
          );
        await synced(alice, bob, ++seq);
      }
      const final = alice.snapshot()!.state;
      expect(final.phase).toBe("gameover");
      expect(final.byId[final.winner!]!.stock.faceDown).toHaveLength(0);
      expect(final.turn.number).toBeGreaterThan(2);
      const winner = final.winner === alice.id ? "Alice" : "Bob";
      for (const c of [alice, bob]) {
        await c.page
          .getByRole("heading", {
            name: `${winner} wins!${final.winner === c.id ? " (You)" : ""}`,
            exact: true,
          })
          .waitFor();
        expect(await c.page.locator("[data-drag-source]").count()).toBe(0);
        expect(
          await c.page
            .getByRole("region", { name: "Game board", exact: true })
            .count(),
        ).toBe(1);
        expect(
          await c.page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
      }
      await chat(alice.page, "Good game");
      await chat(bob.page);
      await bob.page.getByText("Good game", { exact: true }).waitFor();
      await chat(bob.page, "See you next match");
      await alice.page
        .getByText("See you next match", { exact: true })
        .waitFor();
      expect(alice.errors).toEqual([]);
      expect(bob.errors).toEqual([]);
    } finally {
      await alice.close();
      await bob.close();
    }
  },
  240_000,
);

it.each([1440, 390])(
  "clears and recycles Builds, refills Hand, inspects Discards, and wins by Stock at %ipx",
  async (width) => {
    server.scenario("controlled");
    const alice = await client(width, "Alice");
    const bob = await client(width, "Bob");
    try {
      await lobby(alice, bob);
      await synced(alice, bob, 0);
      const stock = alice.page.getByRole("group", {
        name: "Your Stock",
        exact: true,
      });
      expect(await stock.getByText("Stock (2)", { exact: true }).count()).toBe(
        1,
      );
      expect(
        await stock.getByLabel("Covered Stock card", { exact: true }).count(),
      ).toBe(1);
      expect(
        await stock
          .getByLabel("Covered Stock card", { exact: true })
          .textContent(),
      ).toBe("🂠");
      const builds = alice.page.getByRole("region", {
        name: "Shared Build piles",
        exact: true,
      });
      expect(
        await builds.getByLabel(/^Covered Build/).allTextContents(),
      ).toHaveLength(2);
      for (const name of ["9 of Clubs", "10 of Clubs"])
        expect(
          await builds
            .getByLabel(`Covered Build ${name}`, { exact: true })
            .isVisible(),
        ).toBe(true);
      const coveredBuild = (await builds
        .getByLabel("Covered Build 9 of Clubs", { exact: true })
        .boundingBox())!;
      const buildTop = (await builds
        .getByLabel("Build top Jack of Clubs", { exact: true })
        .boundingBox())!;
      expect(buildTop.x - coveredBuild.x).toBe(6);
      expect(buildTop.y - coveredBuild.y).toBe(6);
      const ownHistory = alice.page.getByRole("group", {
        name: "Alice Discard pile 1",
      });
      await ownHistory.getByRole("button", { name: "View all" }).click();
      expect(
        await ownHistory
          .getByLabel("Covered Discard pile 1, 6 of Clubs")
          .isVisible(),
      ).toBe(true);
      const publicCards = alice.page.getByRole("region", {
        name: "Bob",
        exact: true,
      });
      expect(
        await publicCards.getByText("Hand: 1 concealed card").isVisible(),
      ).toBe(true);
      expect(
        await publicCards.getByLabel("Stock top 3 of Clubs").isVisible(),
      ).toBe(true);
      await publicCards.getByRole("button", { name: "View all" }).click();
      expect(
        await publicCards
          .getByLabel("Covered Discard pile 1, 8 of Clubs")
          .isVisible(),
      ).toBe(true);

      // Real dnd-kit gestures, including touch on Chromium and server acceptance.
      const queen = alice.page.getByRole("button", {
        name: "Hand Queen of Clubs",
      });
      await queen.evaluate((element) =>
        element.scrollIntoView({ block: "center" }),
      );
      const start = (await queen.boundingBox())!;
      // Use the always-exposed corner, not a center that can be overlapped.
      const x = start.x + 9;
      const y = start.y + 10;
      if (width < 1024) {
        const cdp = await alice.page.context().newCDPSession(alice.page);
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        await alice.page.getByLabel("Moving Queen of Clubs").waitFor();
        const target = alice.page.getByRole("button", {
          name: "Build pile build-1, next 12",
        });
        // Keep the compact destination clear of the sticky navigation header.
        await target.evaluate((element) =>
          element.scrollIntoView({ block: "center" }),
        );
        const end = (await target.boundingBox())!;
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            { x: end.x + end.width / 2, y: end.y + end.height / 2 },
          ],
        });
        await expect
          .poll(() => target.getAttribute("data-drop-hovered"))
          .toBe("true");
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await cdp.detach();
      } else {
        await alice.page.mouse.move(x, y);
        await alice.page.mouse.down();
        await alice.page.mouse.move(x + 10, y);
        await alice.page.getByLabel("Moving Queen of Clubs").waitFor();
        const target = alice.page.getByRole("button", {
          name: "Build pile build-1, next 12",
        });
        await target.scrollIntoViewIfNeeded();
        const end = (await target.boundingBox())!;
        await alice.page.mouse.move(
          end.x + end.width / 2,
          end.y + end.height / 2,
        );
        await expect
          .poll(() => target.getAttribute("data-drop-hovered"))
          .toBe("true");
        await alice.page.mouse.up();
      }
      await synced(alice, bob, 1);
      expect(alice.snapshot()!.state.center.buildPiles).toEqual([]);
      expect(await builds.getByLabel(/^Covered Build/).count()).toBe(0);
      expect(alice.snapshot()!.state.deck.recyclePile).toHaveLength(12);
      await tap(
        alice.page,
        alice.page.getByRole("button", { name: "Hand Ace of Clubs" }),
      );
      await tap(
        alice.page,
        alice.page.getByRole("button", { name: "New Build pile" }),
      );
      await synced(alice, bob, 2);
      expect(await builds.getByLabel(/^Covered Build/).count()).toBe(0);
      expect(alice.snapshot()!.state.byId[alice.id]!.hand.cards).toHaveLength(
        5,
      );
      expect(alice.snapshot()!.state.deck.recyclePile).toEqual([]);
      expect(alice.snapshot()!.state.deck.drawPile).toHaveLength(7);
      await tap(
        alice.page,
        alice.page.getByRole("button", { name: "Stock top Ace of Clubs" }),
      );
      await tap(
        alice.page,
        alice.page.getByRole("button", { name: "New Build pile" }),
      );
      await synced(alice, bob, 3);
      expect(alice.snapshot()!.state.center.buildPiles).toHaveLength(2);
      expect(await stock.getByText("Stock (1)", { exact: true }).count()).toBe(
        1,
      );
      expect(
        await stock.getByLabel("Covered Stock card", { exact: true }).count(),
      ).toBe(0);
      const discard = getValidMoves(alice.snapshot()!.state, alice.id)
        .canDiscard[0]!;
      await tap(
        alice.page,
        alice.page.locator(`[data-drag-source="hand:${discard.cardId}"]`),
      );
      await tap(
        alice.page,
        ownHistory.getByRole("button", {
          name: "Discard Hand to pile 1",
          exact: true,
        }),
      );
      await synced(alice, bob, 4);
      await alice.page.getByText("Turn: Bob", { exact: true }).waitFor();
      expect(await alice.page.locator("[data-drag-source]").count()).toBe(0);
      await tap(
        bob.page,
        bob.page.getByRole("button", { name: "Hand 9 of Clubs" }),
      );
      await tap(
        bob.page,
        bob.page.getByRole("button", {
          name: "Discard pile 2, empty",
          exact: true,
        }),
      );
      await synced(alice, bob, 5);
      await tap(
        alice.page,
        alice.page.getByRole("button", { name: "Stock top 2 of Clubs" }),
      );
      await tap(
        alice.page,
        alice.page
          .getByRole("button", { name: /^Build pile .*next 2$/ })
          .first(),
      );
      await synced(alice, bob, 6);
      await alice.page
        .getByRole("heading", { name: "Alice wins! (You)" })
        .waitFor();
      await bob.page
        .getByRole("heading", { name: "Alice wins!", exact: true })
        .waitFor();
      expect(alice.snapshot()!.state.byId[alice.id]!.stock.faceDown).toEqual(
        [],
      );
      expect(await stock.getByText("Stock (0)", { exact: true }).count()).toBe(
        1,
      );
      expect(await stock.getByLabel(/^Stock top/).count()).toBe(0);
      expect(
        await builds
          .getByLabel("Covered Build Ace of Clubs", { exact: true })
          .count(),
      ).toBe(1);
      expect(
        await ownHistory
          .getByRole("button", { name: "Close", exact: true })
          .isVisible(),
      ).toBe(true);
      expect(alice.errors).toEqual([]);
      expect(bob.errors).toEqual([]);
    } finally {
      await alice.close();
      await bob.close();
    }
  },
  30_000,
);

it.each([1440, 390])(
  "allows exceptional End Turn and names the no-moves fallback winner at %ipx",
  async (width) => {
    server.scenario("fallback");
    const alice = await client(width, "Alice");
    const bob = await client(width, "Bob");
    try {
      await lobby(alice, bob);
      await tap(
        alice.page,
        alice.page.getByRole("button", { name: "End Turn", exact: true }),
      );
      await synced(alice, bob, 1);
      await tap(
        bob.page,
        bob.page.getByRole("button", { name: "Hand Ace of Clubs" }),
      );
      await tap(
        bob.page,
        bob.page.getByRole("button", { name: "New Build pile" }),
      );
      await synced(alice, bob, 2);
      await alice.page
        .getByRole("heading", { name: "Bob wins!", exact: true })
        .waitFor();
      await bob.page
        .getByRole("heading", { name: "Bob wins! (You)" })
        .waitFor();
      expect(alice.snapshot()!.state.byId[bob.id]!.stock.faceDown).toHaveLength(
        1,
      );
      expect(
        await alice.page
          .getByRole("button", { name: "End Turn", exact: true })
          .count(),
      ).toBe(0);
      expect(alice.errors).toEqual([]);
      expect(bob.errors).toEqual([]);
    } finally {
      await alice.close();
      await bob.close();
    }
  },
  30_000,
);
