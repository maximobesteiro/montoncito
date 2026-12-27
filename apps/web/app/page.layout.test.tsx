// @vitest-environment node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { build } from "vite";

let browser: Browser;
let css: string;
let clientScript: string;
const nickname = "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW";
beforeAll(async () => {
  const from = fileURLToPath(new URL("./globals.css", import.meta.url));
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
      "process.env.NEXT_PUBLIC_SERVER_URL": '"https://home.test"',
    },
    esbuild: { jsx: "automatic", jsxDev: false },
    resolve: { alias: { "@": process.cwd() } },
    plugins: [
      {
        name: "controlled-home-navigation",
        enforce: "pre",
        resolveId(id) {
          if (id === "next/navigation") return "\0test-navigation";
          if (id === "next/link") return "\0test-link";
        },
        load(id) {
          if (id === "\0test-navigation")
            return "export const useRouter = () => ({push: path => window.homeNavigate(path)});";
          if (id === "\0test-link")
            return 'import {createElement} from "react"; export default function Link({children,...props}) { return createElement("a",props,children); }';
        },
      },
    ],
    build: {
      write: false,
      lib: {
        entry: fileURLToPath(
          new URL("./home.browser.fixture.tsx", import.meta.url),
        ),
        formats: ["iife"],
        name: "HomeFixture",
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

async function mountHome(page: Page) {
  await page.route("https://home.test/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div>',
    }),
  );
  await page.route("https://home.test/joker.svg", (route) =>
    route.fulfill({ path: "public/joker.svg", contentType: "image/svg+xml" }),
  );
  await page.route("https://home.test/fonts/coiny.woff2", (route) =>
    route.fulfill({
      path: "public/fonts/coiny.woff2",
      contentType: "font/woff2",
    }),
  );
  await page.route("https://home.test/profile", (route) =>
    route.fulfill({
      json: {
        clientId: route.request().headers()["x-client-id"],
        displayName: nickname,
        suggestions: ["Luna"],
        generation: "home-generation",
        revision: 0,
        updatedAt: "2026-10-19",
      },
    }),
  );
  await page.goto("https://home.test/");
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: clientScript });
  await page
    .getByRole("button", { name: `Edit nickname: ${nickname}` })
    .waitFor();
}

