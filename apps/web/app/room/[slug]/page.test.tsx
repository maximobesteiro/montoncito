// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

const harness = vi.hoisted(() => ({
  handler: undefined as ((event: unknown) => void) | undefined,
  connect: vi.fn(),
  disconnect: vi.fn(),
  apiFetch: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn() },
  showToast: vi.fn(),
  sendChat: vi.fn(),
  connected: true,
  slug: "sample-room",
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: harness.slug }),
  useRouter: () => harness.router,
}));
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  getOrCreateClientId: () => "player-1",
  apiFetch: harness.apiFetch,
}));
vi.mock("@/lib/socket-client", () => ({
  getSocketClient: () => ({
    connect: harness.connect,
    disconnect: harness.disconnect,
    on: (handler: (event: unknown) => void) => {
      harness.handler = handler;
      return () => {
        harness.handler = undefined;
      };
    },
    sendChat: harness.sendChat,
    get isConnected() {
      return harness.connected;
    },
  }),
}));
vi.mock("@/components/ToastProvider", () => ({
  useToast: () => ({ showToast: harness.showToast }),
}));

import WaitingRoomPage from "./page";
import Home from "../../page";
import { ApiHttpError } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";
import type { GuestProfile } from "@/lib/guest-profile";
import { saveRoomSettings } from "@/lib/room-settings-storage";

let profile: GuestProfile;
let lobby: {
  id: string;
  slug: string;
  ownerId: string;
  hostHandoffPending?: true;
  status: string;
  visibility: string;
  maxPlayers: number;
  players: Array<{
    id: string;
    displayName: string;
    isOwner: boolean;
    isReady: boolean;
    reconnectMsRemaining?: number;
  }>;
  gameConfig: { discardPiles: number };
  createdAt: string;
};

beforeEach(() => {
  vi.stubGlobal("PointerEvent", MouseEvent);
  vi.stubGlobal(
    "navigator",
    Object.assign(Object.create(navigator), {
      locks: {
        request: async (_name: string, callback: () => Promise<unknown>) =>
          callback(),
      },
    }),
  );
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  harness.connected = true;
  harness.slug = "sample-room";
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  Element.prototype.scrollIntoView = vi.fn();
  harness.handler = undefined;
  profile = {
    clientId: "player-1",
    displayName: "Alice",
    generation: crypto.randomUUID(),
    revision: 0,
    suggestions: [],
    updatedAt: "2024-01-01",
  };
  lobby = {
    id: "room-1",
    slug: "sample-room",
    ownerId: "player-1",
    status: "open",
    visibility: "public",
    maxPlayers: 4,
    players: [
      {
        id: "player-1",
        displayName: "Alice",
        isOwner: true,
        isReady: false,
      },
    ],
    gameConfig: { discardPiles: 3 },
    createdAt: "2024-01-01",
  };
  harness.apiFetch
    .mockReset()
    .mockImplementation(async (url: string, options) => {
      if (url === "/profile") {
        if (options?.method === "PATCH")
          profile = {
            ...profile,
            displayName: JSON.parse(options.body).displayName.trim(),
            revision: profile.revision + 1,
          };
        return profile;
      }
      return {
        ...lobby,
        ...(url.endsWith("/join") ? { wsJoinToken: "token" } : {}),
      };
    });
});

function mountLobby() {
  return render(
    <ThemeProvider>
      <AppShell>
        <WaitingRoomPage />
      </AppShell>
    </ThemeProvider>,
  );
}

it("renders exactly the configured ordered seats and follows live occupancy, names and readiness", async () => {
  mountLobby();
  const seats = await screen.findByRole("list", { name: "Player seats" });
  expect(within(seats).getAllByRole("listitem")).toHaveLength(4);
  expect(within(seats).getAllByText("Open seat")).toHaveLength(3);
  expect(within(seats).getByText("You")).toBeTruthy();
  expect(within(seats).getByText("Host")).toBeTruthy();
  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        maxPlayers: 3,
        players: [
          ...lobby.players,
          {
            id: "player-2",
            displayName: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
            isOwner: false,
            isReady: false,
          },
        ],
      },
    }),
  );
  expect(screen.getByText("2/3 players")).toBeTruthy();
  expect(within(seats).getAllByRole("listitem")).toHaveLength(3);
  expect(within(seats).getAllByRole("listitem")[1]?.textContent).toContain(
    "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
  );
  expect(within(seats).getByText("Waiting")).toBeTruthy();
  expect(seats.textContent).not.toContain("player-");
  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: { ...lobby, maxPlayers: 2 },
    }),
  );
  expect(within(seats).getAllByRole("listitem")).toHaveLength(2);
  expect(within(seats).getAllByText("Open seat")).toHaveLength(1);
});

it("shows each countdown on its seat and announces the host handoff beside Start game", async () => {
  const alice = { ...lobby.players[0]!, isOwner: false, isReady: true };
  const bob = {
    id: "player-2",
    displayName: "Bob",
    isOwner: true,
    isReady: false,
  };
  const carla = {
    id: "player-3",
    displayName: "Carla",
    isOwner: false,
    isReady: true,
  };
  lobby.ownerId = bob.id;
  lobby.players = [bob, carla, alice];
  mountLobby();
  const seats = await screen.findByRole("list", { name: "Player seats" });

  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        players: [
          { ...bob, reconnectMsRemaining: 5_000 },
          { ...carla, reconnectMsRemaining: 3_000 },
          alice,
        ],
      },
    }),
  );
  const [hostSeat, otherSeat] = within(seats).getAllByRole("listitem");
  expect(hostSeat?.textContent).toContain("BobHostDisconnected · 5s");
  expect(otherSeat?.textContent).toContain("CarlaDisconnected · 3s");
  expect(screen.getByText(/Waiting for Bob to reconnect/)).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "✓ Ready" })
      .getAttribute("aria-pressed"),
  ).toBe("true");

  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        ownerId: alice.id,
        players: [
          { ...carla, isReady: false, reconnectMsRemaining: 1_000 },
          { ...alice, isOwner: true, isReady: false },
        ],
      },
    }),
  );
  expect(within(seats).queryByText("Bob")).toBeNull();
  expect(within(seats).getByText("Disconnected · 1s")).toBeTruthy();
  expect(screen.getByText("You’re now the host.")).toBeTruthy();
  const start = screen.getByRole<HTMLButtonElement>("button", {
    name: "Start game",
  });
  expect(start.disabled).toBe(true);
});

it("announces the host when a provisional handoff is confirmed with the same owner ID", async () => {
  lobby.hostHandoffPending = true;
  lobby.players[0]!.isOwner = false;
  mountLobby();
  await screen.findByRole("button", { name: "I’m ready!" });
  expect(screen.queryByRole("button", { name: "Start game" })).toBeNull();
  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        hostHandoffPending: undefined,
        players: [{ ...lobby.players[0], isOwner: true }],
      },
    }),
  );
  expect(screen.getByText("You’re now the host.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Start game" })).toBeTruthy();
});

