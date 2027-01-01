import { useEffect, useRef, useState, Fragment } from "react";
import {
  Activity,
  ArrowUp,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  Copy,
  Dumbbell,
  History,
  ListPlus,
  MessageSquare,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Repeat2,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
  Cloud,
  ClipboardList,
} from "lucide-react";
import { byId, exercises, type Data, type Log } from "@/lib/training";
import { cloud } from "@/lib/cloud";
import {
  getReply,
  listChats,
  readChat,
  writeChat,
  type Chat,
  type Header,
} from "@/lib/chat-store";
import { type Entry, validEntry } from "@/lib/coach-tools";
import { Modal, Button } from "./ui/shared";
import "./coach.css";

type Props = {
  training: Data;
  owner?: string;
  profile: () => void;
  open: (id: number) => void;
  plan: () => void;
  build: (ids: number[]) => void;
  log: (l: Log[]) => void;
  canSave: boolean;
};
const prompts = [
  {
    title: "Build a workout",
    hint: "Plan a full-body session",
    icon: Dumbbell,
    text: "Build a full-body workout for today using my available equipment.",
  },
  {
    title: "Check my progress",
    hint: "Review my latest session",
    icon: ChartNoAxesCombined,
    text: "Review my last workout and suggest what to do next.",
  },
  {
    title: "Swap an exercise",
    hint: "Find a bench press alternative",
    icon: Repeat2,
    text: "Replace barbell bench press with a movement I can do without a bench.",
  },
  {
    title: "Improve my form",
    hint: "Get step-by-step push-up cues",
    icon: Activity,
    text: "How do I do a push-up? Show me the steps and common mistakes.",
  },
];
function Pulse({ hero = false }: { hero?: boolean }) {
  return (
    <div className={hero ? "pulse-hero" : "pulse-mini"} aria-hidden="true">
      {hero && (
        <svg className="pulse-lines" viewBox="0 0 460 96" fill="none">
          {Array.from({ length: 24 }, (_, i) => (
            <path
              key={i}
              d={`M0 49 C82 ${52 - i} 112 ${100 - i * 3.4} 165 ${54 - i * 1.9} S253 ${18 + i * 3.6} 306 ${36 + i * 2.1} S388 ${46 - i * 2} 460 48`}
              stroke="currentColor"
              strokeOpacity={0.15 + i * 0.007}
              strokeWidth=".7"
            />
          ))}
        </svg>
      )}
      <div className="pulse-logo">
        <svg viewBox="0 0 44 38" fill="none">
          <path
            d="M3 21h9L19 5l7 28 6-18 4 6h5"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
function Answer({ text }: { text: string }) {
  return (
    <div className="coach-answer">
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i > 0 && "\n"}
          {line
            .replace(/^#+\s*/, "")
            .replace(/^[*-] /, "• ")
            .split(/(\*\*[^*]+\*\*)/)
            .map((s, j) =>
              j % 2 ? <strong key={j}>{s.slice(2, -2)}</strong> : s,
            )}
        </Fragment>
      ))}
    </div>
  );
}
function localDay() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function LogReview({
  initial,
  close,
  save,
}: {
  initial: Entry[];
  close: () => void;
  save: (l: Log[]) => void;
}) {
  const [rows, setRows] = useState(initial);
  return (
    <Modal title="Review workout log" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const date = String(new FormData(e.currentTarget).get("day"));
          if (rows.length && rows.every(validEntry))
            save(rows.map((l) => ({ ...l, uid: crypto.randomUUID(), date })));
        }}
      >
        <label>
          Training date
          <input
            type="date"
            name="day"
            required
            max={localDay()}
            defaultValue={localDay()}
          />
        </label>
        {rows.map((r, i) => {
          function change(k: keyof Entry, value: string) {
            setRows(
              rows.map((l, j) =>
                j === i ? { ...l, [k]: value === "" ? NaN : Number(value) } : l,
              ),
            );
          }
          return (
            <div key={i} className="stack note">
              <div className="row">
                <select
                  className="min-w-0 grow"
                  aria-label={"Exercise " + (i + 1)}
                  value={r.id}
                  onChange={(e) => change("id", e.target.value)}
                >
                  {exercises.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
                {rows.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove entry"
                    onClick={() => setRows(rows.filter((_, j) => i !== j))}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["sets", "reps", "kg"] as const).map((k, j) => (
                  <label key={k}>
                    {["Sets", "Reps / set", "Load (kg)"][j]}
                    <input
                      required
                      type="number"
                      value={Number.isNaN(r[k]) ? "" : r[k]}
                      min={j === 2 ? 0 : 1}
                      max={j ? 1000 : 100}
                      step={j === 2 ? 0.01 : 1}
                      onChange={(e) => change(k, e.target.value)}
                    />
                  </label>
                ))}
              </div>
            </div>
          );
        })}
        <p>
          Use 0 kg for bodyweight. Check the exercise variation and date before
          saving.
        </p>
        <Button>Confirm and save</Button>
      </form>
    </Modal>
  );
}
export function Coach({
  training,
  owner,
  profile,
  plan,
  build,
  open,
  canSave,
  log,
}: Props) {
  const [heads, setHeads] = useState<Header[]>([]),
    [chat, setChat] = useState<Chat>(),
    [query, setQuery] = useState(""),
    [filter, search] = useState(""),
    [drawer, toggle] = useState(false),
    [share, setShare] = useState(false);
  const [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, fail] = useState(""),
    [retry, setRetry] = useState(false);
  const [pending, setPending] = useState(""),
    [partial, showPartial] = useState(""),
    [edit, setEdit] = useState<"rename" | "delete" | "settings">(),
    [review, setReview] = useState<number>(),
    [copied, setCopied] = useState<number>();
  const abort = useRef<AbortController | null>(null),
    scroll = useRef<HTMLDivElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    stick = useRef(true);
  const current = "fp-open-coach-" + (owner ?? "guest"),
    busy = loading || saving || !!pending;
  const turns = chat?.turns ?? [];
  function remember(id?: string) {
    try {
      if (id) sessionStorage.setItem(current, id);
      else sessionStorage.removeItem(current);
    } catch {}
  }
  useEffect(() => {
    let live = true;
    (async () => {
      const all = await listChats(owner);
      if (!live) return;
      setHeads(all);
      const id = sessionStorage.getItem(current);
      if (id && all.some((h) => h.id === id)) {
        const record = await readChat(id, owner);
        if (live) setChat(record);
      }
    })()
      .catch(() => {
        if (live) fail("Unable to load previous chats. Reload to retry.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
      abort.current?.abort();
    };
  }, [owner, current]);
  useEffect(() => {
    const el = scroll.current;
    if (el && stick.current) {
      const last = el.querySelector("article:last-of-type");
      const top = last
        ? last.getBoundingClientRect().top -
          el.getBoundingClientRect().top +
          el.scrollTop -
          14
        : 0;
      el.scrollTop = Math.min(el.scrollHeight, Math.max(0, top));
    }
  }, [chat, pending, partial, loading]);
  useEffect(() => {
    if (!field.current) return;
    const el = field.current;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 110) + "px";
  }, [query]);
  async function choose(id?: string) {
    if (
      busy ||
      (retry && !confirm("Leave without saving your latest changes?"))
    )
      return;
    toggle(false);
    search("");
    fail("");
    setLoading(true);
    try {
      const next = id ? await readChat(id, owner) : undefined;
      setChat(next);
      remember(id);
      setRetry(false);
      setQuery("");
      stick.current = true;
      setCopied(undefined);
    } catch {
      fail("Couldn’t open this chat. Refresh your history and try again.");
    } finally {
      setLoading(false);
    }
  }
  async function persist(next: Chat, remove = false) {
    setSaving(true);
    fail("");
    try {
      const saved = await writeChat(next, owner, remove);
      setHeads((prev) => [
        ...(!remove
          ? [
              {
                id: saved.id,
                title: saved.title,
                revision: saved.revision,
                updated_at: saved.updated_at,
              },
            ]
          : []),
        ...prev.filter((h) => h.id !== saved.id),
      ]);
      setChat(remove ? undefined : saved);
      remember(remove ? undefined : saved.id);
      setRetry(false);
      if (remove) setQuery("");
    } catch {
      if (!remove) {
        setChat(next);
        setRetry(true);
      }
      fail(
        remove
          ? "Couldn’t delete this chat. Reload and try again."
          : "Unsaved changes. Check your connection or reload if another tab changed this chat.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function send(value: string, regenerate = false) {
    const q = value.trim();
    if (!q || busy || retry || abort.current || q.length > 400) return;
    const previous = regenerate ? turns.slice(0, -1) : turns;
    if (previous.length >= 80) {
      fail("This conversation is full. Start a new chat to continue.");
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    if (!regenerate) setQuery("");
    setCopied(undefined);
    fail("");
    setPending(q);
    stick.current = true;
    try {
      const reply = await getReply(
        q,
        previous,
        training,
        owner,
        share,
        controller.signal,
        showPartial,
      );
      if (controller.signal.aborted) return;
      stick.current = true;
      const next = {
        ...(chat ?? {
          id: crypto.randomUUID(),
          title: reply.sensitive
            ? "Training question"
            : q.replace(/\s+/g, " ").slice(0, 60),
          revision: 0,
          updated_at: new Date().toISOString(),
        }),
        turns: [...previous, reply],
      };
      setChat(next);
      setPending("");
      showPartial("");
      await persist(next);
    } catch {
      if (!controller.signal.aborted) {
        fail("Message failed. Please try again.");
        setQuery(q);
      }
    } finally {
      abort.current = null;
      setPending("");
      showPartial("");
    }
  }
  const full = !!turns.length || !!pending;
  const history = (
    <>
      <div className="coach-side-head">
        <span>Conversations</span>
        <button
          className="mobile-coach"
          aria-label="Close history"
          onClick={() => toggle(false)}
        >
          <X size={20} />
        </button>
      </div>
      <Button className="w-full" disabled={busy} onClick={() => choose()}>
        <Plus size={18} />
        New chat
      </Button>
      <label className="coach-search">
        <Search size={16} />
        <input
          type="search"
          placeholder="Search chats"
          aria-label="Search chats"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="coach-recent">
        <div className="coach-label">Recent</div>
        {heads
          .filter((h) => h.title.toLowerCase().includes(filter.toLowerCase()))
          .map((h) => (
            <button
              key={h.id}
              disabled={busy}
              aria-current={h.id === chat?.id ? "true" : undefined}
              onClick={() => choose(h.id)}
            >
              <MessageSquare size={15} />
              <span>{h.title}</span>
            </button>
          ))}
        {!loading && !heads.length && (
          <p>Your first conversation will appear here.</p>
        )}
        {!!heads.length &&
          !heads.some((h) =>
            h.title.toLowerCase().includes(filter.toLowerCase()),
          ) && <p>No chats found.</p>}
      </div>
      <div className="coach-side-bottom">
        <button onClick={plan}>
          <CalendarDays size={17} />
          Weekly planner
          <ChevronRight size={14} />
        </button>
        <button onClick={profile}>
          <SlidersHorizontal size={17} />
          Training profile
          <ChevronRight size={14} />
        </button>
      </div>
    </>
  );
  const person = training.profile;
  return (
    <div className="coach-shell">
      <aside className="coach-aside">{history}</aside>
      {drawer && (
        <Modal title="Chat history" close={() => toggle(false)}>
          <div className="coach-drawer">{history}</div>
        </Modal>
      )}
      <div className="coach-center">
        <div className="coach-bar">
          <button
            className="mobile-coach"
            aria-label="Chat history"
            onClick={() => toggle(true)}
          >
            <History size={19} />
          </button>
          <h1>{chat?.title || "AI Coach"}</h1>
          {chat && (
            <>
              <button
                title="Rename chat"
                aria-label="Rename chat"
                disabled={busy || retry}
                onClick={() => setEdit("rename")}
              >
                <Pencil size={15} />
              </button>
              <button
                title="Delete chat"
                aria-label="Delete chat"
                disabled={busy || retry}
                onClick={() => setEdit("delete")}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
          <button
            className="coach-mode"
            aria-label="Chat settings"
            onClick={() => setEdit("settings")}
          >
            {owner ? <Cloud size={15} /> : <Monitor size={15} />}
            <span>
              {saving
                ? "Saving…"
                : retry
                  ? "Unsaved"
                  : owner
                    ? "Cloud history"
                    : "On this device"}
            </span>
            <SlidersHorizontal size={15} />
          </button>
          <button
            className="mobile-coach"
            aria-label="Start new chat"
            disabled={busy}
            onClick={() => choose()}
          >
            <Plus size={19} />
          </button>
        </div>
        <div
          className="coach-scroll"
          ref={scroll}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 90;
          }}
        >
          {loading ? (
            <p className="coach-loading" role="status">
              Opening conversation…
            </p>
          ) : !full ? (
            <div className="coach-welcome">
              <Pulse hero />
              <h2>
                What are we training <em>today?</em>
              </h2>
              <button className="coach-profile" onClick={profile}>
                {person.goal} <i /> {person.level} <i /> {person.equipment}
                <Pencil size={13} />
              </button>
              <div className="coach-grid">
                {prompts.map(({ title, hint, icon: Icon, text }) => (
                  <button
                    key={title}
                    disabled={busy}
                    onClick={() => send(text)}
                  >
                    <span>
                      <Icon size={20} />
                    </span>
                    <div>
                      <strong>{title}</strong>
                      <small>{hint}</small>
                    </div>
                    <ArrowUpRight size={16} />
                  </button>
                ))}
              </div>
              <button
                className="coach-example"
                onClick={() => {
                  setQuery("Log 3×10 dumbbell curls at 8 kg and 15 push-ups");
                  field.current?.focus();
                }}
              >
                <ClipboardList size={15} />
                Try logging a workout in plain English
                <ChevronRight size={14} />
              </button>
            </div>
          ) : (
            <div
              className="coach-transcript"
              role="log"
              aria-label="Conversation"
            >
              {turns.map((m, i) => (
                <article key={i}>
                  <div className="coach-question">{m.question}</div>
                  <div className="coach-response">
                    <Pulse />
                    <div>
                      <div className="coach-byline">
                        FitPulse <small>{m.source}</small>
                      </div>
                      <Answer text={m.answer} />
                      {m.notice && <p className="coach-notice">{m.notice}</p>}
                      {!!m.ids.length && (
                        <div className="coach-moves">
                          {m.ids.map((id) => (
                            <button key={id} onClick={() => open(id)}>
                              <img alt="" src={"/moves/" + id + ".jpg"} />
                              <div>
                                <strong>{byId(id).name}</strong>
                                <small>{byId(id).equipment}</small>
                              </div>
                              <ChevronRight size={15} />
                            </button>
                          ))}
                        </div>
                      )}
                      {m.draft && (
                        <div className="coach-draft">
                          {m.draft.map((row, j) => (
                            <div key={j}>
                              <strong>{byId(row.id).name}</strong>
                              <span>
                                {row.sets} × {row.reps} · {row.kg} kg
                              </span>
                            </div>
                          ))}
                          <Button
                            size="sm"
                            disabled={busy || retry || !!m.logged || !canSave}
                            onClick={() => setReview(i)}
                          >
                            {m.logged ? "Added to Progress" : "Review log"}
                          </Button>
                        </div>
                      )}
                      <div className="coach-actions">
                        {m.ids.length > 0 && (
                          <button
                            disabled={!canSave}
                            onClick={() => build(m.ids)}
                          >
                            <ListPlus size={16} />
                            Create workout
                          </button>
                        )}
                        <button
                          aria-label="Copy answer"
                          title="Copy answer"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(m.answer);
                              setCopied(i);
                            } catch {
                              fail(
                                "Copy unavailable. Select the answer to copy it.",
                              );
                            }
                          }}
                        >
                          {copied === i ? (
                            <Check size={15} />
                          ) : (
                            <Copy size={15} />
                          )}
                        </button>
                        {i === turns.length - 1 && !m.draft && !m.sensitive && (
                          <button
                            disabled={busy || retry}
                            aria-label="Regenerate answer"
                            title="Regenerate answer"
                            onClick={() => send(m.question, true)}
                          >
                            <RefreshCw size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
              {!!pending && (
                <article>
                  <div className="coach-question">{pending}</div>
                  <div className="coach-response">
                    <Pulse />
                    <div>
                      {partial ? (
                        <Answer text={partial} />
                      ) : (
                        <div role="status" className="coach-thinking">
                          Thinking<span>…</span>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              )}
              {!busy && !!turns.at(-1)?.ids.length && !retry && (
                <div className="coach-follow">
                  {[
                    "Show me the first exercise",
                    "How long should I rest?",
                    "Swap the first one",
                  ].map((q) => (
                    <button
                      key={q}
                      onClick={() =>
                        send(
                          q.startsWith("Show")
                            ? "How do I do the first exercise?"
                            : q,
                        )
                      }
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="coach-write">
          {error && (
            <div role="alert">
              {error}{" "}
              {retry && chat && (
                <button onClick={() => persist(chat)} disabled={saving}>
                  Retry save
                </button>
              )}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(query);
            }}
          >
            <textarea
              rows={1}
              ref={field}
              aria-label="Question"
              value={query}
              maxLength={400}
              placeholder={
                full ? "Ask a follow-up…" : "Ask your coach or log a workout…"
              }
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(query);
                }
              }}
            />
            {query.length >= 320 && <small>{400 - query.length}</small>}
            {pending ? (
              <button
                type="button"
                aria-label="Stop response"
                onClick={() => {
                  abort.current?.abort();
                  setQuery(pending);
                }}
              >
                <Square size={15} fill="currentColor" />
              </button>
            ) : (
              <button
                aria-label="Send"
                disabled={busy || retry || !query.trim()}
              >
                <ArrowUp size={21} strokeWidth={2.5} />
              </button>
            )}
          </form>
          <div className="coach-disclosure">
            {owner ? (
              <button onClick={() => setEdit("settings")}>
                {share
                  ? "Sharing recent sets with Gemini"
                  : "Gemini · Workout sharing off"}{" "}
                · Chat settings
              </button>
            ) : (
              <>
                Built-in coach · Chats saved on this device
                {cloud && (
                  <>
                    {" "}
                    · <button onClick={profile}>Sign in for Gemini</button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {edit === "settings" && (
        <Modal title="Chat settings" close={() => setEdit(undefined)}>
          <div className="stack">
            <p>
              {owner
                ? "Chats are saved to your account. Gemini uses your message, training preferences and up to six recent exchanges. You can delete a chat from its title bar."
                : "Your chats and training history stay in this browser. Sign in for Gemini and cross-device chat history. Guest chats stay separate."}
            </p>
            {owner && (
              <label className="row">
                <input
                  type="checkbox"
                  style={{
                    width: 18,
                    height: 18,
                    accentColor: "var(--lime)",
                    flexShrink: 0,
                  }}
                  checked={share}
                  onChange={(e) => setShare(e.target.checked)}
                />
                Share up to 12 recent workout entries with Gemini until you
                leave the coach.
              </label>
            )}
            <p>
              Progress summaries and workout logging run on this device. Avoid
              sharing private medical details. Double-check AI suggestions.
            </p>
            <Button onClick={() => setEdit(undefined)}>Done</Button>
          </div>
        </Modal>
      )}
      {chat && edit === "rename" && (
        <Modal title="Rename chat" close={() => setEdit(undefined)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const title = String(
                new FormData(e.currentTarget).get("title"),
              ).trim();
              if (title) {
                setEdit(undefined);
                persist({ ...chat, title });
              }
            }}
          >
            <input
              required
              name="title"
              aria-label="Chat title"
              maxLength={80}
              defaultValue={chat.title}
            />
            <Button>Save title</Button>
          </form>
        </Modal>
      )}
      {chat && edit === "delete" && (
        <Modal title="Delete this chat?" close={() => setEdit(undefined)}>
          <div className="stack">
            <p>
              This will permanently delete “{chat.title}”. Your workouts and
              logs will stay.
            </p>
            <div className="row">
              <Button variant="outline" onClick={() => setEdit(undefined)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setEdit(undefined);
                  persist(chat, true);
                }}
              >
                Delete permanently
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {chat && review !== undefined && turns[review]?.draft && (
        <LogReview
          initial={turns[review].draft!}
          close={() => setReview(undefined)}
          save={(rows) => {
            if (!canSave || saving) return;
            log(rows);
            setReview(undefined);
            persist({
              ...chat,
              turns: turns.map((m, i) =>
                i === review
                  ? {
                      ...m,
                      answer: "Submitted these entries to Progress.",
                      logged: true,
                      draft: rows.map(({ id, sets, reps, kg }) => ({
                        id,
                        sets,
                        reps,
                        kg,
                      })),
                    }
                  : m,
              ),
            });
          }}
        />
      )}
    </div>
  );
}
