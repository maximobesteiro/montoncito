import { createRoot } from "react-dom/client";
import Home from "@/app/page";
import Lobby from "@/app/room/[slug]/page";
import GameRoom from "@/app/game/[roomId]/page";
import Studio from "@/app/studio/[[...path]]/page";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/ToastProvider";

// The browser uses the real pages and transport. Only Next's router is replaced
// so this test can run without a second application server.
const root = createRoot(document.getElementById("root")!);
const router = {
  push(path: string) {
    history.pushState({}, "", path);
    render();
  },
  replace(path: string) {
    history.replaceState({}, "", path);
    render();
  },
};
export const useRouter = () => router;
export const useSearchParams = () => new URLSearchParams(location.search);
export const useParams = () => {
  const [, route, id] = location.pathname.split("/");
  if (route === "studio")
    return { path: location.pathname.split("/").slice(2) };
  return route === "room" ? { slug: id } : { roomId: id };
};
function render() {
  const route = location.pathname.split("/")[1];
  root.render(
    <ThemeProvider>
      <ToastProvider>
        <AppShell>
          {route === "studio" ? (
            <Studio />
          ) : route === "game" ? (
            <GameRoom />
          ) : route === "room" ? (
            <Lobby />
          ) : (
            <Home />
          )}
        </AppShell>
      </ToastProvider>
    </ThemeProvider>,
  );
}
window.addEventListener("popstate", render);
// Next's App Router also refreshes search params after native history writes.
const push = history.pushState.bind(history);
history.pushState = (...args) => {
  push(...args);
  if (location.pathname.startsWith("/studio/")) render();
};
render();