it("keeps the host action with Players, gates readiness live and never starts automatically or waits for open seats", async () => {
  mountLobby();
  const players = await screen.findByRole("region", { name: "Players" });
  const start = within(players).getByRole("button", {
    name: "Start game",
  }) as HTMLButtonElement;
  expect(start.disabled).toBe(true);
  expect(within(players).getByRole("status").textContent).toContain(
    "Invite a friend",
  );
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: false,
  });
  act(() => harness.handler?.({ type: "ROOM_UPDATED", room: { ...lobby } }));
  expect(start.disabled).toBe(true);
  expect(within(players).getByRole("status").textContent).toContain(
    "Waiting for Bob",
  );
  lobby.players[1]!.isReady = true;
  act(() => harness.handler?.({ type: "ROOM_UPDATED", room: { ...lobby } }));
  expect(start.disabled).toBe(false);
  expect(within(players).getByRole("status").textContent).toContain("Everyone");
  expect(
    harness.apiFetch.mock.calls.some(([url]) => url.endsWith("/start")),
  ).toBe(false);
  fireEvent.click(start);
  await waitFor(() =>
    expect(harness.apiFetch).toHaveBeenCalledWith(
      "/rooms/room-1/start",
      expect.objectContaining({ method: "POST" }),
    ),
  );
});

it("lets guests toggle confirmed readiness once while pending, recover rejection, and wait for the host", async () => {
  lobby.ownerId = "player-2";
  lobby.players = [
    { id: "player-2", displayName: "Bob", isOwner: true, isReady: false },
    { id: "player-1", displayName: "Alice", isOwner: false, isReady: false },
  ];
  mountLobby();
  const ready = await screen.findByRole("button", { name: "I’m ready!" });
  const api = harness.apiFetch.getMockImplementation()!;
  const pending = deferred<typeof lobby>();
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/ready") ? pending.promise : api(url, options),
  );
  fireEvent.click(ready);
  fireEvent.click(ready);
  expect((ready as HTMLButtonElement).disabled).toBe(true);
  expect(ready.getAttribute("aria-pressed")).toBe("false");
  expect(
    harness.apiFetch.mock.calls.filter(([url]) => url.endsWith("/ready")),
  ).toHaveLength(1);
  await act(async () => pending.reject(new Error("Ready rejected")));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("Ready rejected"),
  );
  harness.apiFetch.mockImplementation(async (url, options) => {
    if (url.endsWith("/ready")) {
      lobby = {
        ...lobby,
        players: lobby.players.map((p) =>
          p.id === "player-1"
            ? { ...p, isReady: JSON.parse(options.body).ready }
            : p,
        ),
      };
      return lobby;
    }
    return api(url, options);
  });
  fireEvent.click(screen.getByRole("button", { name: "I’m ready!" }));
  const unready = await screen.findByRole("button", { name: "✓ Ready" });
  expect(unready.getAttribute("aria-pressed")).toBe("true");
  expect(
    screen.getByRole("status", { name: "Readiness" }).textContent,
  ).toContain("Waiting for the host");
  expect(screen.queryByRole("button", { name: "Start game" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
  fireEvent.click(unready);
  await screen.findByRole("button", { name: "I’m ready!" });
  expect(
    harness.apiFetch.mock.calls
      .filter(([url]) => url.endsWith("/ready"))
      .at(-1)?.[1].body,
  ).toBe('{"ready":false}');
});

it("prevents duplicate starts, recovers a rejection and navigates after confirmed start", async () => {
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: true,
  });
  mountLobby();
  const start = await screen.findByRole("button", { name: "Start game" });
  const api = harness.apiFetch.getMockImplementation()!;
  const pending = deferred<typeof lobby>();
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/start") ? pending.promise : api(url, options),
  );
  act(() => {
    fireEvent.click(start);
    fireEvent.click(start);
  });
  expect((start as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Starting…" })).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Chat message" }), {
    target: { value: "Still here" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(harness.sendChat).toHaveBeenCalledWith("Still here");
  expect(
    harness.apiFetch.mock.calls.filter(([url]) => url.endsWith("/start")),
  ).toHaveLength(1);
  await act(async () => pending.reject(new Error("Start rejected")));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("Start rejected"),
  );
  harness.apiFetch.mockImplementation(async (url, options) => {
    if (url.endsWith("/start"))
      lobby = {
        ...lobby,
        status: "in_progress",
        gameId: "game-1",
      } as typeof lobby;
    return api(url, options);
  });
  fireEvent.click(screen.getByRole("button", { name: "Start game" }));
  await waitFor(() =>
    expect(harness.router.push).toHaveBeenCalledWith("/game/room-1"),
  );
});

it("confirms named host-only removal, supports cancel, pending, rejection and live departures", async () => {
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: false,
  });
  mountLobby();
  fireEvent.click(await screen.findByRole("button", { name: "Remove Bob" }));
  expect(screen.getByRole("dialog").textContent).toContain("Bob");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(
    harness.apiFetch.mock.calls.some(([url]) => url.includes("/kick/")),
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Remove Bob" }));
  const pending = deferred<typeof lobby>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url.includes("/kick/") ? pending.promise : api(url, options),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(
    (screen.getByRole("button", { name: "Removing…" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  await act(async () => pending.reject(new Error("Removal rejected")));
  expect(screen.getByRole("dialog").textContent).toContain("Removal rejected");
  expect(
    (screen.getByRole("button", { name: "Remove" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: { ...lobby, players: lobby.players.slice(0, 1) },
    }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "Remove Bob" })).toBeNull();
});

it("removes the confirmed target after success and keeps the remaining seats available", async () => {
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: true,
  });
  mountLobby();
  fireEvent.click(await screen.findByRole("button", { name: "Remove Bob" }));
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation(async (url, options) => {
    if (url === "/rooms/room-1/kick/player-2")
      lobby = {
        ...lobby,
        players: lobby.players.filter((p) => p.id !== "player-2"),
      };
    return api(url, options);
  });
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(harness.apiFetch).toHaveBeenCalledWith(
    "/rooms/room-1/kick/player-2",
    expect.objectContaining({ method: "POST" }),
  );
  expect(screen.queryByText("Bob")).toBeNull();
  expect(screen.getAllByText("Open seat")).toHaveLength(3);
  expect(
    (screen.getByRole("button", { name: "Start game" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});

it("offers labeled single choices and saves only server-confirmed settings without overlapping requests", async () => {
  let confirm: (value: typeof lobby) => void = () => {};
  const original = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url === "/rooms/room-1" && options?.method === "PATCH")
      return new Promise((resolve) => {
        confirm = resolve;
      });
    return original(url, options);
  });
  mountLobby();
  const visibility = within(
    await screen.findByRole("group", { name: "Visibility" }),
  );
  expect(
    (visibility.getByRole("radio", { name: "Public" }) as HTMLInputElement)
      .checked,
  ).toBe(true);
  fireEvent.click(visibility.getByRole("radio", { name: "Private" }));
  expect(harness.apiFetch).toHaveBeenCalledWith(
    "/rooms/room-1",
    expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({ visibility: "private" }),
    }),
  );
  expect(
    (visibility.getByRole("radio", { name: "Public" }) as HTMLInputElement)
      .checked,
  ).toBe(true);
  for (const radio of screen.getAllByRole("radio"))
    expect(radio.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(
    within(screen.getByRole("group", { name: "Discard piles" })).getByRole(
      "radio",
      { name: "1" },
    ),
  );
  expect(
    harness.apiFetch.mock.calls.filter(
      ([, options]) => options?.method === "PATCH",
    ),
  ).toHaveLength(1);
  await act(async () => confirm({ ...lobby, visibility: "private" }));
  expect(
    (visibility.getByRole("radio", { name: "Private" }) as HTMLInputElement)
      .checked,
  ).toBe(true);
  expect(
    (
      within(screen.getByRole("group", { name: "Max players" })).getByRole(
        "radio",
        { name: "4" },
      ) as HTMLInputElement
    ).checked,
  ).toBe(true);
  expect(
    (
      within(screen.getByRole("group", { name: "Discard piles" })).getByRole(
        "radio",
        { name: "3" },
      ) as HTMLInputElement
    ).checked,
  ).toBe(true);
});

it("reconciles an uncertain settings save before allowing a retry", async () => {
  const original = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation(async (url, options) => {
    if (url === "/rooms/room-1" && options?.method === "PATCH") {
      lobby = { ...lobby, gameConfig: { discardPiles: 2 } };
      throw new Error("Response lost");
    }
    return original(url, options);
  });
  mountLobby();
  const discards = within(
    await screen.findByRole("group", { name: "Discard piles" }),
  );
  fireEvent.click(discards.getByRole("radio", { name: "2" }));
  await waitFor(() =>
    expect(
      (discards.getByRole("radio", { name: "2" }) as HTMLInputElement).checked,
    ).toBe(true),
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "Review the current settings",
  );
  expect(
    (discards.getByRole("radio", { name: "1" }) as HTMLInputElement).disabled,
  ).toBe(false);
});

it("prevents capacity below occupancy and keeps confirmed values on rejection for an explicit retry", async () => {
  lobby.players.push(
    { id: "player-2", displayName: "Bob", isOwner: false, isReady: true },
    { id: "player-3", displayName: "Caro", isOwner: false, isReady: false },
  );
  const original = harness.apiFetch.getMockImplementation()!;
  let reject = true;
  harness.apiFetch.mockImplementation(async (url, options) => {
    if (url === "/rooms/room-1" && options?.method === "PATCH") {
      if (reject) {
        reject = false;
        throw new ApiHttpError(409, "Capacity changed. Try again.");
      }
      lobby = { ...lobby, ...JSON.parse(options.body) };
      return lobby;
    }
    return original(url, options);
  });
  mountLobby();
  const capacity = within(
    await screen.findByRole("group", { name: "Max players" }),
  );
  expect(
    (capacity.getByRole("radio", { name: "2" }) as HTMLInputElement).disabled,
  ).toBe(true);
  fireEvent.click(capacity.getByRole("radio", { name: "3" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Capacity changed",
  );
  expect(
    (capacity.getByRole("radio", { name: "4" }) as HTMLInputElement).checked,
  ).toBe(true);
  fireEvent.click(capacity.getByRole("radio", { name: "3" }));
  await waitFor(() =>
    expect(
      (capacity.getByRole("radio", { name: "3" }) as HTMLInputElement).checked,
    ).toBe(true),
  );
  expect(screen.queryByRole("alert")).toBeNull();
  await act(async () =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        players: lobby.players.slice(0, 2),
      },
    }),
  );
  expect(
    (capacity.getByRole("radio", { name: "2" }) as HTMLInputElement).disabled,
  ).toBe(false);
});

