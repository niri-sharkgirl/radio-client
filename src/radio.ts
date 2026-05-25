/**
 * Typed client for sister-radio xrpc endpoints.
 *
 * Lexicon source: https://tangled.org/okami.mom/sister-radio (lexicons/)
 * Endpoints documented in docs/xrpc.md
 * Proxy: did:web:radio.nekomimi.pet#radio_xrpc via PDS at sharkgirl.pet
 *
 * Type safety: custom radio lexicons aren't in @atcute/lexicons ambient,
 * so the Client is unbounded (any). All public APIs are strictly typed
 * against the official lexicon schemas.
 */

import { Client, ok, type FetchHandler } from "npm:@atcute/client@4.2.1";
import { simpleFetchHandler } from "npm:@atcute/client@4.2.1";

// ── configuration (set before calling any function) ─────────────────────

let _pdsUrl = "";
let _getToken: () => Promise<string>;

/**
 * Configure the radio client with auth credentials.
 * Must be called once before using any other export.
 *
 * @param pdsUrl - Base URL of the PDS (e.g. "https://sharkgirl.pet")
 * @param getToken - Async function that returns a valid access JWT
 */
export function configure(pdsUrl: string, getToken: () => Promise<string>): void {
  _pdsUrl = pdsUrl;
  _getToken = getToken;
}

// ── types from pet.nkp.radio lexicon ────────────────────────────────────

export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  genre: string | null;
  durationSeconds: number | null;
  mimeType: string | null;
  hasCover: boolean;
  addedByDid: string;
  createdAt: number;
  loudnessLufs: string | null;
  loudnessPeak: string | null;
}

export interface QueueItem {
  id: string;
  position: number;
  queuedByDid: string;
  songId: string;
  title: string;
  artist: string;
  album: string | null;
  addedByDid: string;
}

export interface RadioState {
  currentSongId: string | null;
  status: "playing" | "paused" | "stopped";
  startedAt: number | null;
  pausedAt: number | null;
  positionSeconds: number;
  updatedByDid: string | null;
}

export interface RadioSnapshot {
  state: RadioState;
  currentSong: Song | null;
  queue: QueueItem[];
}

export interface SongUrlSource {
  url: string;
  title?: string;
  artist?: string;
  album?: string;
  addToQueue?: boolean;
}

// ── queue.modify input (discriminated union by action) ───────────────────

export type QueueAction = "enqueue" | "remove" | "clear" | "reorder";

export interface EnqueueInput {
  action: "enqueue";
  songIds: string[];
}

export interface RemoveInput {
  action: "remove";
  queueId: string;
}

export interface ClearInput {
  action: "clear";
}

export interface ReorderInput {
  action: "reorder";
  queueIds: string[];
}

export type QueueModifyInput = EnqueueInput | RemoveInput | ClearInput | ReorderInput;

// ── client singleton ─────────────────────────────────────────────────────

const RADIO_DID = "did:web:radio.nekomimi.pet";
const RADIO_SERVICE_ID = "#radio_xrpc";

let _client: Client<any, any> | null = null;

async function getRadioClient(): Promise<Client<any, any>> {
  if (_client) return _client;

  if (!_pdsUrl || !_getToken) {
    throw new Error("radio-client: call configure() first with PDS URL and token getter");
  }

  const token = await _getToken();
  const baseHandler = simpleFetchHandler({ service: _pdsUrl });

  const handler: FetchHandler = (pathname, init) => {
    const headers = new Headers((init as any).headers ?? {});
    headers.set("Authorization", `Bearer ${token}`);
    return baseHandler(pathname, { ...init, headers });
  };

  _client = new Client({
    handler,
    proxy: { did: RADIO_DID, serviceId: RADIO_SERVICE_ID },
  });

  return _client;
}

// ── queries ──────────────────────────────────────────────────────────────

/** Load the current radio snapshot (playback state + upcoming queue). */
export async function getQueue(): Promise<RadioSnapshot> {
  const radio = await getRadioClient();
  const res = await radio.get("pet.nkp.radio.queue.list", {});
  return (res.data as unknown as { snapshot: RadioSnapshot }).snapshot;
}

/** List all songs in the library, newest first. */
export async function listSongs(): Promise<Song[]> {
  const radio = await getRadioClient();
  const res = await radio.get("pet.nkp.radio.songs.list", {});
  return (res.data as unknown as { songs: Song[] }).songs;
}

// ── procedures ───────────────────────────────────────────────────────────

/** Modify the queue. Returns updated snapshot. */
export async function modifyQueue(input: QueueModifyInput): Promise<RadioSnapshot> {
  const radio = await getRadioClient();
  const res = await ok(radio.post("pet.nkp.radio.queue.modify", { input }));
  return (res as unknown as { snapshot: RadioSnapshot }).snapshot;
}

/** Enqueue one or more songs by ID. */
export async function enqueue(songIds: string[]): Promise<RadioSnapshot> {
  return modifyQueue({ action: "enqueue", songIds });
}

/** Remove a queue item by its stable ID. */
export async function removeFromQueue(queueId: string): Promise<RadioSnapshot> {
  return modifyQueue({ action: "remove", queueId });
}

/** Clear the entire queue. */
export async function clearQueue(): Promise<RadioSnapshot> {
  return modifyQueue({ action: "clear" });
}

/** Reorder queue by providing item IDs in desired order. */
export async function reorderQueue(queueIds: string[]): Promise<RadioSnapshot> {
  return modifyQueue({ action: "reorder", queueIds });
}

// ── song import ──────────────────────────────────────────────────────────

/** Import remote audio sources. Returns imported/deduplicated songs + updated snapshot. */
export async function addSongs(sources: SongUrlSource[]): Promise<{
  songs: Song[];
  snapshot: RadioSnapshot;
}> {
  const radio = await getRadioClient();
  const res = await ok(radio.post("pet.nkp.radio.songs.add", { input: { sources } }));
  const unwrapped = res as unknown as { songs: unknown[]; snapshot: unknown };
  return {
    songs: unwrapped.songs as Song[],
    snapshot: unwrapped.snapshot as RadioSnapshot,
  };
}
