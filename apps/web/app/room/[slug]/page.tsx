"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch, ApiHttpError, getOrCreateClientId } from "@/lib/api";
import { getSocketClient, type ChatMessage } from "@/lib/socket-client";
import { getRoomSettings, saveRoomSettings } from "@/lib/room-settings-storage";
import { RoomChat } from "@/components/RoomChat";
import { useToast } from "@/components/ToastProvider";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { appendChatMessage } from "@/lib/room-chat";
import {
  initializeGuestProfile,
  saveGuestNickname,
  rememberGuestProfile,
  subscribeGuestProfile,
  withGuestProfileRecovery,
  type GuestProfile,
} from "@/lib/guest-profile";
import { NicknameModal } from "@/components/NicknameModal";
import { LobbyInvitation } from "./LobbyInvitation";
import { LobbyReconnectCountdown } from "./LobbyReconnectCountdown";
import { LobbySettingChoices } from "./LobbySettingChoices";
import {
  HeaderIdentity,
  HeaderNickname,
} from "@/components/header/HeaderIdentity";
import {
  getCasualEntry,
  forgetCasualEntry,
  completeCasualEntry,
  startFreshCasualEntry,
  CasualDestinationUnavailableError,
  CasualEntryLookupError,
} from "@/lib/casual-entry";

type RoomView = {
  id: string;
  slug: string;
  visibility: "public" | "private";
  status: "open" | "in_progress" | "finished";
  maxPlayers: number;
  ownerId: string;
  hostHandoffPending?: true;
  players: Array<{
    id: string;
    displayName: string;
    isOwner: boolean;
    isReady: boolean;
    reconnectMsRemaining?: number;
  }>;
  createdAt: string;
  serverTime?: number;
  gameId?: string;
  gameConfig: { discardPiles: number };
};

type Admission = RoomView & { wsJoinToken: string; profile?: GuestProfile };