it("shows guests read-only selected choices that update live without changing readiness", async () => {
  lobby.ownerId = "player-2";
  lobby.players = [
    { id: "player-2", displayName: "Bob", isOwner: true, isReady: false },
    { id: "player-1", displayName: "Alice", isOwner: false, isReady: true },
  ];
  mountLobby();
  const visibility = await screen.findByRole("group", { name: "Visibility" });
  expect(within(visibility).queryByRole("radio")).toBeNull();
  expect(visibility.textContent).toContain("Public (selected)");
  expect(
    screen
      .getByRole("button", { name: "✓ Ready" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  await act(async () =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        visibility: "private",
        maxPlayers: 2,
        gameConfig: { discardPiles: 1 },
      },
    }),
  );
  expect(visibility.textContent).toContain("Private (selected)");
  expect(
    screen.getByRole("group", { name: "Max players" }).textContent,
  ).toContain("2 (selected)");
  expect(
    screen.getByRole("group", { name: "Discard piles" }).textContent,
  ).toContain("1 (selected)");
  expect(
    screen
      .getByRole("button", { name: "✓ Ready" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(
    harness.apiFetch.mock.calls.some(
      ([, options]) => options?.method === "PATCH",
    ),
  ).toBe(false);
});

it.each([false, true])(
  "preserves remembered host settings and Casual entry's server-owned exception (casual=%s)",
  async (casual) => {
    saveRoomSettings("sample-room", {
      visibility: "private",
      maxPlayers: 2,
      discardPiles: 1,
    });
    if (casual)
      sessionStorage.setItem(
        "montoncito:casual-destination:player-1",
        JSON.stringify({ id: "room-1", slug: "sample-room" }),
      );
    const original = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation(async (url, options) => {
      if (url === "/rooms/room-1" && options?.method === "PATCH") {
        lobby = { ...lobby, ...JSON.parse(options.body) };
        return lobby;
      }
      return original(url, options);
    });
    mountLobby();
    const visibility = within(
      await screen.findByRole("group", { name: "Visibility" }),
    );
    expect(
      (
        visibility.getByRole("radio", {
          name: casual ? "Public" : "Private",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(
      (
        within(screen.getByRole("group", { name: "Discard piles" })).getByRole(
          "radio",
          { name: casual ? "3" : "1" },
        ) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(
      harness.apiFetch.mock.calls.some(
        ([, options]) => options?.method === "PATCH",
      ),
    ).toBe(!casual);
  },
);

it("does not reapply remembered settings or reset Ready when a host refreshes mid-grace", async () => {
  saveRoomSettings(lobby.slug, {
    visibility: "private",
    maxPlayers: 2,
    discardPiles: 1,
  });
  lobby.players[0]!.reconnectMsRemaining = 4_000;
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: true,
  });
  mountLobby();
  await waitFor(() => expect(harness.connect).toHaveBeenCalled());
  expect(screen.getByText("Ready")).toBeTruthy();
  expect(
    harness.apiFetch.mock.calls.some(
      ([, options]) => options?.method === "PATCH",
    ),
  ).toBe(false);
});

it("remembers confirmed host choices for a later Lobby recreation", async () => {
  const original = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation(async (url, options) => {
    if (url === "/rooms/room-1" && options?.method === "PATCH") {
      lobby = { ...lobby, ...JSON.parse(options.body) };
      return lobby;
    }
    return original(url, options);
  });
  const first = mountLobby();
  fireEvent.click(
    within(
      await screen.findByRole("group", { name: "Discard piles" }),
    ).getByRole("radio", { name: "2" }),
  );
  await waitFor(() =>
    expect(
      (
        within(screen.getByRole("group", { name: "Discard piles" })).getByRole(
          "radio",
          { name: "2" },
        ) as HTMLInputElement
      ).checked,
    ).toBe(true),
  );
  first.unmount();
  lobby = { ...lobby, gameConfig: { discardPiles: 3 } };
  mountLobby();
  const discards = within(
    await screen.findByRole("group", { name: "Discard piles" }),
  );
  expect(
    (discards.getByRole("radio", { name: "2" }) as HTMLInputElement).checked,
  ).toBe(true);
});

it("does not submit settings while the host is starting the match", async () => {
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: true,
  });
  const original = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url.endsWith("/start")) return new Promise(() => {});
    return original(url, options);
  });
  mountLobby();
  fireEvent.click(await screen.findByRole("button", { name: "Start game" }));
  fireEvent.click(
    within(screen.getByRole("group", { name: "Visibility" })).getByRole(
      "radio",
      { name: "Private" },
    ),
  );
  expect(
    harness.apiFetch.mock.calls.some(
      ([, options]) => options?.method === "PATCH",
    ),
  ).toBe(false);
});

it("offers one accessible Lobby brand and a full-code ticket that reports copy failure and retry success", async () => {
  const writeText = vi
    .fn()
    .mockRejectedValueOnce(new Error("denied"))
    .mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  expect(screen.getByRole("heading", { name: "Lobby", level: 1 })).toBeTruthy();
  expect(screen.queryByText("Room #room")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Montoncito: return Home" }),
  ).toBeTruthy();
  const ticket = screen.getByRole("button", {
    name: /Copy invite link.*sample-room/,
  });
  fireEvent.click(ticket);
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("Couldn't copy"),
  );
  fireEvent.click(ticket);
  await waitFor(() =>
    expect(screen.getByText("Invitation copied.")).toBeTruthy(),
  );
  expect(writeText).toHaveBeenLastCalledWith(
    `${window.location.origin}/room/sample-room`,
  );
});

it("replaces a copy failure when an earlier clipboard write succeeds later", async () => {
  let confirmFirstCopy!: () => void;
  const firstCopy = new Promise<void>((resolve) => {
    confirmFirstCopy = resolve;
  });
  const writeText = vi
    .fn()
    .mockReturnValueOnce(firstCopy)
    .mockRejectedValueOnce(new Error("denied"));
  Object.assign(navigator, { clipboard: { writeText } });
  mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  const ticket = screen.getByRole("button", { name: /Copy invite link/ });

  fireEvent.click(ticket);
  fireEvent.click(ticket);
  await screen.findByRole("alert");
  await act(async () => confirmFirstCopy());

  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("Invitation copied.")).toBeTruthy();
});

