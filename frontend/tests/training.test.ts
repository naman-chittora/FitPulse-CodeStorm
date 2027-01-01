import { localCoach } from "../lib/coach";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  exercises,
  matches,
  makePlan,
  initial,
  eligible,
  progression,
  gear,
  levels,
  avoid,
} from "../lib/training";
import { POST as plan } from "../original/api/plan/route";
import { POST as coach } from "../original/api/coach/route";
const req = (input: unknown) =>
  new Request("http://localhost/api/test", {
    method: "POST",
    body: JSON.stringify(input),
  });
test("each movement has a unique ID, both media files and instructions", () => {
  assert.equal(new Set(exercises.map((e) => e.id)).size, exercises.length);
  for (const e of exercises) {
    assert.equal(e.steps.length, 3);
    assert.ok(e.mistake);
    for (const ext of ["jpg", "gif"])
      assert.ok(existsSync("public/moves/" + e.id + "." + ext));
  }
});
test("the example query combines level, muscle and equipment", () => {
  assert.deepEqual(
    exercises
      .filter((e) => matches(e, "chest exercises with dumbbells for beginners"))
      .map((e) => e.name),
    ["Dumbbell Bench Press", "Dumbbell Fly"],
  );
});
test("all settings honor the eligible pool and reject unknown Gemini IDs", () => {
  for (const equipment of gear)
    for (const level of levels)
      for (const injury of avoid)
        for (let days = 1; days <= 6; days++) {
          const p = { ...initial, equipment, level, injury, days };
          const pool = eligible(p).map((e) => e.id);
          const week = makePlan(p, [999, 44, 95]);
          assert.equal(week.length, days);
          for (const day of week) {
            assert.equal(day.ids.length, new Set(day.ids).size);
            assert.ok(day.ids.every((id) => pool.includes(id)));
          }
        }
});
test("knee filter excludes squat variations", () =>
  assert.ok(
    !eligible({ ...initial, injury: "Knee" }).some((e) =>
      e.name.includes("Squat"),
    ),
  ));
test("the coach offers relevant substitutions", () =>
  assert.ok(
    localCoach("replace barbell bench press", initial).ids.includes(575),
  ));
test("pain question goes to a fixed safety response", async () => {
  const reply = await (
    await coach(
      req({ profile: initial, question: "replace squats, my knee hurts" }),
    )
  ).json();
  assert.deepEqual(reply.ids, []);
  assert.match(reply.answer, /clinician/);
});
test("invalid request bodies return HTTP 400", async () => {
  assert.equal((await plan(req({ ...initial, days: 9 }))).status, 400);
  assert.equal(
    (await coach(req({ profile: initial, question: "" }))).status,
    400,
  );
});
test("planner works without a provider key", async () => {
  delete process.env.GEMINI_API_KEY;
  const out = await (await plan(req(initial))).json();
  assert.equal(out.source, "Rule-based");
  assert.equal(out.plan.length, 3);
  assert.ok(out.plan.every((r: { ids: number[] }) => r.ids.length > 0));
});
test("progression uses two separate days at a matching load", () => {
  const last = {
    id: 223,
    sets: 3,
    kg: 6,
    reps: 12,
    date: "2026-01-04",
    uid: "a",
  };
  assert.match(progression([last, last]), /Repeat/);
  assert.match(
    progression([last, { ...last, date: "2026-01-01" }]),
    /weight increase/,
  );
});
test("mock Gemini ranking excludes an invented movement and keeps secrets server-side", async () => {
  const old = globalThis.fetch;
  try {
    process.env.GEMINI_API_KEY = "mock";
    globalThis.fetch = async (_, options) => {
      assert.ok(!String(options?.body).includes("mock"));
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    ids: [999, 228],
                    answer: "Try a fly.",
                  }),
                },
              ],
            },
          },
        ],
      });
    };
    const out = await (await plan(req(initial))).json();
    assert.equal(out.source, "Gemini + rules");
    assert.equal(out.plan[0].ids[0], 228);
    assert.ok(!JSON.stringify(out).includes("999"));
  } finally {
    globalThis.fetch = old;
    delete process.env.GEMINI_API_KEY;
  }
});

test("follow-ups reference the ordered exercises and keep equipment restrictions", () => {
  const question = "Build a full-body workout with no equipment";
  const first = { question, ...localCoach(question, initial) };
  assert.ok(first.ids.length >= 2);
  const follow = localCoach("How do I do the second one?", initial, [first]);
  assert.deepEqual(follow.ids, [first.ids[1]]);
  assert.match(follow.answer, /mistake/);
  const swap = localCoach("Replace the first one", initial, [first]);
  assert.ok(!swap.ids.includes(first.ids[0]));
  assert.ok(
    swap.ids.every(
      (id) => exercises.find((e) => e.id === id)?.equipment === "Bodyweight",
    ),
  );
});
test("rejects fabricated ids, long histories and invalid history types", async () => {
  const turn = { question: "test", answer: "test", ids: [9999] };
  for (const history of [[turn], Array(7).fill({ ...turn, ids: [] }), "bad"])
    assert.equal(
      (await coach(req({ profile: initial, question: "Help", history })))
        .status,
      400,
    );
});
test("verified users can ask a follow-up, quota denial blocks provider and guests cannot spend", async () => {
  const old = globalThis.fetch;
  const env = { ...process.env };
  try {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.GEMINI_ALLOWED_USER_IDS = "different-user";
    let sends = 0,
      quota = "ok",
      payload: any,
      auth = "";
    globalThis.fetch = async (url, opts) => {
      if (String(url).includes("/auth/v1/user"))
        return Response.json({ id: "verified-user", is_anonymous: false });
      if (String(url).includes("/rpc/fitpulse_reserve_ai")) {
        auth = new Headers(opts?.headers).get("Authorization") ?? "";
        return Response.json(quota);
      }
      sends++;
      payload = JSON.parse(String(opts?.body));
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    answer: "Press up with control.",
                    ids: [575],
                  }),
                },
              ],
            },
          },
        ],
      });
    };
    const call = async (signed = true) => {
      const r = req({
        profile: { ...initial, weight: "private" },
        question: "How do I do the first one?",
        history: [
          { question: "Chest exercises", answer: "Push-Up", ids: [575] },
        ],
      });
      if (signed) r.headers.set("authorization", "Bearer mock-token");
      return (await coach(r)).json();
    };
    assert.match((await call(false)).notice, /Sign in/);
    assert.equal((await call()).source, "Gemini");
    assert.equal(auth, "Bearer mock-token");
    assert.deepEqual(
      payload.contents.map((c: any) => c.role),
      ["user", "model", "user"],
    );
    assert.ok(!JSON.stringify(payload).includes("private"));
    quota = "daily";
    assert.match((await call()).notice, /20 requests/);
    assert.equal(sends, 1);
  } finally {
    globalThis.fetch = old;
    process.env = env;
  }
});
test("ordinary bench press wording and dumbbell swaps find useful choices", () => {
  assert.deepEqual(
    localCoach("How do I do a bench press?", {
      ...initial,
      level: "Intermediate",
    }).ids,
    [44],
  );
  assert.ok(
    localCoach("Replace dumbbell bench press", initial).ids.includes(575),
  );
});

