import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { RoomDefaults } from './rooms.config';
import { NICKNAMES, ProfilesService } from '../profiles/profiles.service';
import { GameService } from '../game/game.service';
import { RoomView } from './rooms.dto';
import { generateReadableRoomSlug } from '../utils/names';
import type { RoomChatMessage } from '../ws/events';

export type Visibility = 'public' | 'private';
export type RoomStatus = 'open' | 'in_progress' | 'finished';

// Locale-independent comparison, shared by admission, renames and suggestions.
const nicknameKey = (name: string) => name.trim().toLowerCase();

export type PlayerRef = {
  id: string; // clientId
  isOwner: boolean;
  ready: boolean;
  reconnectDeadline?: number;
};

export type GameConfig = {
  // Pre-game config placeholders; will be frozen on start
  discardPiles: number;
  // add more when needed
};

export type Room = {
  id: string;
  slug: string;
  visibility: Visibility;
  status: RoomStatus;
  maxPlayers: number;
  ownerId: string;
  awaitingConnectedHost?: boolean;
  players: PlayerRef[];
  createdAt: string;
  gameId?: string;
  gameConfig: GameConfig;
  chatMessages: RoomChatMessage[];
};

@Injectable()
export class RoomsService {
  private readonly roomsById = new Map<string, Room>();
  private readonly roomIdBySlug = new Map<string, string>();
  // Accepted operations survive room deletion for this process lifetime. Keeping
  // a missing destination prevents a retry from silently running matchmaking.
  private readonly casualOperations = new Map<
    string,
    Map<string, string | null>
  >();

  public constructor(
    @Inject('ROOM_DEFAULTS') private readonly defaults: RoomDefaults,
    private readonly profiles: ProfilesService,
    private readonly games: GameService,
  ) {}