it("opens the nickname editor from the host header and keeps You as plain text", async () => {
  mountLobby();
  const header = within(screen.getByRole("banner"));
  const edit = await header.findByRole("button", {
    name: "Edit nickname: Alice",
  });
  const seats = within(screen.getByRole("list", { name: "Player seats" }));
  expect(seats.queryByRole("button", { name: /Edit nickname/ })).toBeNull();
  fireEvent.click(seats.getByText("You"));
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(edit);
  expect(screen.getAllByRole("dialog", { name: "Edit nickname" })).toHaveLength(
    1,
  );
  expect(
    (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
      .value,
  ).toBe("Alice");
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), {
    target: { value: "One session" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(edit);
  expect(
    (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
      .value,
  ).toBe("Alice");
  expect(screen.getByText("Host")).toBeTruthy();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("saves canonical names for an already-ready guest in header and row without changing readiness", async () => {
  lobby.ownerId = "player-2";
  lobby.players = [
    { id: "player-2", displayName: "Bob", isOwner: true, isReady: false },
    { id: "player-1", displayName: "Alice", isOwner: false, isReady: true },
  ];
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), {
    target: { value: "  Sol  " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("button", { name: "Edit nickname: Sol" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    within(screen.getByRole("list", { name: "Player seats" })).getByText("Sol"),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "✓ Ready" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(
    harness.apiFetch.mock.calls.filter(([url]) => url.endsWith("/ready")),
  ).toHaveLength(0);
  expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Sol");
});

it("shows authoritative roster renames even before a delayed profile save response", async () => {
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  const pending = deferred<GuestProfile>();
  harness.apiFetch.mockReturnValue(pending.promise);
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), {
    target: { value: "Sol" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        players: lobby.players.map((player) => ({
          ...player,
          displayName: "Sol",
        })),
      },
    }),
  );
  expect(
    within(screen.getByRole("list", { name: "Player seats" })).getByText("Sol"),
  ).toBeTruthy();
  await act(async () =>
    pending.resolve({ ...profile, displayName: "Sol", revision: 1 }),
  );
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

it("keeps a cross-tab draft, shows the latest confirmation and requires explicit stale-save retry", async () => {
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  const input = screen.getByRole("textbox", { name: "Nickname" });
  fireEvent.change(input, { target: { value: "My draft" } });
  profile = { ...profile, displayName: "Luna", revision: 1 };
  act(() => {
    localStorage.setItem(
      "montoncito:profile:player-1",
      JSON.stringify(profile),
    );
    window.dispatchEvent(
      new StorageEvent("storage", { key: "montoncito:profile:player-1" }),
    );
  });
  expect(
    screen.getByRole("button", { name: "Edit nickname: Luna" }),
  ).toBeTruthy();
  expect(
    within(screen.getByRole("list", { name: "Player seats" })).getByText(
      "Luna",
    ),
  ).toBeTruthy();
  expect((input as HTMLInputElement).value).toBe("My draft");
  const api = harness.apiFetch.getMockImplementation()!;
  let patches = 0;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url === "/profile" && options?.method === "PATCH" && patches++ === 0)
      return Promise.reject(new ApiHttpError(409, "Stale", "STALE_PROFILE"));
    return api(url, options);
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("retry your draft"),
  );
  expect(screen.getByText("Confirmed nickname: Luna")).toBeTruthy();
  expect((input as HTMLInputElement).value).toBe("My draft");
  expect(patches).toBe(1);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("button", { name: "Edit nickname: My draft" });
  const saves = harness.apiFetch.mock.calls.filter(
    ([url, options]) => url === "/profile" && options?.method === "PATCH",
  );
  expect(
    saves.map(([, options]) => JSON.parse(options.body).base.revision),
  ).toEqual([0, 1]);
});

it("loads membership-aware Shuffle suggestions without confirming and retains conflicts and exhausted drafts", async () => {
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  profile = { ...profile, suggestions: ["Luna"] };
  fireEvent.click(screen.getByRole("button", { name: "Shuffle" }));
  await waitFor(() =>
    expect(
      (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
        .value,
    ).toBe("Luna"),
  );
  expect(
    screen.getByRole("button", { name: "Edit nickname: Alice" }),
  ).toBeTruthy();
  expect(
    harness.apiFetch.mock.calls.filter(
      ([, options]) => options?.method === "PATCH",
    ),
  ).toHaveLength(0);
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url === "/profile" && options?.method === "PATCH"
      ? Promise.reject(new ApiHttpError(409, "Conflict", "NICKNAME_CONFLICT"))
      : api(url, options),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("another Lobby"),
  );
  expect(
    (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
      .value,
  ).toBe("Luna");
  expect(screen.getByText("Confirmed nickname: Alice")).toBeTruthy();
  profile = { ...profile, suggestions: [] };
  fireEvent.click(screen.getByRole("button", { name: "Shuffle" }));
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain(
      "No generated nicknames are available",
    ),
  );
  expect(
    (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
      .value,
  ).toBe("Luna");
});

it("blocks duplicate saves and cancellation while pending", async () => {
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  const pending = deferred<GuestProfile>();
  harness.apiFetch.mockReturnValue(pending.promise);
  const input = screen.getByRole("textbox", { name: "Nickname" });
  fireEvent.change(input, { target: { value: "Draft" } });
  fireEvent.submit(input.closest("form")!);
  fireEvent.submit(input.closest("form")!);
  fireEvent.keyDown(input, { key: "Escape" });
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  expect(
    (screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(
    harness.apiFetch.mock.calls.filter(
      ([, options]) => options?.method === "PATCH",
    ),
  ).toHaveLength(1);
  await act(async () =>
    pending.resolve({ ...profile, displayName: "Draft", revision: 1 }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows initialization loading without an invented nickname or duplicate initialization", async () => {
  const pending = deferred<GuestProfile>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementationOnce(() => pending.promise);
  mountLobby();
  expect(
    within(screen.getByRole("banner")).getByRole("status").textContent,
  ).toBe("Loading nickname...");
  expect(screen.queryByRole("button", { name: /^Edit nickname/ })).toBeNull();
  await act(async () => pending.resolve(profile));
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  expect(
    harness.apiFetch.mock.calls.filter(([url]) => url === "/profile"),
  ).toHaveLength(1);
  harness.apiFetch.mockImplementation(api);
});

it("retries failed profile initialization from the header", async () => {
  harness.apiFetch.mockRejectedValueOnce(new Error("Offline"));
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Retry nickname" }),
  );
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  expect(
    harness.apiFetch.mock.calls.filter(([url]) => url === "/profile"),
  ).toHaveLength(2);
});

it("allows a fresh editor after departure fails without reopening the discarded session", async () => {
  mountLobby();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), {
    target: { value: "Discarded" },
  });
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/leave")
      ? Promise.reject(new Error("Offline"))
      : api(url, options),
  );
  fireEvent.click(screen.getByTitle("Exit room"));
  await waitFor(() =>
    expect(harness.showToast).toHaveBeenCalledWith("Offline", "error"),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit nickname: Alice" }),
  );
  expect(
    (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
      .value,
  ).toBe("Alice");
});

it.each(["Return Home", "Montoncito: return Home"])(
  "%s returns Home before admission without a departure request",
  async (name) => {
    harness.apiFetch.mockRejectedValueOnce(new Error("Offline"));
    mountLobby();
    await screen.findByRole("button", { name: "Retry nickname" });
    fireEvent.click(screen.getByRole("button", { name }));
    expect(harness.router.push).toHaveBeenCalledWith("/");
    expect(
      harness.apiFetch.mock.calls.some(([url]) => url.endsWith("/leave")),
    ).toBe(false);
  },
);

it.each(["Return Home", "Montoncito: return Home"])(
  "%s confirms with others, permits cancel and failure retry, and cleans up Casual membership only after success",
  async (name) => {
    sessionStorage.setItem(
      "montoncito:casual-destination:player-1",
      JSON.stringify({ id: lobby.id, slug: lobby.slug }),
    );
    lobby.players.push({
      id: "player-2",
      displayName: "Bob",
      isOwner: false,
      isReady: false,
    });
    mountLobby();
    await screen.findByRole("button", { name: "Edit nickname: Alice" });
    const leaveCalls = () =>
      harness.apiFetch.mock.calls.filter(([url]) => url.endsWith("/leave"));
    const exit = screen.getByRole("button", { name });
    fireEvent.click(exit);
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Leave Room" })).getByRole(
        "button",
        { name: "Cancel" },
      ),
    );
    expect(leaveCalls()).toHaveLength(0);
    const api = harness.apiFetch.getMockImplementation()!;
    const pending = deferred<unknown>();
    harness.apiFetch.mockImplementation((url, options) =>
      url.endsWith("/leave") ? pending.promise : api(url, options),
    );
    fireEvent.click(exit);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    fireEvent.click(exit);
    expect(leaveCalls()).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Leaving…" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(harness.router.push).not.toHaveBeenCalled();
    expect(
      sessionStorage.getItem("montoncito:casual-destination:player-1"),
    ).not.toBeNull();
    await act(async () => pending.reject(new Error("Couldn't leave")));
    expect(harness.showToast).toHaveBeenCalledWith("Couldn't leave", "error");
    expect(harness.router.push).not.toHaveBeenCalled();
    harness.apiFetch.mockImplementation(api);
    fireEvent.click(exit);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    await waitFor(() => expect(harness.router.push).toHaveBeenCalledWith("/"));
    expect(
      sessionStorage.getItem("montoncito:casual-destination:player-1"),
    ).toBeNull();
    expect(harness.disconnect).toHaveBeenCalled();
  },
);

it("completes Casual departure when the removal broadcast arrives before the REST response", async () => {
  sessionStorage.setItem(
    "montoncito:casual-destination:player-1",
    JSON.stringify({ id: lobby.id, slug: lobby.slug }),
  );
  lobby.players.push({
    id: "player-2",
    displayName: "Bob",
    isOwner: false,
    isReady: false,
  });
  mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  const pending = deferred<unknown>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/leave") ? pending.promise : api(url, options),
  );
  fireEvent.click(screen.getByRole("button", { name: "Return Home" }));
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  act(() =>
    harness.handler?.({
      type: "ROOM_UPDATED",
      room: {
        ...lobby,
        ownerId: "player-2",
        players: lobby.players.filter(
          (player) => player.id !== profile.clientId,
        ),
      },
    }),
  );
  expect(harness.router.push).not.toHaveBeenCalled();
  expect(harness.disconnect).not.toHaveBeenCalled();
  expect(
    sessionStorage.getItem("montoncito:casual-destination:player-1"),
  ).not.toBeNull();
  await act(async () => pending.resolve({}));
  expect(harness.router.push.mock.calls).toEqual([["/"]]);
  expect(harness.disconnect).toHaveBeenCalledOnce();
  expect(
    sessionStorage.getItem("montoncito:casual-destination:player-1"),
  ).toBeNull();
  expect(screen.queryByRole("dialog", { name: "Leave Room" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Leaving…" })).toBeNull();
});

it("lets confirmed departure finish bookkeeping when concurrent socket renewal finds removed membership", async () => {
  sessionStorage.setItem(
    "montoncito:casual-destination:player-1",
    JSON.stringify({ id: lobby.id, slug: lobby.slug }),
  );
  mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  const pending = deferred<unknown>();
  const renewal = deferred<unknown>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url.endsWith("/leave")) return pending.promise;
    if (url.endsWith("/socket-token")) return renewal.promise;
    return api(url, options);
  });
  const renew = harness.connect.mock.calls.at(-1)?.[1] as () => Promise<string>;
  const renewing = renew();
  fireEvent.click(screen.getByRole("button", { name: "Return Home" }));
  await act(async () => {
    renewal.reject(new ApiHttpError(403, "Not a member"));
    await expect(renewing).rejects.toThrow("Not a member");
  });
  expect(harness.router.push).not.toHaveBeenCalled();
  expect(harness.disconnect).not.toHaveBeenCalled();
  await act(async () => pending.resolve({}));
  expect(harness.router.push.mock.calls).toEqual([["/"]]);
  expect(harness.disconnect).toHaveBeenCalledOnce();
  expect(
    sessionStorage.getItem("montoncito:casual-destination:player-1"),
  ).toBeNull();
});

it("ignores a departure response after match navigation", async () => {
  mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  const pending = deferred<unknown>();
  harness.apiFetch.mockReturnValue(pending.promise);
  fireEvent.click(screen.getByRole("button", { name: "Return Home" }));
  act(() => harness.handler?.({ type: "GAME_STARTED", roomId: lobby.id }));
  await act(async () => pending.resolve({}));
  expect(harness.router.push.mock.calls).toEqual([[`/game/${lobby.id}`]]);
});

it.each(["success", "failure"])(
  "ignores late departure %s after the page session is replaced",
  async (outcome) => {
    const mounted = mountLobby();
    await screen.findByRole("button", { name: "Edit nickname: Alice" });
    const pending = deferred<unknown>();
    const api = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) =>
      url.endsWith("/leave") ? pending.promise : api(url, options),
    );
    fireEvent.click(screen.getByRole("button", { name: "Return Home" }));
    mounted.unmount();
    sessionStorage.setItem(
      "montoncito:casual-destination:player-1",
      JSON.stringify({ id: lobby.id, slug: lobby.slug }),
    );
    mountLobby();
    await screen.findByRole("button", { name: "Edit nickname: Alice" });
    harness.disconnect.mockClear();
    await act(async () => {
      if (outcome === "success") pending.resolve({});
      else pending.reject(new Error("Late failure"));
    });
    expect(harness.router.push).not.toHaveBeenCalled();
    expect(harness.disconnect).not.toHaveBeenCalled();
    expect(harness.showToast).not.toHaveBeenCalled();
    expect(
      sessionStorage.getItem("montoncito:casual-destination:player-1"),
    ).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Edit nickname: Alice" }),
    ).toBeTruthy();
  },
);

it("keeps a new route usable and ignores the previous route's departure response", async () => {
  const mounted = mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  const pending = deferred<unknown>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url === "/rooms/room-1/leave" ? pending.promise : api(url, options),
  );
  fireEvent.click(screen.getByRole("button", { name: "Return Home" }));
  harness.slug = "next-room";
  lobby = { ...lobby, id: "room-2", slug: "next-room" };
  mounted.rerender(
    <ThemeProvider>
      <AppShell>
        <WaitingRoomPage />
      </AppShell>
    </ThemeProvider>,
  );
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  harness.disconnect.mockClear();
  await act(async () => pending.resolve({}));
  expect(harness.router.push).not.toHaveBeenCalled();
  expect(harness.disconnect).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Return Home" }));
  await waitFor(() => expect(harness.router.push).toHaveBeenCalledWith("/"));
  expect(harness.apiFetch).toHaveBeenCalledWith(
    "/rooms/room-2/leave",
    expect.objectContaining({ method: "POST" }),
  );
});

