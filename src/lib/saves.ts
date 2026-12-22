// Player login and saves. The rest of the game only calls these functions, so
// the backend can be swapped later without touching gameplay code.
import { createClient } from "@supabase/supabase-js";

export interface GameState { version: 1; chapter: number; [key: string]: unknown }
export interface Save { state: GameState; revision: number; unsent?: boolean } // revision 0 = never reached the cloud
export type SaveResult =
  | { status: "saved" }
  | { status: "offline" }                   // kept on this device; the next save retries
  | { status: "conflict"; cloud: Save };    // a newer save exists, from another device

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishable } = import.meta.env as Record<string, string | undefined>;
/** Without a project set up, everything still works and saves stay on this device. */
const db = url && publishable
  ? createClient(url, publishable, {
      global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(8000) }) },
    })
  : null;
function cloud() {
  if (!db) throw new Error("No Supabase project is set up");
  return db;
}
const COLS = "state, revision";

// ---- copy on this device, so a dropped connection never loses progress
const key = (uid: string) => `fx-save:${uid}`;
function readLocal(uid: string): Save | null {
  try { return JSON.parse(localStorage.getItem(key(uid)) ?? "null"); } catch { return null; }
}
function writeLocal(uid: string, save: Save) {
  try { localStorage.setItem(key(uid), JSON.stringify(save)); } catch { /* storage blocked or full */ }
}

async function currentUser() {
  if (!db) return null;
  const { data } = await db.auth.getSession();
  return data.session?.user ?? null;
}
async function readCloud(uid: string): Promise<Save | null> {
  const { data, error } = await cloud().from("player_saves").select(COLS).eq("user_id", uid).maybeSingle();
  if (error) throw error;
  return data as Save | null;
}

/** `other` is set when this device has unsent progress AND the cloud moved on: ask which to keep.
 *  Call once at launch. New players become guests straight away, with no form to fill in. */
export async function start(): Promise<{ save: Save | null; other?: Save; isGuest: boolean }> {
  if (!db) return { save: readLocal("offline"), isGuest: true };
  let user = await currentUser();
  if (!user) {
    const { data, error } = await db.auth.signInAnonymously();
    if (error || !data.user) return { save: readLocal("offline"), isGuest: true };
    user = data.user;
    const early = readLocal("offline");     // progress made before the first connection
    if (early) { writeLocal(user.id, early); localStorage.removeItem(key("offline")); }
  }
  const local = readLocal(user.id);
  const remote = await readCloud(user.id).catch(() => null);
  // Same revision means this device is level with the cloud, or ahead of it.
  const save = local && local.revision >= (remote?.revision ?? 0) ? local : remote;
  const isGuest = user.is_anonymous ?? false;
  if (remote && local?.unsent && save === remote) return { save: remote, other: local, isGuest };
  if (save) writeLocal(user.id, save);
  return { save, isGuest };
}

/** Save progress. Pass overwrite = true only after the player chooses this device in a conflict. */
export async function saveGame(state: GameState, overwrite = false): Promise<SaveResult> {
  const user = await currentUser();
  const uid = user?.id ?? "offline";
  let revision = readLocal(uid)?.revision ?? 0;
  writeLocal(uid, { state, revision, unsent: true });
  if (!user || !db) return { status: "offline" };
  try {
    if (overwrite) revision = (await readCloud(uid))?.revision ?? 0;
    const row = { state, chapter: state.chapter };
    const table = db.from("player_saves");
    const { data, error } = revision === 0
      ? await table.insert(row).select(COLS).maybeSingle()
      : await table.update(row).eq("user_id", uid).eq("revision", revision).select(COLS).maybeSingle();
    if (error && error.code !== "23505") throw error; // 23505 = a save already exists
    if (data) {
      writeLocal(uid, { state, revision: (data as Save).revision });
      return { status: "saved" };
    }
    const newer = await readCloud(uid);
    return newer ? { status: "conflict", cloud: newer } : { status: "offline" };
  } catch {
    return { status: "offline" };
  }
}

/** Player picked the cloud copy in a conflict. */
export async function keepCloudSave(save: Save) {
  const user = await currentUser();
  if (user) writeLocal(user.id, save);
}

// ---- login: a code by email, so there are no passwords to store or forget

/** Guest wants to keep their progress: emails them a code. Same player, same save. */
export async function sendKeepProgressCode(email: string) {
  const { error } = await cloud().auth.updateUser({ email });
  if (error) throw error;
}
export async function confirmKeepProgress(email: string, token: string) {
  const { error } = await cloud().auth.verifyOtp({ email, token, type: "email_change" });
  if (error) throw error;
}

/** Returning player on a new device. */
export async function sendLoginCode(email: string) {
  const { error } = await cloud().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw error;
}
/** If both saves come back, ask the player which one to keep. */
export async function confirmLogin(email: string, token: string) {
  const before = await currentUser();
  const guest = before ? readLocal(before.id) : null;
  const { data, error } = await cloud().auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user) throw error ?? new Error("Login failed");
  const account = await readCloud(data.user.id);
  if (account) writeLocal(data.user.id, account);
  return { account, guest };
}
export async function logOut() {
  await cloud().auth.signOut();
}
