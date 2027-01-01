import { byId, exercises, progression, type Log } from "./training";
import { sensitive } from "./coach";

export type Entry = Pick<Log, "id" | "kg" | "sets" | "reps">;
export type Recent = Entry & { date: string };

export function validEntry(e: Entry) {
  return (
    !!e &&
    Number.isInteger(e.id) &&
    !!byId(e.id) &&
    Number.isInteger(e.sets) &&
    e.sets >= 1 &&
    e.sets <= 100 &&
    Number.isInteger(e.reps) &&
    e.reps >= 1 &&
    e.reps <= 1000 &&
    Number.isFinite(e.kg) &&
    e.kg >= 0 &&
    e.kg <= 1000
  );
}
export function validRecent(r: unknown): r is Recent[] {
  return (
    Array.isArray(r) &&
    r.length <= 12 &&
    r.every(
      (e) =>
        validEntry(e) &&
        typeof e.date === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(e.date),
    )
  );
}
export function recentLogs(logs: Log[]): Recent[] {
  return logs
    .filter(validEntry)
    .slice(0, 12)
    .map(({ id, sets, reps, kg, date }) => ({ id, sets, reps, kg, date }));
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[- ]+/g, " ")
    .replace(/(push|pull) ups?/g, "$1up")
    .replace(/s\b/g, "")
    .trim();
const aliases: [string, number][] = [
  ["bench press", 44],
  ["bench", 44],
  ["squat", 95],
  ["pushup", 575],
  ["db curl", 225],
  ["bicep curl", 225],
  ["curl", 225],
  ["db bench", 223],
  ["lat pulldown", 871],
  ["lunges", 96],
  ["crunches", 190],
  ["leg press", 419],
  ["bodyweight squats", 95],
];
const names = [
  ...exercises.map((e) => [e.name, e.id] as [string, number]),
  ...aliases,
]
  .map(([name, id]) => ({ name: norm(name), id }))
  .sort((a, b) => b.name.length - a.name.length);
function findMove(q: string) {
  const line = norm(q);
  return names.find(({ name }) => (" " + line + " ").includes(" " + name + " "))
    ?.id;
}
export function logDraft(q: string) {
  if (
    sensitive(q) ||
    !/\b(log|record|track|did|completed|finished|kiye|kiya|maare|ki|aaj)\b/i.test(
      q,
    ) ||
    /\b(how|should|plan|tomorrow|yesterday|kal|lbs?|pounds?)\b|\?/i.test(q)
  )
    return;
  const chunks = q
    .toLowerCase()
    .replace(/^(?:log|record|track)(?: this)?(?: workout)?\s*:?\s*/, "")
    .split(/[,;\n]+|\b(?:and|aur|plus)\b|\s*\+\s*/)
    .filter((c) => c.trim());
  if (!chunks.length || chunks.length > 8) return;
  const rows: Entry[] = [];
  for (const chunk of chunks) {
    const id = findMove(chunk);
    if (!id) return;
    if (/-\d|\d+\.\d+\s*(?:rep|set|x|×)|\d+\s*(?:x|×)\s*\d+\.\d/.test(chunk))
      return;
    const weight = chunk.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo)s?\b/);
    const pair = chunk.match(/\b(\d+)\s*[x×]\s*(\d+)\b/);
    const sets = pair?.[1] ?? chunk.match(/(\d+)\s*sets?\b/)?.[1];
    const reps =
      pair?.[2] ??
      chunk.match(/sets?\s+(?:of|ke)\s+(\d+)\b/)?.[1] ??
      chunk.match(/(\d+)\s*reps?\b/)?.[1] ??
      chunk.match(
        /(\d+)\s*(?:push[- ]?ups?|squats?|crunches|pull[- ]?ups?)\b/,
      )?.[1];
    if (!reps || (!weight && byId(id).equipment !== "Bodyweight")) return;
    const row = {
      id,
      sets: Number(sets ?? 1),
      reps: Number(reps),
      kg: Number(weight?.[1] ?? 0),
    };
    if (!validEntry(row)) return;
    rows.push(row);
  }
  return rows;
}

export function trainingReply(q: string, logs: Log[]) {
  if (sensitive(q)) return;
  const draft = logDraft(q);
  if (draft)
    return {
      answer:
        "Check the exercise names, sets, reps and load below. Nothing is logged until you confirm.",
      ids: [] as number[],
      source: "Workout log",
      draft,
    };
  if (/^(?:please )?(log|record)\b/i.test(q.trim()))
    return {
      answer:
        "Include the exercise, sets × reps and load in kg for each lift. For example, “Log dumbbell curls 3×10 at 8 kg, 15 push-ups”. You can review the entries before saving.",
      source: "Workout log",
      ids: [] as number[],
    };
  if (
    !/\b(my (?:recent |latest |last )?(progress|workout history|training history|stats|logs|last workout|last session|volume)|review my|what did i (?:do|train|lift)|how am i doing|show my last|analy[sz]e my (?:training|workouts?|logs))\b/i.test(
      q,
    )
  )
    return;
  const source = "Training history";
  const id = findMove(q);
  const filtered = logs.filter((l) => validEntry(l) && (!id || l.id === id));
  const last = filtered[0];
  if (!last)
    return {
      answer:
        "You don’t have any saved " +
        (id ? byId(id).name + " " : "") +
        "sets yet. Try typing “Log 20 push-ups” or use Log exercise on the Progress page.",
      source,
      ids: [] as number[],
    };
  const day = filtered.filter((l) => l.date === last.date);
  const sets = day.reduce((n, l) => n + l.sets, 0),
    reps = day.reduce((n, l) => n + l.sets * l.reps, 0);
  const volume = day.reduce((n, l) => n + l.kg * l.sets * l.reps, 0);
  const prev = filtered.find((l) => l.id === last.id && l.date !== last.date);
  const detail = day
    .slice(0, 8)
    .map(
      (l) =>
        "• " +
        byId(l.id).name +
        " · " +
        l.sets +
        " × " +
        l.reps +
        (l.kg ? " at " + l.kg + " kg" : ""),
    )
    .join("\n");
  const compare = prev
    ? "Your previous entry on " +
      prev.date +
      " was " +
      prev.sets +
      " × " +
      prev.reps +
      " at " +
      prev.kg +
      " kg. "
    : "";
  return {
    source,
    answer:
      "**Last logged day · " +
      last.date +
      "**\n" +
      sets +
      " sets · " +
      reps +
      " reps" +
      (volume
        ? " · " + Number(volume.toFixed(2)) + " kg external volume"
        : "") +
      "\n\n" +
      detail +
      (day.length > 8 ? "\nMore entries in Progress." : "") +
      "\n\n**" +
      byId(last.id).name +
      "**\n" +
      compare +
      progression(prev ? [last, prev] : [last]),
    ids: Array.from(new Set(day.map((l) => l.id))).slice(0, 6),
  };
}