it.each(["Return Home", "Montoncito: return Home"])(
  "%s immediately leaves a solo Lobby once before navigating Home",
  async (name) => {
    mountLobby();
    await screen.findByRole("button", { name: "Edit nickname: Alice" });
    const pending = deferred<unknown>();
    harness.apiFetch.mockReturnValue(pending.promise);
    const exit = screen.getByRole("button", { name });
    fireEvent.click(exit);
    fireEvent.click(exit);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      harness.apiFetch.mock.calls.filter(([url]) => url.endsWith("/leave")),
    ).toHaveLength(1);
    expect(harness.router.push).not.toHaveBeenCalled();
    await act(async () => pending.resolve({}));
    expect(harness.router.push).toHaveBeenCalledWith("/");
  },
);

it("retains a Chat draft while disconnected and sends it after reconnection", async () => {
  mountLobby();
  await screen.findByRole("textbox", { name: "Chat message" });
  harness.connected = false;
  const input = screen.getByRole("textbox", {
    name: "Chat message",
  }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Hello again" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(input.value).toBe("Hello again");
  expect(harness.sendChat).not.toHaveBeenCalled();
  expect(harness.showToast).toHaveBeenCalledWith(
    expect.stringContaining("Reconnect"),
    "warning",
  );
  harness.connected = true;
  fireEvent.keyDown(input, { key: "Enter" });
  expect(harness.sendChat).toHaveBeenCalledWith("Hello again");
  expect(input.value).toBe("");
});

it("preserves the admission-conflict step without a competing header or row editor", async () => {
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url.endsWith("/join"))
      return Promise.reject(
        new ApiHttpError(409, "Conflict", "NICKNAME_CONFLICT"),
      );
    if (url.endsWith("/nickname-suggestions"))
      return Promise.resolve({ suggestions: ["Luna"] });
    return api(url, options);
  });
  mountLobby();
  await screen.findByRole("dialog", { name: "Edit nickname" });
  expect(screen.queryByRole("button", { name: /^Edit nickname/ })).toBeNull();
  expect(within(screen.getByRole("banner")).getByText("Alice")).toBeTruthy();
  expect(screen.getByText(/You have not joined/)).toBeTruthy();
  expect(
    (screen.getByRole("textbox", { name: "Nickname" }) as HTMLInputElement)
      .value,
  ).toBe("Luna");
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

