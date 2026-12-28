import { ConflictException } from '@nestjs/common';
import { GameService } from '../game/game.service';
import { ProfilesService } from '../profiles/profiles.service';
import { RoomsService } from './rooms.service';

describe('RoomsService.start', () => {
  let rooms: RoomsService;
  let games: GameService;

  beforeEach(() => {
    games = new GameService();
    const profiles = new ProfilesService();
    profiles.setDisplayName('P1', 'Alice');
    profiles.setDisplayName('P2', 'Bob');
    rooms = new RoomsService(
      {
        defaultVisibility: 'public',
        defaultMaxPlayers: 4,
        hardMaxPlayers: 4,
        slugLength: 10,
      },
      profiles,
      games,
    );
  });

  it('commits a complete playable Game room at sequence zero and is idempotent', () => {
    const lobby = rooms.create({ clientId: 'P1' });
    rooms.join({ roomId: lobby.id, clientId: 'P2' });
    rooms.setReady({ roomId: lobby.id, clientId: 'P2', ready: true });

    const started = rooms.start({ roomId: lobby.id, requesterId: 'P1' });
    const game = games.get(started.gameId!);

    expect(started.status).toBe('in_progress');
    expect(game.meta.seq).toBe(0);
    expect(game.state.phase).toBe('turn');
    expect(game.state.rulesetVersion).toBe(1);
    expect(game.state.rng.algorithm).toBe('mulberry32-v1');
    expect(game.state.rules).toMatchObject({
      handSize: 5,
      stockSize: 20,
      discardPiles: 3,
    });
    for (const playerId of ['P1', 'P2']) {
      expect(game.state.byId[playerId]?.stock.faceDown).toHaveLength(20);
      expect(game.state.byId[playerId]?.hand.cards).toHaveLength(5);
    }

    expect(rooms.start({ roomId: lobby.id, requesterId: 'P1' })).toBe(started);
    expect(games.get(started.gameId!).meta.seq).toBe(0);
  });

  it('leaves Lobby status and readiness unchanged when start validation fails', () => {
    const lobby = rooms.create({ clientId: 'P1' });
    const before = structuredClone(lobby);

    expect(() => rooms.start({ roomId: lobby.id, requesterId: 'P1' })).toThrow(
      ConflictException,
    );
    expect(rooms.getById(lobby.id)).toEqual(before);
  });

  it('discards chat history when the last member leaves and the room is removed', () => {
    const room = rooms.getOrCreateBySlug({ slug: 'same-room', clientId: 'P1' });
    room.chatMessages.push({
      type: 'CHAT_MESSAGE',
      id: 'one',
      playerId: 'P1',
      playerName: 'Alice',
      text: 'Old chat',
      timestamp: 1,
    });
    rooms.leave({ roomId: room.id, clientId: 'P1' });

    const replacement = rooms.getOrCreateBySlug({
      slug: 'same-room',
      clientId: 'P2',
    });
    expect(replacement.id).not.toBe(room.id);
    expect(replacement.chatMessages).toEqual([]);
  });

  it('keeps the Lobby recoverable until the last offline seat expires', () => {
    const lobby = rooms.create({ clientId: 'P1' });
    rooms.join({ roomId: lobby.id, clientId: 'P2' });
    rooms.reserveLobbySeat(lobby.id, 'P1', 5000);
    rooms.reserveLobbySeat(lobby.id, 'P2', 6000);

    rooms.expireLobbySeat(lobby.id, 'P1', 5000, () => false);
    expect(rooms.getById(lobby.id).players.map(({ id }) => id)).toEqual(['P2']);

    rooms.expireLobbySeat(lobby.id, 'P2', 6000, () => false);
    expect(() => rooms.getById(lobby.id)).toThrow('Room not found');
  });

  it('assigns the offline Lobby to the first player who actually returns after the host expires', () => {
    const lobby = rooms.create({ clientId: 'P1' });
    rooms.join({ roomId: lobby.id, clientId: 'P2' });
    rooms.join({ roomId: lobby.id, clientId: 'P3', displayName: 'Carla' });
    rooms.reserveLobbySeat(lobby.id, 'P1', 5000);
    rooms.reserveLobbySeat(lobby.id, 'P2', 6000);
    rooms.reserveLobbySeat(lobby.id, 'P3', 7000);
    rooms.expireLobbySeat(lobby.id, 'P1', 5000, () => false);

    expect(rooms.toView(lobby)).toMatchObject({
      hostHandoffPending: true,
      players: [{ isOwner: false }, { isOwner: false }],
    });
    expect(() =>
      rooms.update({
        roomId: lobby.id,
        requesterId: 'P2',
        patch: { visibility: 'private' },
      }),
    ).toThrow('Only the owner');
    expect(() =>
      rooms.kick({ roomId: lobby.id, requesterId: 'P2', targetId: 'P3' }),
    ).toThrow('Only the owner');
    expect(() => rooms.start({ roomId: lobby.id, requesterId: 'P2' })).toThrow(
      'Only the owner',
    );

    const returningPlayer = lobby.players.find(({ id }) => id === 'P3')!;
    expect(rooms.restoreLobbySeat(lobby, returningPlayer)).toBe(true);
    expect(lobby.ownerId).toBe('P3');
    expect(returningPlayer.isOwner).toBe(true);
    expect(rooms.toView(lobby).hostHandoffPending).toBeUndefined();
    expect(lobby.players.find(({ id }) => id === 'P2')?.reconnectDeadline).toBe(
      6000,
    );
  });

  it('rejects restoring remembered settings if a guest joined since the host read the empty Lobby', () => {
    const lobby = rooms.create({ clientId: 'P1' });
    rooms.join({ roomId: lobby.id, clientId: 'P2' });
    rooms.setReady({ roomId: lobby.id, clientId: 'P2', ready: true });

    expect(() =>
      rooms.update({
        roomId: lobby.id,
        requesterId: 'P1',
        patch: { visibility: 'private', restoreIfAlone: true },
      }),
    ).toThrow('The Lobby is already in use');
    expect(lobby.visibility).toBe('public');
    expect(lobby.players[1].ready).toBe(true);
  });
});
