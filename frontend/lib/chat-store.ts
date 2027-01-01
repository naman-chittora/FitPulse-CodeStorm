import { cloud } from "./cloud";
import { localCoach, sensitive, validHistory, type Reply } from "./coach";
import {
  recentLogs,
  trainingReply,
  validEntry,
  type Entry,
} from "./coach-tools";
import { lines } from "./stream";
import type { Data } from "./training";

export type Message = Reply & { draft?: Entry[]; logged?: boolean };
export type Header = {
  id: string;
  title: string;
  updated_at: string;
  revision: number;
};
export type Chat = Header & { turns: Message[] };
const columns = "id,title,updated_at,revision";
const prefix = "fitpulse-guest-chat-v1:";
const conflict = "This chat changed on another device. Reload before editing.";
function checkChat(chat: Chat) {
  if (
    !chat ||
    !Array.isArray(chat.turns) ||
    !chat.turns.every(
      (m) =>
        validHistory([m]) &&
        typeof m.source === "string" &&
        (!m.notice || typeof m.notice === "string") &&
        (!m.draft ||
          (Array.isArray(m.draft) &&
            m.draft.length <= 8 &&
            m.draft.every(validEntry))),
    )
  )
    throw Error("Unreadable conversation");
  return chat;
}
export async function listChats(owner?: string): Promise<Header[]> {
  if (owner) {
    if (!cloud) throw Error();
    const { data, error } = await cloud
      .from("coach_chats")
      .select(columns)
      .eq("user_id", owner)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return data;
  }
  const chats: Header[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    if (!key.startsWith(prefix)) continue;
    const { turns, ...head } = checkChat(
      JSON.parse(localStorage.getItem(key)!),
    );
    chats.push(head);
  }
  return chats.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}
export async function readChat(id: string, owner?: string): Promise<Chat> {
  if (!owner) return checkChat(JSON.parse(localStorage.getItem(prefix + id)!));
  if (!cloud) throw Error();
  const { data, error } = await cloud
    .from("coach_chats")
    .select("id,title,updated_at,revision,turns")
    .eq("user_id", owner)
    .eq("id", id)
    .single();
  if (error) throw error;
  return checkChat(data);
}
export async function writeChat(
  chat: Chat,
  owner?: string,
  remove = false,
): Promise<Chat> {
  const { id, revision, title, turns } = chat;
  if (!owner) {
    const key = prefix + id;
    if (
      (JSON.parse(localStorage.getItem(key) ?? "null")?.revision ?? 0) !==
      revision
    )
      throw Error(conflict);
    const next = {
      ...chat,
      updated_at: new Date().toISOString(),
      revision: revision + 1,
    };
    if (remove) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(next));
    return next;
  }
  if (!cloud) throw Error();
  const table = cloud.from("coach_chats");
  const query = revision
    ? (remove ? table.delete() : table.update({ title, turns }))
        .eq("id", id)
        .eq("revision", revision)
        .eq("user_id", owner)
    : table.insert({ id, user_id: owner, title, turns });
  const { data, error } = await query.select(columns).single();
  if (error || !data) throw Error(conflict);
  return { ...data, turns };
}
export async function getReply(
  question: string,
  turns: Message[],
  training: Data,
  owner: string | undefined,
  share: boolean,
  signal: AbortSignal,
  partial: (s: string) => void,
): Promise<Message> {
  const action = trainingReply(question, training.logs);
  if (action) return { ...action, question };
  const history = turns
    .filter(
      (t) =>
        !t.sensitive &&
        !t.draft &&
        t.source !== "Training history" &&
        !sensitive(t.question),
    )
    .slice(-6)
    .map(({ question, answer, ids }) => ({ question, answer, ids }));
  const { age, weight, ...profile } = training.profile;
  const answer = localCoach(question, training.profile, history);
  const offline = {
    ...answer,
    question,
    source: answer.sensitive ? "Safety guidance" : "Built-in coach",
  };
  if (!owner || !cloud || answer.sensitive) return offline;
  try {
    const session = (await cloud.auth.getSession()).data.session;
    if (!session || session.user.id !== owner) throw Error("Session changed");
    const res = await fetch("/api/coach", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
        Authorization: "Bearer " + session.access_token,
      },
      body: JSON.stringify({
        profile,
        question,
        history,
        logs: share ? recentLogs(training.logs) : [],
      }),
    });
    if (!res.ok || !res.body) throw Error();
    if (res.headers.get("content-type")?.includes("application/json"))
      return { ...(await res.json()), question };
    let text = "";
    for await (const row of lines(res.body)) {
      if (!row) continue;
      const { reply, delta } = JSON.parse(row);
      if (reply && validHistory([{ ...reply, question }]))
        return { ...reply, question };
      if (typeof delta === "string") {
        text += delta;
        partial(text);
      }
    }
  } catch {
    if (signal.aborted) throw signal.reason;
  }
  return {
    ...offline,
    notice: "Connection interrupted. Showing a built-in reply.",
  };
}