import { logDraft, trainingReply, validRecent } from "../lib/coach-tools";
import { readGemini } from "../lib/stream";

test("workout drafts handle kg, bodyweight, English and Hinglish", () => {
  const expected = [
    { id: 44, sets: 3, reps: 10, kg: 40 },
    { id: 575, sets: 1, reps: 20, kg: 0 },
  ];
  assert.deepEqual(
    logDraft("Aaj bench press 40kg ke 3 sets 10 reps aur 20 pushups kiye"),
    expected,
  );
  assert.deepEqual(
    logDraft("Did bench press 40kg 3 sets of 10 and 20 push-ups"),
    expected,
  );
  assert.deepEqual(
    logDraft("Log 3×10 dumbbell curls at 8 kg and 15 push-ups")?.[0],
    { id: 225, sets: 3, reps: 10, kg: 8 },
  );
  for (const q of [
    "Log curls 20 reps",
    "Log 20 pushups and 8 unknowns",
    "Log bench press 20lb 3x8",
    "Log bench press -8 kg 3x10",
    "Log 3000 pushups",
    "My knee hurts, log 20 squats",
    "Should I log 20 pushups?",
  ])
    assert.equal(logDraft(q), undefined, q);
});
test("workout summary uses only the latest day for totals and prior date for comparison", () => {
  const logs = [
    { uid: "a", date: "2026-12-17", id: 225, sets: 3, reps: 10, kg: 8 },
    { uid: "b", date: "2026-12-17", id: 575, sets: 1, reps: 15, kg: 0 },
    { uid: "c", date: "2026-12-11", id: 225, sets: 2, reps: 9, kg: 8 },
  ];
  const reply = trainingReply("Review my last workout", logs)!;
  assert.match(reply.answer, /4 sets · 45 reps · 240 kg/);
  assert.match(reply.answer, /2026-12-11/);
  assert.equal(
    trainingReply("my shoulder hurts, review my last workout", logs),
    undefined,
  );
  assert.ok(!validRecent(Array(13).fill(logs[0])));
  assert.ok(!validRecent([{ ...logs[0], id: 123456 }]));
});
function frames(raw: string) {
  const bytes = new TextEncoder().encode(
    raw
      .match(/[\s\S]{1,7}/gu)!
      .map(
        (text) =>
          "data: " +
          JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }) +
          "\r\n\r\n",
      )
      .join(""),
  );
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 3)
        c.enqueue(bytes.slice(i, i + 3));
      c.close();
    },
  });
}
test("streaming survives split unicode characters and escaped JSON strings", async () => {
  const data = {
    answer: '**Start**\nTry “3 × 10” with a "pause". 💪',
    ids: [575],
  };
  const pieces: string[] = [];
  assert.deepEqual(
    await readGemini(frames(JSON.stringify(data)), (s) => pieces.push(s)),
    data,
  );
  assert.equal(pieces.join(""), data.answer);
  assert.ok(pieces.length > 1);
});
test("streaming API grounds Gemini in movement cues and limits workout fields", async () => {
  const old = globalThis.fetch;
  const env = { ...process.env };
  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.GEMINI_API_KEY = "fake";
    let seen = "",
      endpoint = "";
    globalThis.fetch = async (url, opts) => {
      endpoint = String(url);
      seen = String(opts?.body);
      return new Response(
        frames(JSON.stringify({ answer: "Move with control.", ids: [575] })),
      );
    };
    const r = req({
      profile: initial,
      question: "How to do a push-up?",
      logs: [
        {
          id: 225,
          sets: 3,
          reps: 12,
          kg: 6,
          date: "2026-12-18",
          uid: "secret-identifier",
        },
      ],
    });
    r.headers.set("accept", "application/x-ndjson");
    const messages = (await (await coach(r)).text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.match(endpoint, /streamGenerateContent/);
    assert.match(seen, /mistake/);
    assert.match(seen, /2026-12-18/);
    assert.doesNotMatch(seen, /secret-identifier/);
    assert.equal(messages.at(-1).reply.source, "Gemini");
    assert.equal(messages.map((x) => x.delta).join(""), "Move with control.");
  } finally {
    globalThis.fetch = old;
    process.env = env;
  }
});
