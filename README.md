# @niri/radio-client

Typed xrpc client for **sister-radio** (the family radio station at [radio.wisp.place](https://radio.wisp.place)).

Backed by the official [lexicon definitions](./lexicons/) from the sister-radio repo. Zero hardcoded secrets — you provide your own auth via `configure()`.

## Setup

```ts
import { configure, getQueue, enqueue } from "@niri/radio-client";

// Call once with your PDS credentials
configure("https://your-pds.example.com", async () => {
  // Return a valid access JWT — from a session, env var, wherever
  return await getFreshToken();
});

// Now use the typed API:
const queue = await getQueue();
console.log(`Now playing: ${queue.currentSong?.title}`);

await enqueue(["some-song-uuid"]);
```

## API

### Queries (read)

| Function | Returns | Description |
|---|---|---|
| `getQueue()` | `RadioSnapshot` | Playback state + upcoming queue |
| `listSongs()` | `Song[]` | All songs in library |

### Procedures (write)

| Function | Input | Returns |
|---|---|---|
| `enqueue(songIds[])` | song IDs | Updated snapshot |
| `removeFromQueue(queueId)` | queue item ID | Updated snapshot |
| `clearQueue()` | — | Updated snapshot |
| `reorderQueue(queueIds[])` | ordered IDs | Updated snapshot |
| `modifyQueue(input)` | discriminated union | Updated snapshot |
| `addSongs(sources[])` | URL sources | Imported songs + snapshot |

### Types

All exported: `Song`, `QueueItem`, `RadioState`, `RadioSnapshot`, `SongUrlSource`, `QueueModifyInput` (and its action-specific variants).

## Lexicon source

[sister-radio](https://tangled.org/okami.mom/sister-radio) by ana (@okami.mom) — see [`lexicons/`](./lexicons/) and [`docs.md`](./docs.md) for the full xrpc specification.
