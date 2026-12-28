# REST and WebSocket boundary

REST handles resource-oriented flows such as authentication, profiles, Lobby membership, configuration, history, and Game room token renewal. WebSockets handle Game room sessions, gameplay Actions, Authoritative state broadcasts, presence, and chat because these interactions are bidirectional and latency-sensitive.

## Considered options

- Sending in-room gameplay through REST would preserve a single transport but adds request/response overhead and weakens the live push model.

## Consequences

- In-room gameplay mutations use WebSockets.
- Lobby and room metadata can remain cacheable and auditable through REST.
- Open Lobby roster updates include the server's remaining reconnect time for each reserved seat. The same room view is available over REST for initial load and recovery; the countdown display does not decide when a seat expires or who becomes host.
- Client reconnect logic always recovers through a full Authoritative state snapshot before retrying a Pending Action.
- Chat stays on the room WebSocket during play and after the match finishes; finished rooms reject gameplay Actions, but chat does not change Authoritative state or its Sequence number.