it("contains modal focus, blocks background interaction and restores the opener after Escape", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.setDefaultTimeout(3000);
  try {
    await mountHome(page);
    const opener = page.getByRole("button", {
      name: `Edit nickname: ${nickname}`,
    });
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Edit nickname" });
    const input = dialog.getByRole("textbox", { name: "Nickname" });
    expect(
      await input.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    expect(await dialog.evaluate((element) => element.matches(":modal"))).toBe(
      true,
    );
    const focused = () =>
      page.evaluate(() => document.activeElement?.textContent);
    for (const name of ["Shuffle", "Cancel", "Save"]) {
      await page.keyboard.press("Tab");
      expect(await focused()).toBe(name);
    }
    await page.keyboard.press("Tab");
    const close = dialog.getByRole("button", { name: "Close dialog" });
    expect(
      await close.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await page.keyboard.press("Tab");
    expect(
      await input.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await page
      .getByRole("button", { name: "Toggle theme" })
      .evaluate((element: HTMLElement) => element.focus());
    expect(
      await input.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await input.fill("Discard this draft");
    await page.keyboard.press("Escape");
    expect(await dialog.count()).toBe(0);
    expect(
      await opener.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await opener.click();
    expect(await input.inputValue()).toBe(nickname);
    await input.fill("Discard again");
    await close.click();
    expect(await dialog.count()).toBe(0);
    expect(
      await opener.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await opener.click();
    expect(await input.inputValue()).toBe(nickname);
  } finally {
    await page.close();
  }
});

it("keeps the perforated ticket end interactive and restores focus after dismissing rules by keyboard", async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  page.setDefaultTimeout(3000);
  try {
    await mountHome(page);
    const join = page.getByRole("button", { name: "Join a Game", exact: true });
    const ticket = (await join.boundingBox())!;
    await page.mouse.click(
      ticket.x + ticket.width * 0.9,
      ticket.y + ticket.height / 2,
    );
    const joinDialog = page.getByRole("dialog", { name: "Join a Game" });
    expect(
      await joinDialog
        .getByRole("textbox", { name: "Game ID" })
        .evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await page.keyboard.press("Tab");
    expect(
      await joinDialog
        .getByRole("button", { name: "Cancel" })
        .evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await page.keyboard.press("Tab");
    expect(
      await joinDialog
        .getByRole("button", { name: "Join", exact: true })
        .evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await page.keyboard.press("Escape");
    expect(await joinDialog.count()).toBe(0);
    expect(
      await join.evaluate((element) => element === document.activeElement),
    ).toBe(true);

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const rules = page.getByRole("button", {
      name: "How to Play",
      exact: true,
    });
    expect(
      await rules.evaluate(
        (element) =>
          element.matches(":focus-visible") &&
          getComputedStyle(element).outlineStyle === "solid",
      ),
    ).toBe(true);
    await page.keyboard.press("Enter");
    const rulesDialog = page.getByRole("dialog", { name: "How to Play" });
    await rulesDialog.getByRole("heading", { name: "Objective" }).waitFor();
    const rulesContent = rulesDialog.getByRole("region", {
      name: "Game rules",
    });
    const icon = rulesDialog.getByRole("button", { name: "Close dialog" });
    const close = rulesDialog.getByRole("button", {
      name: "Close",
      exact: true,
    });
    const controls = await Promise.all([
      icon.boundingBox(),
      close.boundingBox(),
    ]);
    await page.keyboard.press("Tab");
    expect(
      await rulesContent.evaluate(
        (element) =>
          element === document.activeElement &&
          element.matches(":focus-visible"),
      ),
    ).toBe(true);
    await page.keyboard.press("End");
    await page.waitForFunction(
      () => (document.activeElement?.scrollTop ?? 0) > 0,
    );
    expect(
      await Promise.all([icon.boundingBox(), close.boundingBox()]),
    ).toEqual(controls);
    expect(controls[0]!.x + controls[0]!.width).toBeLessThan(320);
    expect(controls[1]!.y + controls[1]!.height).toBeLessThan(640);
    await page.keyboard.press("Escape");
    expect(await rulesDialog.count()).toBe(0);
    expect(
      await rules.evaluate((element) => element === document.activeElement),
    ).toBe(true);
  } finally {
    await page.close();
  }
});

it.each(["light", "dark"] as const)(
  "uses Bubblegum for all three Home dialogs in %s mode",
  async (colorScheme) => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 640 },
      colorScheme,
    });
    page.setDefaultTimeout(3000);
    try {
      await mountHome(page);
      const dark = colorScheme === "dark";
      const ink = dark ? "rgb(255, 243, 204)" : "rgb(34, 19, 27)";
      const surface = dark ? "rgb(72, 36, 59)" : "rgb(255, 243, 204)";
      const outline = dark ? "rgb(255, 173, 202)" : ink;
      for (const [title, opener, primary] of [
        ["Join a Game", "Join a Game", "Join"],
        ["How to Play", "How to Play", undefined],
        ["Edit nickname", `Edit nickname: ${nickname}`, "Save"],
      ] as const) {
        await page.getByRole("button", { name: opener, exact: true }).click();
        await page.mouse.move(2, 2);
        const dialog = page.getByRole("dialog", { name: title });
        expect(
          await dialog.evaluate((element) => {
            const style = getComputedStyle(element);
            return [
              style.backgroundColor,
              style.color,
              style.borderTopColor,
              style.borderRadius,
              style.boxShadow,
            ];
          }),
        ).toEqual([surface, ink, outline, "0px", `${outline} 8px 8px 0px 0px`]);
        const secondary = dialog.getByRole("button", {
          name: primary ? "Cancel" : "Close",
          exact: true,
        });
        const colors = (element: Element) => {
          const style = getComputedStyle(element);
          return [style.backgroundColor, style.color];
        };
        expect(await secondary.evaluate(colors)).toEqual([surface, ink]);
        const secondaryBox = (await secondary.boundingBox())!;
        if (primary) {
          const action = dialog.getByRole("button", {
            name: primary,
            exact: true,
          });
          expect(await action.evaluate(colors)).toEqual([outline, surface]);
          const actionBox = (await action.boundingBox())!;
          expect(secondaryBox.x + secondaryBox.width).toBeLessThan(actionBox.x);
          expect(secondaryBox.y).toBe(actionBox.y);
        } else {
          const icon = (await dialog
            .getByRole("button", { name: "Close dialog" })
            .boundingBox())!;
          expect(secondaryBox.x + secondaryBox.width).toBe(icon.x + icon.width);
        }
        await secondary.click();
      }
    } finally {
      await page.close();
    }
  },
);

it("keeps Bubblegum local to Home and follows the selected display mode across navigation", async () => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.setDefaultTimeout(3000);
  try {
    await mountHome(page);
    const theme = page.getByRole("button", { name: "Toggle theme" });
    const header = page.getByRole("banner");
    const footer = page.getByRole("contentinfo");
    const backgrounds = () =>
      Promise.all(
        [header, footer].map((landmark) =>
          landmark.evaluate(
            (element) => getComputedStyle(element).backgroundColor,
          ),
        ),
      );
    const pink = "rgb(255, 173, 202)";
    const plum = "rgb(38, 20, 35)";
    const brand = header.getByRole("link", { name: "Montoncito" });
    expect(await brand.isVisible()).toBe(false);
    expect(await backgrounds()).toEqual([pink, pink]);
    await theme.click();
    await page.getByRole("option", { name: "Dark" }).click();
    expect(await backgrounds()).toEqual([plum, plum]);
    expect(
      await footer
        .getByRole("link")
        .evaluate((el) => getComputedStyle(el).color),
    ).toBe("rgb(255, 243, 204)");
    expect(
      await page
        .getByRole("heading", { name: "Montoncito" })
        .evaluate((el) => getComputedStyle(el).color),
    ).toBe(pink);
    const ticket = page.getByRole("button", { name: "Join a Game" });
    expect(
      await ticket.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgb(72, 36, 59)");
    await page.evaluate(() => window.homeNavigate("/other"));
    await page.getByText("Another page").waitFor();
    expect(await brand.isVisible()).toBe(true);
    expect(await brand.getAttribute("href")).toBe("/");
    expect(await backgrounds()).toEqual(["rgb(10, 10, 10)", "rgb(10, 10, 10)"]);
    await page.evaluate(() => window.homeNavigate("/"));
    await page.getByRole("heading", { name: "Montoncito" }).waitFor();
    expect(await brand.isVisible()).toBe(false);
    expect(await backgrounds()).toEqual([plum, plum]);
    await theme.click();
    expect(
      await page.getByRole("option", { name: "Dark", selected: true }).count(),
    ).toBe(1);
    await page.getByRole("option", { name: "Light" }).click();
    expect(await backgrounds()).toEqual([pink, pink]);
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await backgrounds()).toEqual([pink, pink]);
    await theme.click();
    await page.getByRole("option", { name: "System" }).click();
    expect(await backgrounds()).toEqual([plum, plum]);
  } finally {
    await page.close();
  }
});

it.each([320, 360, 390, 768])(
  "places the nickname and mode at opposite ends of the Home header at %ipx",
  async (width) => {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    page.setDefaultTimeout(3000);
    try {
      await mountHome(page);
      const header = page.getByRole("banner");
      const edit = header.getByRole("button", {
        name: `Edit nickname: ${nickname}`,
      });
      const theme = header.getByRole("button", { name: "Toggle theme" });
      const boxes = await Promise.all([
        edit.boundingBox(),
        theme.boundingBox(),
      ]);
      const [e, t] = boxes.map((box) => {
        expect(box).not.toBeNull();
        return box!;
      });
      expect(e!.x).toBeGreaterThanOrEqual(0);
      expect(e!.x).toBeLessThanOrEqual(16);
      expect(width - t!.x - t!.width).toBe(e!.x);
      expect(e!.x + e!.width).toBeLessThanOrEqual(t!.x);
      expect(
        Math.abs(e!.y + e!.height / 2 - t!.y - t!.height / 2),
      ).toBeLessThan(2);
      expect(t!.x + t!.width).toBeLessThanOrEqual(width);
      expect(e!.width).toBeGreaterThanOrEqual(44);
      expect(e!.height).toBe(44);
      expect(t!.width).toBe(44);
      expect(t!.height).toBe(44);
      expect(await theme.textContent()).toBe("");
      expect(await theme.locator("svg").isVisible()).toBe(true);
      expect(await edit.locator("svg").isVisible()).toBe(true);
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
      await theme.click();
      await page.getByRole("option", { name: "Dark" }).click();
      expect(await page.locator("html").getAttribute("class")).toContain(
        "dark",
      );
      await edit.click();
      expect(
        await page.getByRole("textbox", { name: "Nickname" }).inputValue(),
      ).toBe(nickname);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      expect(
        await edit.evaluate((element) => element === document.activeElement),
      ).toBe(true);
    } finally {
      await page.close();
    }
  },
);

it("discards backdrop drafts but prevents backdrop/Escape dismissal and repeated Enter while saving", async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  page.setDefaultTimeout(3000);
  try {
    await mountHome(page);
    const opener = page.getByRole("button", {
      name: `Edit nickname: ${nickname}`,
    });
    await opener.click();
    await page.getByRole("textbox", { name: "Nickname" }).fill("Discard");
    await page.mouse.click(2, 2);
    expect(await page.getByRole("dialog").count()).toBe(0);
    expect(
      await opener.evaluate((element) => element === document.activeElement),
    ).toBe(true);
    await opener.click();
    const input = page.getByRole("textbox", { name: "Nickname" });
    expect(await input.inputValue()).toBe(nickname);
    let requests = 0;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("https://home.test/profile", async (route) => {
      requests += 1;
      await pending;
      await route.fulfill({
        json: {
          clientId: route.request().headers()["x-client-id"],
          displayName: "Sol",
          suggestions: ["Luna"],
          generation: "home-generation",
          revision: 1,
          updatedAt: "2026-10-19",
        },
      });
    });
    await input.fill("  Sol  ");
    await input.press("Enter");
    await page.getByRole("button", { name: "Saving..." }).waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.mouse.click(2, 2);
    expect(
      await page.getByRole("dialog", { name: "Edit nickname" }).count(),
    ).toBe(1);
    expect(
      await page
        .getByRole("button", { name: "Cancel", exact: true })
        .isDisabled(),
    ).toBe(true);
    expect(
      await page.getByRole("button", { name: "Close dialog" }).isDisabled(),
    ).toBe(true);
    expect(requests).toBe(1);
    release();
    await page.getByRole("button", { name: "Edit nickname: Sol" }).waitFor();
    expect(await page.getByRole("dialog").count()).toBe(0);
  } finally {
    await page.close();
  }
});

it("removes the modal and releases the background on navigation even while a save response is delayed", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.setDefaultTimeout(3000);
  try {
    await mountHome(page);
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("https://home.test/profile", async (route) => {
      if (route.request().method() === "PATCH") await pending;
      await route.fulfill({
        json: {
          clientId: route.request().headers()["x-client-id"],
          displayName: "Accepted after navigation",
          suggestions: ["Luna"],
          generation: "home-generation",
          revision: 1,
          updatedAt: "2026-10-19",
        },
      });
    });
    await page.getByRole("button", { name: /^Edit nickname:/ }).click();
    await page
      .getByRole("textbox", { name: "Nickname" })
      .fill("Accepted after navigation");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Saving..." }).waitFor();
    await page.evaluate(() => window.homeNavigate("/other"));
    await page.getByText("Another page").waitFor();
    expect(await page.getByRole("dialog").count()).toBe(0);
    expect(
      await page.getByRole("button", { name: /^Edit nickname:/ }).count(),
    ).toBe(0);
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await page.getByRole("option", { name: "Light" }).click();
    release();
    await page.waitForFunction(() => {
      const id = localStorage.getItem("montoncito:clientId");
      return (
        localStorage.getItem(`montoncito:nickname:${id}`) ===
        "Accepted after navigation"
      );
    });
    await page.evaluate(() => window.homeNavigate("/"));
    await page
      .getByRole("button", { name: "Edit nickname: Accepted after navigation" })
      .waitFor();
    expect(await page.getByRole("dialog").count()).toBe(0);
  } finally {
    await page.close();
  }
});