// Control only the external admission API; profile persistence, shell, page and
// modal remain real so these cases exercise the same boundary as an invite.
function admissionConflict(suggestions = ["Luna"]) {
  lobby.ownerId = "player-2";
  lobby.players = [
    { id: "player-2", displayName: "Alice", isOwner: true, isReady: false },
  ];
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url.endsWith("/join"))
      return Promise.reject(
        new ApiHttpError(409, "Conflict", "NICKNAME_CONFLICT"),
      );
    if (url.endsWith("/nickname-suggestions"))
      return Promise.resolve({ suggestions });
    return api(url, options);
  });
}

function admissionCalls() {
  return harness.apiFetch.mock.calls.filter(([url]) => url.endsWith("/join"));
}

it.each(["invite", "Join a Game"])(
  "confirms a canonical replacement and admission together from %s",
  async (entry) => {
    admissionConflict();
    if (entry === "Join a Game") {
      const home = render(
        <ThemeProvider>
          <AppShell>
            <Home />
          </AppShell>
        </ThemeProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: /Join a Game/ }));
      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: "sample-room" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Join" }));
      await waitFor(() =>
        expect(harness.router.push).toHaveBeenCalledWith("/room/sample-room"),
      );
      home.unmount();
    }
    mountLobby();
    await screen.findByRole("dialog", { name: "Edit nickname" });
    expect(admissionCalls()).toHaveLength(1);
    expect(JSON.parse(admissionCalls()[0]![1].body)).toEqual({});
    expect(harness.connect).not.toHaveBeenCalled();
    expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Alice");
    const api = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) => {
      if (!url.endsWith("/join")) return api(url, options);
      profile = { ...profile, displayName: "Sol", revision: 1 };
      lobby.players.push({
        id: "player-1",
        displayName: "Sol",
        isOwner: false,
        isReady: false,
      });
      return Promise.resolve({
        ...lobby,
        wsJoinToken: "accepted-token",
        profile,
      });
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), {
      target: { value: "  Sol  " },
    });
    fireEvent.submit(screen.getByRole("textbox").closest("form")!);
    await screen.findByRole("button", { name: "Edit nickname: Sol" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      within(screen.getByRole("list", { name: "Player seats" })).getByText(
        "Sol",
      ),
    ).toBeTruthy();
    expect(JSON.parse(admissionCalls()[1]![1].body)).toEqual({
      displayName: "  Sol  ",
      base: { generation: profile.generation, revision: 0 },
    });
    expect(harness.connect).toHaveBeenCalledWith(
      "accepted-token",
      expect.any(Function),
      expect.any(Function),
    );
    expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Sol");
    expect(
      harness.apiFetch.mock.calls.filter(
        ([, options]) => options?.method === "PATCH",
      ),
    ).toHaveLength(0);
  },
);