export default function WaitingRoomPage() {
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const sanitizedSlug = useMemo(() => slug.slice(0, 15).toLowerCase(), [slug]);
  const [casualEntry, setCasualEntry] =
    useState<ReturnType<typeof getCasualEntry>>();
  const [entryLookupFailed, setEntryLookupFailed] = useState(false);
  const [admissionAttempt, setAdmissionAttempt] = useState(0);

  const [clientId, setClientId] = useState<string | null>(null);

  const [room, setRoom] = useState<RoomView | null>(null);
  const [newHostId, setNewHostId] = useState<string | null>(null);
  const [serverClockOffset, setServerClockOffset] = useState<number>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [casualUnavailable, setCasualUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const settingsPending = useRef(false);
  const [starting, setStarting] = useState(false);
  const startRequest = useRef(false);
  const [readyPending, setReadyPending] = useState(false);
  const [playerActionError, setPlayerActionError] = useState<string | null>(
    null,
  );
  const readyRequest = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const leavePending = useRef(false);
  const departureSession = useRef(0);
  const [kickingPlayerId, setKickingPlayerId] = useState<string | null>(null);
  const [kickPending, setKickPending] = useState(false);
  const [kickError, setKickError] = useState<string | null>(null);
  const kickRequest = useRef(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameUnavailable, setNicknameUnavailable] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [admissionProfile, setAdmissionProfile] = useState<GuestProfile | null>(
    null,
  );
  const [admissionDraft, setAdmissionDraft] = useState("");
  useEffect(
    () =>
      subscribeGuestProfile((profile) => {
        setAdmissionProfile(profile);
        setRoom((current) =>
          current?.status === "open"
            ? {
                ...current,
                players: current.players.map((player) =>
                  player.id === profile.clientId
                    ? { ...player, displayName: profile.displayName }
                    : player,
                ),
              }
            : current,
        );
      }),
    [],
  );
  const [needsNickname, setNeedsNickname] = useState(false);
  const [admitted, setAdmitted] = useState(false);
  const [admissionUncertain, setAdmissionUncertain] = useState(false);
  const unresolvedAdmission = useRef<string | null>(null);
  const retryAdmission = useRef<null | ((draft: string) => Promise<void>)>(
    null,
  );
  const nicknameSession = useRef(0);
  const liveRoomRevision = useRef(0);
  const invalidateNicknameEditor = useCallback(() => {
    nicknameSession.current++;
    setEditingNickname(false);
  }, []);
  const endNicknameEditing = useCallback(() => {
    invalidateNicknameEditor();
    setNicknameUnavailable(true);
  }, [invalidateNicknameEditor]);

  const { showToast } = useToast();
  const isHost = Boolean(
    room && !room.hostHandoffPending && clientId && room.ownerId === clientId,
  );
  const kickTarget = room?.players.find((p) => p.id === kickingPlayerId);
  useEffect(() => {
    if (
      kickingPlayerId &&
      (!kickTarget || !isHost || room?.status !== "open")
    ) {
      setKickingPlayerId(null);
      setKickError(null);
    }
  }, [kickingPlayerId, kickTarget, isHost, room?.status]);

  // Check if all non-host players are ready
  const allNonHostReady = useMemo(() => {
    if (!room) return false;
    const nonHostPlayers = room.players.filter((p) => !p.isOwner);
    if (nonHostPlayers.length === 0) return false; // Need at least one non-host
    return nonHostPlayers.every((p) => p.isReady);
  }, [room]);

  // Get current player's ready state
  const myReadyState = useMemo(() => {
    if (!room || !clientId) return false;
    const me = room.players.find((p) => p.id === clientId);
    return me?.isReady ?? false;
  }, [room, clientId]);

  const reconnectingPlayers =
    room?.players.filter(
      (player) => player.reconnectMsRemaining !== undefined,
    ) ?? [];
  const reconnectingHost = reconnectingPlayers.find((player) => player.isOwner);
  const reconnectHint = reconnectingHost
    ? `Waiting for ${reconnectingHost.displayName} to reconnect. If they don’t, a connected player becomes host.`
    : reconnectingPlayers.length > 0
      ? `Waiting for ${reconnectingPlayers.map((player) => player.displayName).join(", ")} to reconnect.`
      : null;
  const newHost = room?.players.find(
    (player) => player.id === newHostId && player.isOwner,
  );
  const canStart = Boolean(
    room &&
      isHost &&
      room.players.length >= 2 &&
      allNonHostReady &&
      reconnectingPlayers.length === 0,
  );

  const canEditNickname = Boolean(
    admitted &&
      !loading &&
      !nicknameUnavailable &&
      room?.status === "open" &&
      room.players.some((player) => player.id === clientId) &&
      admissionProfile,
  );
  const openNicknameEditor = () => {
    if (!canEditNickname || editingNickname) return;
    nicknameSession.current++;
    setEditingNickname(true);
  };

  // Canonicalize overlong slugs: truncate to accepted length.
  useEffect(() => {
    if (slug !== sanitizedSlug) {
      router.replace(`/room/${sanitizedSlug}`);
    }
  }, [router, sanitizedSlug, slug]);

  const roomId = room?.id;
  const refetchRoom = useCallback(async () => {
    if (!clientId || !roomId) return;
    const revision = liveRoomRevision.current;
    const view = await apiFetch<RoomView>(`/rooms/${roomId}`, {
      method: "GET",
      clientId,
    });
    if (revision === liveRoomRevision.current) setRoom(view);
    return view;
  }, [clientId, roomId]);

  useEffect(() => {
    let cancelled = false;
    let unsub: null | (() => void) = null;
    let syncRetry: ReturnType<typeof setTimeout> | undefined;
    const boot = async () => {
      let casualEntry: ReturnType<typeof getCasualEntry>;
      setLoading(true);
      setError(null);
      setCasualUnavailable(false);
      setEntryLookupFailed(false);
      setAdmitted(false);
      setNeedsNickname(false);
      leavePending.current = false;
      setLeaving(false);
      setIsLeaveModalOpen(false);
      setEditingNickname(false);
      setNicknameUnavailable(false);
      setRoom(null);
      setNewHostId(null);
      setServerClockOffset(undefined);

      try {
        casualEntry = getCasualEntry(sanitizedSlug);
        const clientId = getOrCreateClientId();
        setClientId(clientId);
        setCasualEntry(casualEntry);
        let profile = await initializeGuestProfile(clientId);
        if (cancelled) return;
        setSuggestions(profile.suggestions);
        setAdmissionProfile(profile);
        // 1) Resolve room by slug (for deep-link support)
        const resolved = await withGuestProfileRecovery(profile, (current) =>
          apiFetch<RoomView>(
            casualEntry
              ? `/rooms/${casualEntry.id}`
              : `/rooms/by-slug/${sanitizedSlug}`,
            {
              method: "GET",
              clientId,
              headers: { "x-profile-generation": current.generation },
            },
          ),
        );
        profile = resolved.profile;
        let view = resolved.value;

        if (cancelled) return;
        setRoom(view);
        setAdmissionUncertain(unresolvedAdmission.current === view.id);

        // Restore remembered settings for an empty/recreated Lobby. A refresh
        // must not change the live settings or readiness of other members.
        const saved = getRoomSettings(sanitizedSlug);
        if (
          !casualEntry &&
          saved &&
          !view.hostHandoffPending &&
          view.ownerId === clientId &&
          view.players.length === 1 &&
          view.players[0]?.reconnectMsRemaining === undefined &&
          view.status === "open"
        ) {
          try {
            view = await apiFetch<RoomView>(`/rooms/${view.id}`, {
              method: "PATCH",
              clientId,
              body: JSON.stringify({
                restoreIfAlone: true,
                visibility: saved.visibility,
                maxPlayers: saved.maxPlayers,
                gameConfig: { discardPiles: saved.discardPiles },
              }),
            });
            if (cancelled) return;
            setRoom(view);
          } catch {
            // no-op; keep server defaults if patch fails
          }
        }

        // 2) Ensure membership + get ws token (idempotent join)
        // Note: response includes updated room view (including *you* in players list).
        const connectMembership = (joinRes: Admission) => {
          if (cancelled) return;
          if (casualEntry) completeCasualEntry();

          // Update local room immediately so the joining player sees themselves
          const {
            wsJoinToken,
            profile: confirmedProfile,
            ...joinedRoom
          } = joinRes;
          if (confirmedProfile) {
            setAdmissionProfile(confirmedProfile);
            joinedRoom.players = joinedRoom.players.map((player) =>
              player.id === clientId
                ? { ...player, displayName: confirmedProfile.displayName }
                : player,
            );
          }
          setNeedsNickname(false);
          setAdmitted(true);
          setError(null);
          setRoom(joinedRoom);

          let previousOwnerId = joinedRoom.hostHandoffPending
            ? null
            : joinedRoom.ownerId;
          function applyRoomSnapshot(updated: RoomView) {
            const ownerId = updated.hostHandoffPending ? null : updated.ownerId;
            if (ownerId !== previousOwnerId) {
              previousOwnerId = ownerId;
              setNewHostId(updated.status === "open" ? ownerId : null);
            }
            setRoom(updated);
          }

          // 3) Connect to Socket.IO to receive presence + GAME_STARTED
          const sock = getSocketClient();
          unsub = sock.on((ev) => {
            if (ev.type === "ROOM_UPDATED") {
              liveRoomRevision.current++;
              const updated = ev.room as RoomView;
              if (
                updated.status !== "open" ||
                !updated.players.some((player) => player.id === clientId)
              )
                endNicknameEditing();
              applyRoomSnapshot(updated);
            }
            if (ev.type === "GAME_STARTED") {
              departureSession.current++;
              liveRoomRevision.current++;
              endNicknameEditing();
              router.push(`/game/${ev.roomId}`);
            }
            if (ev.type === "KICKED") {
              departureSession.current++;
              if (casualEntry) forgetCasualEntry(casualEntry.id);
              liveRoomRevision.current++;
              endNicknameEditing();
              sock.disconnect();
              showToast("You have been kicked from the room", "warning");
              router.push("/");
            }
            if (ev.type === "CHAT_MESSAGE") {
              setChatMessages((prev) => appendChatMessage(prev, ev));
            }
            if (ev.type === "CHAT_HISTORY") {
              setChatMessages(ev.messages);
            }
          });
          let syncSequence = 0;
          const synchronizeRoom = async () => {
            clearTimeout(syncRetry);
            const sequence = ++syncSequence;
            const revision = liveRoomRevision.current;
            const startedAt = performance.now();
            try {
              const current = await apiFetch<RoomView>(`/rooms/${view.id}`, {
                method: "GET",
                clientId,
              });
              if (cancelled || sequence !== syncSequence) return;
              if (current.serverTime !== undefined) {
                // Estimate the server clock in the local monotonic clock's
                // frame so delayed live snapshots don't restart a countdown.
                const midpoint = (startedAt + performance.now()) / 2;
                setServerClockOffset(current.serverTime - midpoint);
              }
              if (revision !== liveRoomRevision.current) return;
              if (!current.players.some((player) => player.id === clientId))
                throw new ApiHttpError(
                  403,
                  "Your Lobby membership was removed.",
                );
              applyRoomSnapshot(current);
            } catch (error) {
              if (
                cancelled ||
                sequence !== syncSequence ||
                revision !== liveRoomRevision.current
              )
                return;
              if (
                !(error instanceof ApiHttpError) ||
                (error.status !== 403 && error.status !== 404)
              ) {
                // A failed metadata read must not close a recovered socket.
                if (sock.isConnected)
                  syncRetry = setTimeout(synchronizeRoom, 1000);
                return;
              }
              sock.disconnect();
              setAdmitted(false);
              invalidateNicknameEditor();
              const unavailable = Boolean(casualEntry);
              setCasualUnavailable(unavailable);
              setError(
                unavailable
                  ? new CasualDestinationUnavailableError().message
                  : "Couldn't synchronize this Lobby. Retry entry to check your membership and current game.",
              );
            }
          };
          sock.connect(
            wsJoinToken,
            async () => {
              try {
                const { wsJoinToken: renewed } = await apiFetch<{
                  wsJoinToken: string;
                }>(`/rooms/${view.id}/socket-token`, {
                  method: "POST",
                  clientId,
                });
                return renewed;
              } catch (error) {
                if (
                  !cancelled &&
                  !leavePending.current &&
                  error instanceof ApiHttpError &&
                  (error.status === 403 || error.status === 404)
                ) {
                  sock.disconnect();
                  departureSession.current++;
                  endNicknameEditing();
                  router.push("/");
                }
                throw error;
              }
            },
            () => {
              // Subscribe first, then read after each actual connection. A start
              // between boot's snapshot and subscription must not be missed.
              void synchronizeRoom();
            },
          );
        };
        const reconcileAdmission = async () => {
          try {
            const confirmed = await initializeGuestProfile(clientId);
            if (cancelled) return null;
            setAdmissionProfile(confirmed);
            profile = confirmed;
            const current = await apiFetch<RoomView>(`/rooms/${view.id}`, {
              clientId,
            });
            if (cancelled) return null;
            if (current.players.some((player) => player.id === clientId)) {
              const token = await apiFetch<{ wsJoinToken: string }>(
                `/rooms/${view.id}/socket-token`,
                { method: "POST", clientId },
              );
              if (cancelled) return null;
              connectMembership({ ...current, ...token, profile: confirmed });
              unresolvedAdmission.current = null;
              setAdmissionUncertain(false);
              return null;
            }
            unresolvedAdmission.current = null;
            setAdmissionUncertain(false);
            return confirmed;
          } catch (failure) {
            if (cancelled) return null;
            if (failure instanceof ApiHttpError && failure.status === 404) {
              unresolvedAdmission.current = null;
              setAdmissionUncertain(false);
              throw new Error(
                "This Lobby no longer exists. You have not joined. Return home to choose another Lobby.",
              );
            }
            throw new Error(
              "Couldn't confirm whether you joined. The request may have completed. Retry to check membership before confirming another replacement.",
            );
          }
        };
        const admit = async (draft?: string) => {
          if (
            casualEntry ||
            (view.status !== "open" &&
              view.players.some((player) => player.id === clientId))
          ) {
            // Recover confirmed Casual admission or a seated match member.
            // The token endpoint verifies membership even if the read is stale.
            const token = await apiFetch<{ wsJoinToken: string }>(
              `/rooms/${view.id}/socket-token`,
              { method: "POST", clientId },
            );
            connectMembership({ ...view, ...token, profile });
            return;
          }
          if (
            unresolvedAdmission.current === view.id &&
            !(await reconcileAdmission())
          )
            return;
          try {
            const joined = await apiFetch<Admission>(`/rooms/${view.id}/join`, {
              method: "POST",
              clientId,
              headers: { "x-profile-generation": profile.generation },
              body: JSON.stringify(
                draft === undefined
                  ? {}
                  : {
                      displayName: draft,
                      base: {
                        generation: profile.generation,
                        revision: profile.revision,
                      },
                    },
              ),
            });
            if (joined.profile)
              joined.profile = await rememberGuestProfile(joined.profile);
            if (cancelled) return;
            unresolvedAdmission.current = null;
            connectMembership(joined);
            setAdmissionUncertain(false);
          } catch (failure) {
            if (cancelled) return;
            if (
              failure instanceof ApiHttpError &&
              failure.code === "STALE_PROFILE_GENERATION"
            ) {
              profile = await initializeGuestProfile(clientId);
              setAdmissionProfile(profile);
              throw new Error(
                "The server restarted. Your nickname was restored. Retry entry to choose a current Lobby.",
              );
            }
            if (
              failure instanceof ApiHttpError &&
              failure.code === "STALE_PROFILE"
            ) {
              profile = await initializeGuestProfile(clientId);
              setAdmissionProfile(profile);
              throw new Error(
                "Your nickname changed. Review the confirmed name and retry your draft.",
              );
            }
            if (
              failure instanceof ApiHttpError &&
              failure.code === "NICKNAME_CONFLICT"
            ) {
              throw failure;
            }
            if (!(failure instanceof ApiHttpError)) {
              // The response may have been lost after commit. Resolve through
              // public reads before describing the result or repeating admission.
              unresolvedAdmission.current = view.id;
              setAdmissionUncertain(true);
              const confirmed = await reconcileAdmission();
              if (!confirmed) return;
              throw new Error(
                `Your confirmed nickname is ${confirmed.displayName}. You are not currently a member of this Lobby. Retry to request admission.`,
              );
            }
            throw new Error(
              `You have not joined. Your nickname replacement was not confirmed. ${failure instanceof Error ? failure.message : "Please try again."}`,
            );
          }
        };
        retryAdmission.current = async (draft) => {
          try {
            await admit(draft);
          } catch (failure) {
            if (
              failure instanceof ApiHttpError &&
              failure.code === "NICKNAME_CONFLICT"
            ) {
              throw new Error(
                "That nickname is already used in this Lobby or another Lobby you have joined. Choose another nickname and retry.",
              );
            }
            throw failure;
          }
        };
        try {
          await admit();
        } catch (failure) {
          if (
            !(failure instanceof ApiHttpError) ||
            failure.code !== "NICKNAME_CONFLICT"
          )
            throw failure;
          if (cancelled) return;
          setAdmissionDraft(profile.displayName);
          try {
            const available = await apiFetch<{ suggestions: string[] }>(
              `/rooms/${view.id}/nickname-suggestions`,
              { clientId },
            );
            if (cancelled) return;
            setSuggestions(available.suggestions);
            setAdmissionDraft(available.suggestions[0] ?? profile.displayName);
          } catch (suggestionFailure) {
            if (
              suggestionFailure instanceof ApiHttpError &&
              (suggestionFailure.status === 409 ||
                suggestionFailure.status === 404)
            )
              throw suggestionFailure;
            // Custom editing remains available when suggestions cannot be loaded.
            if (!cancelled) setSuggestions([]);
          }
          if (!cancelled) setNeedsNickname(true);
        }
      } catch (e) {
        if (cancelled) return;
        setEntryLookupFailed(e instanceof CasualEntryLookupError);
        const unavailable = Boolean(
          casualEntry &&
            e instanceof ApiHttpError &&
            (e.status === 403 || e.status === 404),
        );
        setCasualUnavailable(unavailable);
        setError(
          unavailable
            ? new CasualDestinationUnavailableError().message
            : e instanceof Error
              ? e.message
              : "Failed to load room",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void boot();
    return () => {
      cancelled = true;
      clearTimeout(syncRetry);
      retryAdmission.current = null;
      // These are lifetime counters, not DOM refs: invalidate their latest values.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      liveRoomRevision.current++;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      nicknameSession.current++;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      departureSession.current++;
      unsub?.();
      // Disconnect so server can treat this as leaving (refresh/navigation/tab close).
      getSocketClient().disconnect();
    };
  }, [
    router,
    sanitizedSlug,
    showToast,
    invalidateNicknameEditor,
    endNicknameEditing,
    admissionAttempt,
  ]);

  useEffect(() => {
    if (!room || !admitted) return;
    if (
      room.status !== "open" &&
      room.gameId &&
      room.players.some((player) => player.id === clientId)
    ) {
      departureSession.current++;
      endNicknameEditing();
      router.push(`/game/${room.id}`);
    }
  }, [room, router, endNicknameEditing, clientId, admitted]);

  const patchRoom = async (
    patch: Partial<Pick<RoomView, "visibility" | "maxPlayers">> & {
      gameConfig?: Partial<RoomView["gameConfig"]>;
    },
  ) => {
    if (
      !clientId ||
      !room ||
      !admitted ||
      !isHost ||
      room.status !== "open" ||
      starting ||
      leaving ||
      settingsPending.current ||
      (patch.maxPlayers !== undefined && patch.maxPlayers < room.players.length)
    )
      return;
    settingsPending.current = true;
    setSaving(true);
    setError(null);
    const rememberSettings = (updated: RoomView) => {
      if (updated.status === "open" && updated.ownerId === clientId) {
        saveRoomSettings(sanitizedSlug, {
          visibility: updated.visibility,
          maxPlayers: updated.maxPlayers,
          discardPiles: updated.gameConfig.discardPiles,
        });
      }
    };
    try {
      const revision = liveRoomRevision.current;
      const updated = await apiFetch<RoomView>(`/rooms/${room.id}`, {
        method: "PATCH",
        clientId,
        body: JSON.stringify(patch),
      });
      if (revision === liveRoomRevision.current) setRoom(updated);

      rememberSettings(updated);
    } catch (e) {
      if (e instanceof ApiHttpError) {
        setError(`${e.message} Review the current settings and try again.`);
      } else {
        // A lost response may follow a committed PATCH. Read before inviting retry.
        try {
          const current = await refetchRoom();
          if (current) rememberSettings(current);
          setError(
            "The save response was lost. Review the current settings before trying again.",
          );
        } catch {
          setError(
            "Couldn't confirm the settings. Reconnect and try again to request the choice you want.",
          );
        }
      }
    } finally {
      settingsPending.current = false;
      setSaving(false);
    }
  };

  const toggleReady = async (ready: boolean) => {
    if (
      !clientId ||
      !room ||
      !admitted ||
      isHost ||
      room.status !== "open" ||
      readyRequest.current
    )
      return;
    readyRequest.current = true;
    setReadyPending(true);
    setPlayerActionError(null);
    try {
      const revision = liveRoomRevision.current;
      const updated = await apiFetch<RoomView>(`/rooms/${room.id}/ready`, {
        method: "POST",
        clientId,
        body: JSON.stringify({ ready }),
      });
      if (revision === liveRoomRevision.current) setRoom(updated);
    } catch (e) {
      setPlayerActionError(
        e instanceof Error
          ? e.message
          : "Failed to update ready state. Try again.",
      );
    } finally {
      readyRequest.current = false;
      setReadyPending(false);
    }
  };

  const startGame = async () => {
    if (
      !clientId ||
      !room ||
      !admitted ||
      room.status !== "open" ||
      !canStart ||
      startRequest.current
    )
      return;
    startRequest.current = true;
    setStarting(true);
    setError(null);
    try {
      await apiFetch<RoomView>(`/rooms/${room.id}/start`, {
        method: "POST",
        clientId,
      });
      // GAME_STARTED should arrive via socket; fallback via refetch:
      await refetchRoom();
    } catch (e) {
      // Handle server-side rejection (safety net)
      const message = e instanceof Error ? e.message : "Failed to start";
      showToast(message, "error");
      setError(message);
    } finally {
      startRequest.current = false;
      setStarting(false);
    }
  };

  const kickPlayer = async (targetId: string) => {
    if (
      !clientId ||
      !room ||
      !admitted ||
      !isHost ||
      room.status !== "open" ||
      kickRequest.current ||
      !room.players.some((p) => p.id === targetId && !p.isOwner)
    )
      return;
    kickRequest.current = true;
    setKickPending(true);
    setKickError(null);
    try {
      await apiFetch(`/rooms/${room.id}/kick/${targetId}`, {
        method: "POST",
        clientId,
      });
      showToast("Player kicked successfully", "success");
      await refetchRoom();
      setKickingPlayerId(null);
    } catch (e) {
      setKickError(
        e instanceof Error ? e.message : "Failed to remove player. Try again.",
      );
    } finally {
      kickRequest.current = false;
      setKickPending(false);
    }
  };

  const leaveRoom = async () => {
    if (!clientId || !room || leavePending.current) return;
    leavePending.current = true;
    setLeaving(true);
    endNicknameEditing();
    // Roster removal is expected before the REST response and invalidates the
    // nickname editor, but only navigation/session changes invalidate departure.
    const session = departureSession.current;
    try {
      await apiFetch(`/rooms/${room.id}/leave`, {
        method: "POST",
        clientId,
      });
      if (departureSession.current !== session) return;
      if (casualEntry) forgetCasualEntry(casualEntry.id);
      getSocketClient().disconnect();
      router.push("/");
    } catch (e) {
      if (departureSession.current !== session) return;
      setNicknameUnavailable(false);
      showToast(
        e instanceof Error ? e.message : "Failed to leave room",
        "error",
      );
      leavePending.current = false;
      setLeaving(false);
    } finally {
      if (departureSession.current === session) setIsLeaveModalOpen(false);
    }
  };

  const handleExitClick = () => {
    if (leavePending.current) return;
    if (!admitted) {
      router.push("/");
      return;
    }
    if (room && room.players.length > 1) {
      // Other players are waiting - show confirmation
      setIsLeaveModalOpen(true);
    } else {
      // Alone in the room - leave immediately
      void leaveRoom();
    }
  };

  const sendChatMessage = useCallback(
    (text: string) => {
      const sock = getSocketClient();
      if (!sock.isConnected) {
        showToast(
          "Reconnect before sending. Your message is kept for retry.",
          "warning",
        );
        return false;
      }
      sock.sendChat(text);
    },
    [showToast],
  );

  const invitationCode = room?.slug ?? sanitizedSlug;

  return (
    <div className="lobby-page">
      <HeaderIdentity>
        <button
          type="button"
          className="lobby-back"
          aria-label="Return Home"
          title="Exit room"
          disabled={leaving}
          onClick={handleExitClick}
        >
          <svg
            aria-hidden="true"
            width="25"
            height="25"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="m12 4-8 8 8 8M4 12h17" />
          </svg>
        </button>
        {loading ? (
          <span role="status" className="truncate text-sm text-text-muted">
            Loading nickname...
          </span>
        ) : admissionProfile ? (
          <HeaderNickname
            nickname={admissionProfile.displayName}
            onEdit={canEditNickname ? openNicknameEditor : undefined}
          />
        ) : (
          <button
            type="button"
            className="min-w-0 text-sm underline"
            onClick={() => setAdmissionAttempt((attempt) => attempt + 1)}
          >
            Retry nickname
          </button>
        )}
      </HeaderIdentity>
      {editingNickname && canEditNickname && admissionProfile && (
        <NicknameModal
          nickname={admissionProfile.displayName}
          baseProfile={admissionProfile}
          suggestions={suggestions}
          loadSuggestions={async () =>
            (await initializeGuestProfile(clientId ?? undefined)).suggestions
          }
          onCancel={invalidateNicknameEditor}
          onSave={async (draft, base) => {
            const session = nicknameSession.current;
            try {
              await saveGuestNickname(draft, base);
              if (nicknameSession.current === session)
                invalidateNicknameEditor();
            } catch (error) {
              if (nicknameSession.current === session) throw error;
            }
          }}
        >
          <p className="mb-3 break-words">
            Confirmed nickname: {admissionProfile.displayName}
          </p>
        </NicknameModal>
      )}
      <div className="lobby-content">
        <h1 className="sr-only">Lobby</h1>
        <div className="lobby-bill">
          <div className="lobby-brand">
            {/* Existing decorative artwork, not a second navigation control. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/joker.svg" alt="" width="128" height="128" />
            <button
              type="button"
              onClick={handleExitClick}
              disabled={leaving}
              aria-label="Montoncito: return Home"
              className="lobby-wordmark"
            >
              Montoncito
            </button>
          </div>
          <LobbyInvitation key={invitationCode} code={invitationCode} />
        </div>
        {error && (
          <div role="alert" className="brutal-border bg-warning-bg p-3">
            <p className="font-bold">Error</p>
            <p className="text-sm">{error}</p>
            {!admitted && !needsNickname && (
              <button
                className="brutal-button mt-2 bg-card"
                disabled={loading}
                onClick={() => {
                  if (casualUnavailable) {
                    startFreshCasualEntry();
                    router.push("/");
                  } else setAdmissionAttempt((attempt) => attempt + 1);
                }}
              >
                {casualUnavailable
                  ? "Find another game"
                  : casualEntry || entryLookupFailed
                    ? "Retry entry"
                    : "Retry admission"}
              </button>
            )}
          </div>
        )}

        {needsNickname && admissionProfile && room && (
          <NicknameModal
            nickname={admissionDraft}
            suggestions={suggestions}
            loadSuggestions={async () =>
              (
                await apiFetch<{ suggestions: string[] }>(
                  `/rooms/${room.id}/nickname-suggestions`,
                  { clientId: clientId ?? undefined },
                )
              ).suggestions
            }
            onCancel={() => router.push("/")}
            onSave={async (draft) => {
              await retryAdmission.current?.(draft);
            }}
          >
            <p className="mb-3 break-words">
              Confirmed nickname: {admissionProfile.displayName}
            </p>
            <p className="mb-3">
              {admissionUncertain
                ? "Your admission outcome is uncertain. Retry Save to check your membership before confirming another replacement."
                : "Your nickname conflicts with this Lobby. You have not joined. Save explicitly confirms your shared nickname and joins the Lobby."}
            </p>
            {suggestions.length === 0 && (
              <p className="mb-3">
                No generated nicknames are available. Enter your own nickname or
                retry Shuffle.
              </p>
            )}
          </NicknameModal>
        )}
        <div className="lobby-columns">
          <section
            className="lobby-panel lobby-players"
            aria-labelledby="lobby-players-title"
          >
            <h2 id="lobby-players-title" className="text-2xl font-bold mb-3">
              Players
            </h2>

            {loading && (
              <p className="text-text-muted font-semibold">Loading room…</p>
            )}

            {!loading && room && (
              <>
                <p className="text-text-muted font-semibold mb-3">
                  {room.players.length}/{room.maxPlayers} players
                </p>
                <ul className="lobby-seats" aria-label="Player seats">
                  {Array.from({ length: room.maxPlayers }, (_, index) => {
                    const player = room.players[index];
                    if (!player)
                      return (
                        <li
                          key={`open-${index}`}
                          className="lobby-seat lobby-seat-open"
                        >
                          <span className="lobby-seat-mark" aria-hidden="true">
                            +
                          </span>
                          <strong>Open seat</strong>
                        </li>
                      );
                    const local = player.id === clientId;
                    const reconnecting = player.reconnectMsRemaining;
                    return (
                      <li
                        key={player.id}
                        className={`lobby-seat${local ? " lobby-seat-mine" : ""}${reconnecting !== undefined ? " lobby-seat-disconnected" : ""}`}
                      >
                        <span className="lobby-seat-mark" aria-hidden="true">
                          {player.isOwner ? (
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
                          ) : reconnecting !== undefined ? (
                            "−"
                          ) : player.isReady ? (
                            "✓"
                          ) : (
                            "○"
                          )}
                        </span>
                        <strong className="lobby-seat-name">
                          {player.displayName}
                        </strong>
                        {local && <span>You</span>}
                        {player.isOwner && <small>Host</small>}
                        {reconnecting !== undefined ? (
                          <LobbyReconnectCountdown
                            remainingMs={reconnecting}
                            localDeadline={
                              room.serverTime !== undefined &&
                              serverClockOffset !== undefined
                                ? room.serverTime +
                                  reconnecting -
                                  serverClockOffset
                                : undefined
                            }
                          />
                        ) : (
                          !player.isOwner && (
                            <small>
                              {player.isReady ? "Ready" : "Waiting"}
                            </small>
                          )
                        )}
                        {!player.isOwner &&
                          isHost &&
                          admitted &&
                          room.status === "open" && (
                            <button
                              type="button"
                              onClick={() => {
                                setKickError(null);
                                setKickingPlayerId(player.id);
                              }}
                              className="lobby-seat-remove"
                              aria-label={`Remove ${player.displayName}`}
                              disabled={kickPending}
                            >
                              <span aria-hidden="true">×</span>
                            </button>
                          )}
                      </li>
                    );
                  })}
                </ul>
                {admitted && room.status === "open" && (
                  <div className="lobby-player-action">
                    <p role="status" aria-label="Readiness">
                      {newHost &&
                        newHost.reconnectMsRemaining === undefined && (
                          <strong className="lobby-host-handoff">
                            {isHost
                              ? "You’re now the host."
                              : `${newHost.displayName} is now the host.`}
                          </strong>
                        )}
                      {reconnectHint ??
                        (room.players.length < 2
                          ? "Invite a friend to play. Need at least 2 players to start."
                          : isHost
                            ? allNonHostReady
                              ? "Everyone’s ready! Start when you’re ready."
                              : `Waiting for ${room.players
                                  .filter((p) => !p.isOwner && !p.isReady)
                                  .map((p) => p.displayName)
                                  .join(", ")} to be ready.`
                            : myReadyState
                              ? allNonHostReady
                                ? "Everyone’s ready! Waiting for the host to start."
                                : "You’re ready. Waiting for the other players."
                              : "Ready to play? Mark yourself ready for the host.")}
                    </p>
                    {isHost ? (
                      <button
                        type="button"
                        onClick={() => void startGame()}
                        disabled={!canStart || starting || leaving}
                      >
                        {starting ? "Starting…" : "Start game"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={myReadyState}
                        onClick={() => void toggleReady(!myReadyState)}
                        disabled={leaving || readyPending}
                      >
                        {readyPending
                          ? "Updating readiness…"
                          : myReadyState
                            ? "✓ Ready"
                            : "I’m ready!"}
                      </button>
                    )}
                    {playerActionError && (
                      <p role="alert">{playerActionError}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {kickingPlayerId && kickTarget && isHost && (
            <ConfirmationModal
              isOpen={true}
              title="Remove player?"
              message={`Remove ${kickTarget.displayName} from the Lobby? They will give up their seat.`}
              error={kickError}
              confirmText={kickPending ? "Removing…" : "Remove"}
              isPending={kickPending}
              onConfirm={() => void kickPlayer(kickingPlayerId)}
              onCancel={() => setKickingPlayerId(null)}
            />
          )}

          <ConfirmationModal
            isOpen={isLeaveModalOpen}
            title="Leave Room"
            message="Other players are waiting. Are you sure you want to leave?"
            confirmText={leaving ? "Leaving…" : "Leave"}
            isPending={leaving}
            onConfirm={() => void leaveRoom()}
            onCancel={() => setIsLeaveModalOpen(false)}
          />

          <div className="lobby-panel lobby-settings space-y-4">
            <h2 className="text-2xl font-bold">Game settings</h2>

            {!room && !loading && (
              <p className="text-text-muted font-semibold">
                Room not found (or not accessible).
              </p>
            )}

            {room && admitted && (
              <>
                <LobbySettingChoices<RoomView["visibility"]>
                  label="Visibility"
                  name="visibility"
                  options={["public", "private"]}
                  value={room.visibility}
                  format={(value) =>
                    value === "public" ? "Public" : "Private"
                  }
                  readOnly={!isHost || room.status !== "open"}
                  busy={saving || starting || leaving}
                  onChange={(visibility) => void patchRoom({ visibility })}
                />
                <LobbySettingChoices
                  label="Max players"
                  name="maxPlayers"
                  options={[2, 3, 4]}
                  value={room.maxPlayers}
                  readOnly={!isHost || room.status !== "open"}
                  busy={saving || starting || leaving}
                  unavailable={(value) => value < room.players.length}
                  onChange={(maxPlayers) => void patchRoom({ maxPlayers })}
                />
                {isHost && room.players.length > 2 && (
                  <p className="text-sm">
                    Capacity cannot be below {room.players.length} seated
                    players.
                  </p>
                )}
                <LobbySettingChoices
                  label="Discard piles"
                  name="discardPiles"
                  options={[1, 2, 3, 4]}
                  value={room.gameConfig.discardPiles}
                  readOnly={!isHost || room.status !== "open"}
                  busy={saving || starting || leaving}
                  onChange={(discardPiles) =>
                    void patchRoom({ gameConfig: { discardPiles } })
                  }
                />
                {saving && (
                  <p role="status" className="text-sm">
                    Saving settings…
                  </p>
                )}
                {!isHost && (
                  <p className="text-sm">Only the host can change settings.</p>
                )}
              </>
            )}
          </div>

          {admitted && (
            <RoomChat
              messages={chatMessages}
              currentPlayerId={clientId}
              onSendMessage={sendChatMessage}
              className="lobby-panel lobby-chat"
            />
          )}
        </div>
      </div>
    </div>
  );
}