  private sanitizeSlug(rawSlug: string): string {
    // Accept user-provided slugs, but constrain them:
    // - lowercase
    // - only [a-z0-9-]
    // - max length 15 (truncate)
    return rawSlug
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 15);
  }

  public create(params: { clientId: string; visibility?: Visibility }): Room {
    const id = randomUUID();
    const slug = this.generateUniqueSlug(this.defaults.slugLength);
    const now = new Date().toISOString();

    // Ensure the profile exists (auto-provision temporary displayName if new)
    this.profiles.getOrCreate(params.clientId);

    const room: Room = {
      id,
      slug,
      visibility: params.visibility ?? this.defaults.defaultVisibility,
      status: 'open',
      maxPlayers: this.defaults.defaultMaxPlayers,
      ownerId: params.clientId,
      players: [{ id: params.clientId, isOwner: true, ready: false }],
      createdAt: now,
      gameConfig: { discardPiles: 3 },
      chatMessages: [],
    };

    this.roomsById.set(id, room);
    this.roomIdBySlug.set(slug, id);
    return room;
  }

  public getOrCreateBySlug(params: { slug: string; clientId: string }): Room {
    const sanitized = this.sanitizeSlug(params.slug);
    if (!sanitized) {
      throw new BadRequestException('Invalid room slug');
    }

    const existingId = this.roomIdBySlug.get(sanitized);
    if (existingId) {
      return this.getById(existingId);
    }

    const id = randomUUID();
    const now = new Date().toISOString();

    // Ensure the profile exists (auto-provision temporary displayName if new)
    this.profiles.getOrCreate(params.clientId);

    const room: Room = {
      id,
      slug: sanitized,
      visibility: this.defaults.defaultVisibility,
      status: 'open',
      maxPlayers: this.defaults.defaultMaxPlayers,
      ownerId: params.clientId,
      players: [{ id: params.clientId, isOwner: true, ready: false }],
      createdAt: now,
      gameConfig: { discardPiles: 3 },
      chatMessages: [],
    };

    this.roomsById.set(id, room);
    this.roomIdBySlug.set(sanitized, id);
    return room;
  }

  public enterCasual(
    clientId: string,
    operationId?: string,
  ): {
    room: Room;
    admitted: boolean;
    renamed: boolean;
  } {
    const previous = operationId
      ? this.casualOperations.get(clientId)?.get(operationId)
      : undefined;
    if (previous !== undefined) {
      const room = previous === null ? undefined : this.roomsById.get(previous);
      if (!room || !this.hasPlayer(room, clientId)) {
        throw new ConflictException({
          code: 'CASUAL_DESTINATION_UNAVAILABLE',
          message:
            'Your original game or membership is no longer available. Start a fresh Casual Game attempt.',
        });
      }
      return { room, admitted: false, renamed: false };
    }
    // Selection and join remain synchronous so capacity cannot change between
    // checking eligibility and committing admission in this server process.
    const lobbies = [...this.roomsById.values()]
      .filter((room) => room.visibility === 'public' && room.status === 'open')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const membership = lobbies.find((room) => this.hasPlayer(room, clientId));
    if (membership) {
      this.rememberCasualOperation(clientId, operationId, membership.id);
      return { room: membership, admitted: false, renamed: false };
    }
    const available = lobbies.find(
      (room) => room.players.length < room.maxPlayers,
    );
    const base = this.profiles.getOrCreate(clientId).displayName;
    let displayName: string | undefined;
    if (available && this.nicknameTaken(available, clientId, base)) {
      const affected = [available, ...this.lobbiesFor(clientId)];
      for (let number = 2; ; number++) {
        const suffix = `_${number}`;
        const candidate = base.slice(0, 32 - suffix.length) + suffix;
        if (
          affected.every(
            (room) => !this.nicknameTaken(room, clientId, candidate),
          )
        ) {
          displayName = candidate;
          break;
        }
      }
    }
    const room = available
      ? this.join({ roomId: available.id, clientId, displayName })
      : this.create({ clientId, visibility: 'public' });
    this.rememberCasualOperation(clientId, operationId, room.id);
    return { room, admitted: true, renamed: displayName !== undefined };
  }

  private rememberCasualOperation(
    clientId: string,
    operationId: string | undefined,
    roomId: string,
  ) {
    if (!operationId) return; // Legacy callers retain the fresh-selection contract.
    const operations =
      this.casualOperations.get(clientId) ?? new Map<string, string | null>();
    operations.set(operationId, roomId);
    this.casualOperations.set(clientId, operations);
  }

  private invalidateCasualMembership(clientId: string, roomId: string) {
    const operations = this.casualOperations.get(clientId);
    if (!operations) return;
    for (const [operationId, destination] of operations) {
      if (destination === roomId) operations.set(operationId, null);
    }
  }

  public getById(id: string): Room {
    const room = this.roomsById.get(id);
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  private findOpenLobby(id: string): Room | undefined {
    const room = this.roomsById.get(id);
    return room?.status === 'open' ? room : undefined;
  }

  public reserveLobbySeat(roomId: string, playerId: string, deadline: number) {
    const room = this.findOpenLobby(roomId);
    const player = room?.players.find(({ id }) => id === playerId);
    if (!player) return;
    player.reconnectDeadline = deadline;
    return room;
  }

  public restoreLobbySeat(room: Room, player: PlayerRef): boolean {
    if (room.status !== 'open') return false;
    const wasReserved = player.reconnectDeadline !== undefined;
    delete player.reconnectDeadline;
    if (room.awaitingConnectedHost) {
      this.assignHost(room, player.id);
      delete room.awaitingConnectedHost;
      return true;
    }
    return wasReserved;
  }

  public expireLobbySeat(
    roomId: string,
    playerId: string,
    deadline: number,
    isConnected: (id: string) => boolean,
  ): Room | undefined {
    const room = this.findOpenLobby(roomId);
    const player = room?.players.find(({ id }) => id === playerId);
    if (!room || player?.reconnectDeadline !== deadline) return;

    const connected = room.players.find(({ id }) => isConnected(id));
    const reserved = room.players.find(
      ({ id, reconnectDeadline }) =>
        id !== playerId && reconnectDeadline !== undefined,
    );
    if (!connected && !reserved) {
      this.removeLobby(room);
      return;
    }

    this.leave({
      roomId,
      clientId: playerId,
      successorId: (connected ?? reserved)?.id,
    });
    // Keep an owner in the view while everyone is offline, but give the role
    // to the first actual connection rather than waiting for that seat.
    if (player.isOwner) room.awaitingConnectedHost = !connected;
    return room;
  }

  public lobbiesFor(clientId: string): Room[] {
    return [...this.roomsById.values()].filter(
      (room) => room.status === 'open' && this.hasPlayer(room, clientId),
    );
  }

  public nicknameSuggestions(
    clientId: string,
    targetRoomId?: string,
  ): string[] {
    const lobbies = this.lobbiesFor(clientId);
    if (targetRoomId)
      lobbies.push(this.requireJoinableRoom(targetRoomId, clientId));
    return NICKNAMES.filter((name) =>
      lobbies.every((room) => !this.nicknameTaken(room, clientId, name)),
    );
  }

  public renameGuest(clientId: string, displayName: string) {
    const lobbies = this.lobbiesFor(clientId);
    // No await between validation and commit: admission and renames serialize
    // on this process's event loop, across every Lobby containing the guest.
    for (const room of lobbies)
      this.assertNicknameAvailable(room, clientId, displayName);
    const profile = this.profiles.setDisplayName(clientId, displayName);
    return { profile, lobbies };
  }

  private nicknameTaken(room: Room, clientId: string, name: string): boolean {
    return room.players.some(
      (player) =>
        player.id !== clientId &&
        nicknameKey(this.profiles.getOrCreate(player.id).displayName) ===
          nicknameKey(name),
    );
  }

  private assertNicknameAvailable(
    room: Room,
    clientId: string,
    name: string,
  ): void {
    if (this.nicknameTaken(room, clientId, name)) {
      throw new ConflictException({
        code: 'NICKNAME_CONFLICT',
        message:
          'That nickname is already used in a Lobby you are joining or have joined. Choose another nickname.',
      });
    }
  }

  public getBySlug(slug: string): Room {
    const id = this.roomIdBySlug.get(slug);
    if (!id) throw new NotFoundException('Room not found');
    return this.getById(id);
  }

  public update(params: {
    roomId: string;
    requesterId: string;
    patch: {
      visibility?: Visibility;
      maxPlayers?: number;
      gameConfig?: Partial<GameConfig>;
      restoreIfAlone?: true;
    };
  }): Room {
    const room = this.roomsById.get(params.roomId);
    if (!room) throw new NotFoundException('Room not found');

    if (!this.isOwner(room, params.requesterId)) {
      throw new ForbiddenException('Only the owner can update the room');
    }
    if (room.status !== 'open') {
      throw new ConflictException(
        'Room cannot be updated once the game has started or finished',
      );
    }
    if (
      params.patch.restoreIfAlone &&
      (room.players.length !== 1 ||
        room.players[0].reconnectDeadline !== undefined)
    ) {
      throw new ConflictException('The Lobby is already in use');
    }

    // visibility
    if (typeof params.patch.visibility !== 'undefined') {
      room.visibility = params.patch.visibility;
    }

    // maxPlayers
    if (typeof params.patch.maxPlayers !== 'undefined') {
      const currentPlayers = room.players.length;
      const requested = params.patch.maxPlayers;

      if (requested < currentPlayers) {
        throw new ConflictException(
          `maxPlayers cannot be less than current players (${currentPlayers})`,
        );
      }
      if (requested < 2) {
        throw new BadRequestException('maxPlayers must be at least 2');
      }
      if (requested > this.defaults.hardMaxPlayers) {
        throw new BadRequestException(
          `maxPlayers cannot exceed hard limit (${this.defaults.hardMaxPlayers})`,
        );
      }
      room.maxPlayers = requested;
    }

    // gameConfig (pre-game only)
    if (params.patch.gameConfig) {
      if (typeof params.patch.gameConfig.discardPiles !== 'undefined') {
        const v = params.patch.gameConfig.discardPiles;
        if (v < 1 || v > 4) {
          throw new BadRequestException('discardPiles must be between 1 and 4');
        }
        room.gameConfig.discardPiles = v;
      }
      // add more fields as needed in the future
    }

    // Reset all players' ready state when settings change
    this.resetReady(room);

    // persist back (map holds reference; this is mainly semantic)
    this.roomsById.set(room.id, room);
    return room;
  }

  public listPublicOpen(params: { page: number; limit: number }) {
    const all = Array.from(this.roomsById.values());
    const filtered = all.filter(
      (r) => r.visibility === 'public' && r.status === 'open',
    );

    const total = filtered.length;
    const page = params.page;
    const limit = params.limit;
    const pages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const items = filtered
      .slice(start, start + limit)
      .map((r) => this.toView(r));

    return {
      items,
      page,
      limit,
      total,
      pages,
    };
  }

  public toView(room: Room): RoomView {
    const now = Date.now();
    return {
      id: room.id,
      slug: room.slug,
      visibility: room.visibility,
      status: room.status,
      maxPlayers: room.maxPlayers,
      ownerId: room.ownerId,
      ...(room.awaitingConnectedHost && { hostHandoffPending: true as const }),
      players: room.players.map((p) => {
        const prof = this.profiles.get(p.id) ?? this.profiles.getOrCreate(p.id);
        return {
          id: p.id,
          displayName: prof.displayName,
          isOwner: p.isOwner && !room.awaitingConnectedHost,
          isReady: p.ready,
          ...(p.reconnectDeadline !== undefined && {
            reconnectMsRemaining: Math.max(0, p.reconnectDeadline - now),
          }),
        };
      }),
      createdAt: room.createdAt,
      serverTime: now,
      gameId: room.gameId,
      gameConfig: room.gameConfig,
    };
  }

  private requireJoinableRoom(roomId: string, clientId: string): Room {
    const room = this.getById(roomId);
    if (room.status !== 'open') {
      throw new ConflictException('Room is not open for joining');
    }
    if (
      !this.hasPlayer(room, clientId) &&
      room.players.length >= room.maxPlayers
    ) {
      throw new ConflictException('Room is full');
    }
    return room;
  }

  public join(params: {
    roomId: string;
    clientId: string;
    displayName?: string;
  }): Room {
    const room = this.requireJoinableRoom(params.roomId, params.clientId);
    if (this.hasPlayer(room, params.clientId)) return room;

    // Ensure the profile exists (auto-provision a temporary displayName if missing)
    const profile = this.profiles.getOrCreate(params.clientId);
    const name = params.displayName ?? profile.displayName;
    this.assertNicknameAvailable(room, params.clientId, name);
    if (params.displayName !== undefined) {
      // Validate all memberships before either the profile or admission changes.
      this.renameGuest(params.clientId, name);
    }

    room.players.push({ id: params.clientId, isOwner: false, ready: false });

    // Reset all players' ready state when roster changes
    this.resetReady(room);

    this.roomsById.set(room.id, room);
    return room;
  }

  public leave(params: {
    roomId: string;
    clientId: string;
    successorId?: string;
  }): {
    room?: Room;
    deleted?: true;
    id: string;
  } {
    const room = this.roomsById.get(params.roomId);
    if (!room) throw new NotFoundException('Room not found');

    if (room.status !== 'open') {
      throw new ConflictException(
        'Room cannot be left while in progress or finished',
      );
    }

    const idx = room.players.findIndex((p) => p.id === params.clientId);
    if (idx === -1) {
      throw new ConflictException('Player is not in this room');
    }

    // Remove the player
    const [removed] = room.players.splice(idx, 1);
    this.invalidateCasualMembership(params.clientId, room.id);

    if (room.players.length === 0) {
      this.removeLobby(room);
      return { id: room.id, deleted: true };
    }

    if (removed.isOwner) {
      const successor = room.players.find((p) => p.id === params.successorId);
      this.assignHost(room, successor?.id ?? room.players[0].id);
    }

    // Reset all remaining players' ready state when roster changes
    this.resetReady(room);

    this.roomsById.set(room.id, room);
    return { id: room.id, room };
  }

  public kick(params: {
    roomId: string;
    requesterId: string;
    targetId: string;
  }): Room {
    const room = this.roomsById.get(params.roomId);
    if (!room) throw new NotFoundException('Room not found');

    if (!this.isOwner(room, params.requesterId)) {
      throw new ForbiddenException('Only the owner can kick players');
    }

    if (room.status !== 'open') {
      throw new ConflictException('Players can only be kicked from open rooms');
    }

    if (params.targetId === params.requesterId) {
      throw new BadRequestException('You cannot kick yourself');
    }

    const idx = room.players.findIndex((p) => p.id === params.targetId);
    if (idx === -1) {
      throw new NotFoundException('Target player is not in this room');
    }

    // Remove the player
    room.players.splice(idx, 1);
    this.invalidateCasualMembership(params.targetId, room.id);

    // Reset all remaining players' ready state when roster changes
    this.resetReady(room);

    this.roomsById.set(room.id, room);
    return room;
  }

  public setReady(params: {
    roomId: string;
    clientId: string;
    ready: boolean;
  }): Room {
    const room = this.roomsById.get(params.roomId);
    if (!room) throw new NotFoundException('Room not found');

    if (room.status !== 'open') {
      throw new ConflictException('Room is not open');
    }

    const player = room.players.find((p) => p.id === params.clientId);
    if (!player) {
      throw new ForbiddenException('You are not a member of this room');
    }

    player.ready = params.ready;
    this.roomsById.set(room.id, room);
    return room;
  }

  public start(params: { roomId: string; requesterId: string }): Room {
    const room = this.roomsById.get(params.roomId);
    if (!room) throw new NotFoundException('Room not found');
    if (!this.isOwner(room, params.requesterId))
      throw new ForbiddenException('Only the owner can start the game');
    if (room.status === 'in_progress' && room.gameId) return room;
    if (room.status !== 'open') throw new ConflictException('Room is not open');
    if (room.players.length < 2 || room.players.length > 4) {
      throw new ConflictException(
        'Between two and four players are required to start',
      );
    }
    if (room.players.some((player) => player.reconnectDeadline !== undefined)) {
      throw new ConflictException(
        'Wait for disconnected players to return or leave the Lobby',
      );
    }

    if (room.gameConfig.discardPiles < 1 || room.gameConfig.discardPiles > 4) {
      throw new BadRequestException('discardPiles must be between 1 and 4');
    }

    // Check that all non-owner players are ready
    const nonOwnerPlayers = room.players.filter((p) => !p.isOwner);
    const allReady = nonOwnerPlayers.every((p) => p.ready);
    if (!allReady) {
      throw new ConflictException(
        'All players must be ready before starting the game',
      );
    }

    const playersOrdered = room.players.map((p) => p.id);
    const config = {
      discardPiles: room.gameConfig.discardPiles,
      // you can add more knobs later (handSize, buildPiles, etc.)
    };

    const game = this.games.create({
      roomId: room.id,
      players: playersOrdered,
      config,
    });
    game.state = {
      ...game.state,
      byId: Object.fromEntries(
        playersOrdered.map((id) => [
          id,
          {
            ...game.state.byId[id],
            name: this.profiles.getOrCreate(id).displayName,
          },
        ]),
      ),
    };
    room.gameId = game.meta.id;
    room.status = 'in_progress';

    this.roomsById.set(room.id, room);
    return room;
  }

  private hasPlayer(room: Room, clientId: string): boolean {
    return room.players.some((p) => p.id === clientId);
  }

  private generateUniqueSlug(length: number): string {
    // Human-readable slug: "{noun}-{4digits}", bounded by ROOM_SLUG_LENGTH.
    // Still collision-safe via retry against the in-memory index.
    for (let i = 0; i < 25; i += 1) {
      const candidate = generateReadableRoomSlug({ maxLength: length });
      if (!this.roomIdBySlug.has(candidate)) return candidate;
    }

    // Extremely unlikely fallback: prior behavior (UUID slice).
    for (let i = 0; i < 10; i += 1) {
      const candidate = randomUUID()
        .replace(/-/g, '')
        .slice(0, length)
        .toLowerCase();
      if (!this.roomIdBySlug.has(candidate)) return candidate;
    }

    // If something is very wrong, return a best-effort slug.
    return randomUUID().replace(/-/g, '').slice(0, length).toLowerCase();
  }

  private isOwner(room: Room, clientId: string): boolean {
    return !room.awaitingConnectedHost && room.ownerId === clientId;
  }

  private assignHost(room: Room, playerId: string) {
    room.ownerId = playerId;
    for (const player of room.players) player.isOwner = player.id === playerId;
  }

  private removeLobby(room: Room) {
    for (const player of room.players)
      this.invalidateCasualMembership(player.id, room.id);
    this.roomsById.delete(room.id);
    this.roomIdBySlug.delete(room.slug);
  }

  /** Reset all players' ready state to false */
  private resetReady(room: Room): void {
    for (const p of room.players) {
      p.ready = false;
    }
  }
}