it("keeps admission suggestions draft-only, validates custom names and preserves rejected drafts", async () => {
  admissionConflict([]);
  mountLobby();
  await screen.findByRole("dialog");
  expect(screen.getByText(/No generated nicknames are available/)).toBeTruthy();
  const input = screen.getByRole("textbox", { name: "Nickname" });
  fireEvent.change(input, { target: { value: " " } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("alert");
  expect(admissionCalls()).toHaveLength(1);
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/nickname-suggestions")
      ? Promise.resolve({ suggestions: ["Sol"] })
      : api(url, options),
  );
  fireEvent.click(screen.getByRole("button", { name: "Shuffle" }));
  await waitFor(() => expect((input as HTMLInputElement).value).toBe("Sol"));
  expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Alice");
  expect(admissionCalls()).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("another Lobby"),
  );
  expect((input as HTMLInputElement).value).toBe("Sol");
  expect(within(screen.getByRole("banner")).getByText("Alice")).toBeTruthy();
  expect(harness.connect).not.toHaveBeenCalled();
});

it.each(["Cancel", "Escape", "backdrop"])(
  "returns Home on admission %s without confirming or joining",
  async (dismissal) => {
    admissionConflict();
    mountLobby();
    const dialog = await screen.findByRole("dialog");
    if (dismissal === "Cancel")
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    else if (dismissal === "Escape")
      fireEvent(dialog, new Event("cancel", { cancelable: true }));
    else {
      fireEvent.pointerDown(dialog, { clientX: -1, clientY: -1 });
      fireEvent.click(dialog, { clientX: -1, clientY: -1 });
    }
    expect(harness.router.push).toHaveBeenCalledWith("/");
    expect(admissionCalls()).toHaveLength(1);
    expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Alice");
    expect(harness.connect).not.toHaveBeenCalled();
  },
);

it("blocks admission duplicates and dismissal while saving, but keeps the draft on rejection", async () => {
  admissionConflict();
  mountLobby();
  const dialog = await screen.findByRole("dialog");
  const pending = deferred<never>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/join") ? pending.promise : api(url, options),
  );
  const input = screen.getByRole("textbox");
  fireEvent.submit(input.closest("form")!);
  fireEvent.submit(input.closest("form")!);
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  fireEvent.pointerDown(dialog, { clientX: -1, clientY: -1 });
  fireEvent.click(dialog, { clientX: -1, clientY: -1 });
  expect(admissionCalls()).toHaveLength(2);
  expect(harness.router.push).not.toHaveBeenCalled();
  expect(
    (screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  await act(async () =>
    pending.reject(new ApiHttpError(409, "Conflict", "NICKNAME_CONFLICT")),
  );
  await screen.findByRole("alert");
  expect((input as HTMLInputElement).value).toBe("Luna");
});

it.each(["Lobby is full", "Lobby already started"])(
  "keeps %s errors out of nickname setup",
  async (message) => {
    const api = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) =>
      url.endsWith("/join")
        ? Promise.reject(new ApiHttpError(409, message))
        : api(url, options),
    );
    mountLobby();
    await screen.findByText(new RegExp(message));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Retry admission" }),
    ).toBeTruthy();
    expect(harness.connect).not.toHaveBeenCalled();
  },
);

it("enters immediately without a modal or replacement when the confirmed nickname is available", async () => {
  mountLobby();
  await screen.findByRole("button", { name: "Edit nickname: Alice" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(JSON.parse(admissionCalls()[0]![1].body)).toEqual({});
  expect(harness.connect).toHaveBeenCalledTimes(1);
});

it.each(["open", "in_progress"])(
  "recovers a lost replacement response through confirmed profile and %s membership without another admission",
  async (status) => {
    admissionConflict();
    mountLobby();
    await screen.findByRole("dialog");
    const api = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) => {
      if (!url.endsWith("/join")) return api(url, options);
      profile = { ...profile, displayName: "Luna", revision: 1 };
      lobby.status = status;
      lobby.players.push({
        id: "player-1",
        displayName: "Luna",
        isOwner: false,
        isReady: false,
      });
      return Promise.reject(new Error("Response lost"));
    });
    // Existing reconciliation reads room metadata, then obtains a member-only token.
    const recover = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) =>
      url.endsWith("/socket-token")
        ? Promise.resolve({ wsJoinToken: "recovered-token" })
        : Promise.resolve(recover(url, options)).then((value) =>
            url === "/rooms/room-1" && status === "in_progress"
              ? { ...value, gameId: "game-1" }
              : value,
          ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(admissionCalls()).toHaveLength(2);
    expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Luna");
    expect(harness.connect).toHaveBeenCalledWith(
      "recovered-token",
      expect.any(Function),
      expect.any(Function),
    );
    if (status === "in_progress")
      expect(harness.router.push).toHaveBeenCalledWith("/game/room-1");
    else
      expect(
        within(screen.getByRole("list", { name: "Player seats" })).getByText(
          "Luna",
        ),
      ).toBeTruthy();
  },
);

it("explains unavailable admission recovery without falsely claiming non-membership and retries the check first", async () => {
  admissionConflict();
  mountLobby();
  await screen.findByRole("dialog");
  const api = harness.apiFetch.getMockImplementation()!;
  let checksAvailable = false;
  harness.apiFetch.mockImplementation((url, options) => {
    if (url.endsWith("/join"))
      return Promise.reject(new Error("Response lost"));
    if (url === "/rooms/room-1" && !checksAvailable)
      return Promise.reject(new Error("Offline"));
    if (url.endsWith("/socket-token"))
      return Promise.resolve({ wsJoinToken: "recovered-token" });
    return api(url, options);
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("Couldn't confirm whether you joined"),
  );
  expect(screen.queryByText(/You have not joined/)).toBeNull();
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Luna");
  expect(screen.queryByRole("button", { name: /^Edit nickname/ })).toBeNull();
  checksAvailable = true;
  profile = { ...profile, displayName: "Luna", revision: 1 };
  lobby.players.push({
    id: "player-1",
    displayName: "Luna",
    isOwner: false,
    isReady: false,
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByRole("button", { name: "Edit nickname: Luna" });
  expect(admissionCalls()).toHaveLength(2);
});

it.each([
  "STALE_PROFILE",
  "STALE_PROFILE_GENERATION",
  "Lobby is full",
  "Lobby already started",
])(
  "retains the admission draft and confirms no replacement on %s",
  async (failure) => {
    admissionConflict();
    mountLobby();
    await screen.findByRole("dialog");
    const api = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) =>
      url.endsWith("/join")
        ? Promise.reject(new ApiHttpError(409, failure, failure))
        : api(url, options),
    );
    if (failure.startsWith("STALE_PROFILE"))
      profile = { ...profile, displayName: "New confirmation", revision: 1 };
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Keep my draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const alert = await screen.findByRole("alert");
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(
      "Keep my draft",
    );
    expect(harness.connect).not.toHaveBeenCalled();
    if (failure.startsWith("STALE_PROFILE")) {
      expect(
        screen.getByText("Confirmed nickname: New confirmation"),
      ).toBeTruthy();
      expect(alert.textContent).toContain(
        failure === "STALE_PROFILE" ? "retry your draft" : "server restarted",
      );
      expect(admissionCalls()).toHaveLength(2);
      if (failure === "STALE_PROFILE") {
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(admissionCalls()).toHaveLength(3));
        expect(JSON.parse(admissionCalls()[2]![1].body).base.revision).toBe(1);
      }
    } else {
      expect(alert.textContent).toContain(
        "Your nickname replacement was not confirmed",
      );
      expect(screen.getByText("Confirmed nickname: Alice")).toBeTruthy();
    }
  },
);

it("does not navigate or replace newer confirmation when an admission response arrives after page departure", async () => {
  admissionConflict();
  const mounted = mountLobby();
  await screen.findByRole("dialog");
  const pending = deferred<unknown>();
  const api = harness.apiFetch.getMockImplementation()!;
  harness.apiFetch.mockImplementation((url, options) =>
    url.endsWith("/join") ? pending.promise : api(url, options),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  mounted.unmount();
  const newer = { ...profile, displayName: "Newer", revision: 2 };
  localStorage.setItem("montoncito:profile:player-1", JSON.stringify(newer));
  localStorage.setItem("montoncito:nickname:player-1", "Newer");
  await act(async () =>
    pending.resolve({
      ...lobby,
      wsJoinToken: "late-token",
      profile: { ...profile, displayName: "Luna", revision: 1 },
    }),
  );
  expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Newer");
  expect(harness.connect).not.toHaveBeenCalled();
  expect(harness.router.push).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("updates the confirmed admission name across tabs without replacing the draft or enabling another editor", async () => {
  admissionConflict();
  mountLobby();
  await screen.findByRole("dialog");
  const input = screen.getByRole("textbox", { name: "Nickname" });
  fireEvent.change(input, { target: { value: "My unsaved admission" } });
  profile = { ...profile, displayName: "New confirmation", revision: 1 };
  act(() => {
    localStorage.setItem(
      "montoncito:profile:player-1",
      JSON.stringify(profile),
    );
    window.dispatchEvent(
      new StorageEvent("storage", { key: "montoncito:profile:player-1" }),
    );
  });
  expect(
    within(screen.getByRole("banner")).getByText("New confirmation"),
  ).toBeTruthy();
  expect(screen.getByText("Confirmed nickname: New confirmation")).toBeTruthy();
  expect((input as HTMLInputElement).value).toBe("My unsaved admission");
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /^Edit nickname/ })).toBeNull();
  expect(admissionCalls()).toHaveLength(1);
});

it.each([
  "GAME_STARTED",
  "KICKED",
  "removed roster",
  "started roster",
  "leave",
  "unmount",
])(
  "invalidates a pending edit on %s without undoing accepted persistence",
  async (transition) => {
    const mounted = mountLobby();
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit nickname: Alice" }),
    );
    const pending = deferred<GuestProfile>();
    const api = harness.apiFetch.getMockImplementation()!;
    harness.apiFetch.mockImplementation((url, options) =>
      options?.method === "PATCH" && url === "/profile"
        ? pending.promise
        : api(url, options),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Nickname" }), {
      target: { value: "Late" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saving..." });
    if (transition === "leave") fireEvent.click(screen.getByTitle("Exit room"));
    else if (transition === "unmount") mounted.unmount();
    else if (transition === "removed roster" || transition === "started roster")
      act(() =>
        harness.handler?.({
          type: "ROOM_UPDATED",
          room: {
            ...lobby,
            status: transition === "started roster" ? "in_progress" : "open",
            players: transition === "removed roster" ? [] : lobby.players,
            gameId: transition === "started roster" ? "game-1" : undefined,
          },
        }),
      );
    else act(() => harness.handler?.({ type: transition, roomId: "room-1" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^Edit nickname:/ }),
    ).toBeNull();
    // A newer confirmation must win even if the accepted earlier save arrives late.
    const newer = { ...profile, displayName: "Newer", revision: 2 };
    if (transition !== "unmount")
      act(() => {
        localStorage.setItem(
          "montoncito:profile:player-1",
          JSON.stringify(newer),
        );
        window.dispatchEvent(
          new StorageEvent("storage", { key: "montoncito:profile:player-1" }),
        );
      });
    await act(async () =>
      pending.resolve({ ...profile, displayName: "Late", revision: 1 }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    if (transition !== "unmount") expect(screen.queryByText("Late")).toBeNull();
    else
      expect(localStorage.getItem("montoncito:nickname:player-1")).toBe("Late");
  },
);

it("shows recovered Lobby chat with sender names and current-player highlighting", async () => {
  render(<WaitingRoomPage />);
  await waitFor(() => expect(harness.handler).toBeDefined());
  harness.handler?.({
    type: "CHAT_HISTORY",
    messages: [
      {
        id: "one",
        playerId: "player-2",
        playerName: "Bob",
        text: "Earlier",
        timestamp: 1,
      },
      {
        id: "two",
        playerId: "player-1",
        playerName: "Alice",
        text: "Here now",
        timestamp: 2,
      },
    ],
  });
  expect(await screen.findByText("Earlier")).toBeTruthy();
  expect(screen.getByText("Here now")).toBeTruthy();
  expect(screen.getByText("Alice (you):")).toBeTruthy();
  harness.handler?.({
    type: "CHAT_MESSAGE",
    id: "two",
    playerId: "player-1",
    playerName: "Alice",
    text: "Here now",
    timestamp: 2,
  });
  expect(screen.getAllByText("Here now")).toHaveLength(1);
});

it("renews only an existing member and navigates to the Game room if play starts during reconnection", async () => {
  render(<WaitingRoomPage />);
  await waitFor(() => expect(harness.connect).toHaveBeenCalled());
  harness.apiFetch.mockImplementation(async () => ({
    id: "room-1",
    slug: "sample-room",
    ownerId: "player-1",
    status: "in_progress",
    gameId: "game-1",
    visibility: "public",
    maxPlayers: 4,
    players: [
      { id: "player-1", displayName: "Alice", isOwner: true, isReady: false },
    ],
    gameConfig: { discardPiles: 3 },
    createdAt: "2024-01-01",
    wsJoinToken: "renewed",
  }));
  const renew = harness.connect.mock.calls.at(-1)?.[1] as () => Promise<string>;
  expect(await renew()).toBe("renewed");
  const connected = harness.connect.mock.calls.at(-1)?.[2] as () => void;
  connected();
  await waitFor(() =>
    expect(harness.router.push).toHaveBeenCalledWith("/game/room-1"),
  );
  expect(harness.apiFetch.mock.calls.map(([url]) => url)).toContain(
    "/rooms/room-1/socket-token",
  );
  expect(
    harness.apiFetch.mock.calls
      .map(([url]) => url)
      .filter((url) => url === "/rooms/room-1/join"),
  ).toHaveLength(1);
});

it("does not silently rejoin after membership has been removed", async () => {
  render(<WaitingRoomPage />);
  await waitFor(() => expect(harness.connect).toHaveBeenCalled());
  harness.apiFetch.mockRejectedValueOnce(new ApiHttpError(403, "Not a member"));
  const renew = harness.connect.mock.calls.at(-1)?.[1] as () => Promise<string>;
  await expect(renew()).rejects.toThrow("Not a member");
  expect(harness.disconnect).toHaveBeenCalled();
  expect(harness.router.push).toHaveBeenCalledWith("/");
  expect(
    harness.apiFetch.mock.calls
      .map(([url]) => url)
      .filter((url) => url === "/rooms/room-1/join"),
  ).toHaveLength(1);
});

it("keeps a recovered socket connected and retries a transient Lobby snapshot failure", async () => {
  mountLobby();
  await waitFor(() => expect(harness.connect).toHaveBeenCalled());
  const connected = harness.connect.mock.calls.at(-1)?.[2] as () => void;
  const previousReadCount = harness.apiFetch.mock.calls.length;
  harness.apiFetch.mockRejectedValueOnce(new ApiHttpError(503, "Unavailable"));
  connected();
  await waitFor(
    () =>
      expect(harness.apiFetch.mock.calls.length).toBeGreaterThan(
        previousReadCount + 1,
      ),
    { timeout: 2000 },
  );
  expect(harness.disconnect).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Start game" })).toBeTruthy();
});
