import {
  byId,
  eligible,
  exercises,
  extra,
  makePlan,
  Profile,
  Exercise,
} from "./training";
export type Turn = { question: string; answer: string; ids: number[] };
export type Reply = Turn & {
  source: string;
  notice?: string;
  sensitive?: boolean;
};
export function validHistory(h: unknown): h is Turn[] {
  return (
    Array.isArray(h) &&
    h.length <= 6 &&
    h.every(
      (t) =>
        t &&
        typeof t.question === "string" &&
        t.question.length <= 400 &&
        typeof t.answer === "string" &&
        t.answer.length <= 2400 &&
        Array.isArray(t.ids) &&
        t.ids.length <= 6 &&
        t.ids.every((x: unknown) => typeof x === "number" && !!byId(x)),
    )
  );
}
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(push|pull) ups?\b/g, "$1up")
    .replace(/\b(\w{2,}[^s\W])s\b/g, "$1")
    .trim();
const groups: [RegExp, string[]][] = [
  [/\b(chest|pecs?|pushups?|bench press)\b/, ["Chest"]],
  [/\b(push day|push workout)\b/, ["Chest", "Shoulders", "Triceps"]],
  [/\b(pull day|pull workout)\b/, ["Upper back", "Biceps", "Traps"]],
  [
    /\b(upper body)\b/,
    ["Chest", "Upper back", "Shoulders", "Biceps", "Triceps"],
  ],
  [
    /\b(leg|lower body)\b/,
    ["Quads", "Glutes", "Hamstrings", "Calves", "Adductors"],
  ],
  [/\b(back|lat|row|pullup)\b/, ["Upper back", "Lower back"]],
  [/\b(arm)\b/, ["Biceps", "Triceps", "Forearms"]],
  [/\b(core|abs?|abdominal|stomach)\b/, ["Abs", "Obliques"]],
  [/\b(shoulder|delt)\b/, ["Shoulders"]],
  [/\bbicep\b/, ["Biceps"]],
  [/\btricep\b/, ["Triceps"]],
  [/\b(quad|squat)\b/, ["Quads"]],
  [/\b(hamstring|deadlift)\b/, ["Hamstrings"]],
  [/\b(glute|butt)\b/, ["Glutes"]],
  [/\b(calf|calve)\b/, ["Calves"]],
  [/\btrap\b/, ["Traps"]],
  [/\bforearm\b/, ["Forearms"]],
  [/\badductor\b/, ["Adductors"]],
  [/\boblique\b/, ["Obliques"]],
];
export const sensitive = (s: string) =>
  /\b(pain\w*|hurt\w*|injur\w*|ach(?:e|es|ing)|sore\w*|swoll\w*|swelling|medical|surgery|pregnan\w*|dizz\w*|symptom\w*|fracture\w*|faint\w*|numb\w*|rehab\w*|diagnos\w*|torn|sprain\w*|bleeding|dard|cant breathe|shortness of breath)\b/i.test(
    s.replace(/['’]/g, ""),
  );

function named(q: string) {
  const exact = exercises
    .filter((e) => (" " + q + " ").includes(" " + clean(e.name) + " "))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (exact) return exact;
  if (/\bbench press\b/.test(q)) return byId(/dumbbell/.test(q) ? 223 : 44);
  if (/\bsquat\b/.test(q)) return byId(95);
  if (/\bdeadlift\b/.test(q)) return byId(611);
  if (/\bpushup\b/.test(q)) return byId(575);
}
function equipment(q: string) {
  if (
    /body ?weight|no (?:gym |extra )?(?:equipment|weight|dumbbell)|without (?:any )?(?:equipment|weight|dumbbell)|nothing at home/.test(
      q,
    )
  )
    return "Bodyweight";
  if (/\bdumbbell\b|\bdb\b/.test(q)) return "Dumbbells";
  if (/\bband\b/.test(q)) return "Bands";
  if (/\bhome\b/.test(q)) return "Bodyweight";
  if (/\bgym\b/.test(q)) return "Full gym";
}
export function coachContext(
  question: string,
  p: Profile,
  history: Turn[] = [],
) {
  const q = clean(question),
    last = history.at(-1),
    prior = last?.ids.map(byId).filter(Boolean) ?? [];
  const swap =
    /\b(replace|alternative|instead|swap|substitute|something else|another|different)\b/.test(
      q,
    );
  const form =
    /\b(how (?:do|to|should|can)|form|technique|mistake|explain|perform|demonstrate|steps?|show me how)\b/.test(
      q,
    );
  const index = /\b(second|2nd)\b/.test(q)
    ? 1
    : /\b(third|3rd)\b/.test(q)
      ? 2
      : 0;
  const explicit = named(q);
  const focus = groups
    .filter(([pattern]) => pattern.test(q))
    .flatMap(([, muscles]) => muscles);
  const general = /\b(full body|whole body|weekly|week|all muscle)\b/.test(q);
  const target =
    explicit ??
    (!focus.length &&
    !general &&
    (swap || form || /\b(it|that|one|first|second|third)\b/.test(q))
      ? prior[index]
      : undefined);
  const muscles = target
    ? [target.muscle]
    : focus.length || general
      ? focus
      : prior.map((e) => e.muscle);
  const suggested =
    (swap && explicit
      ? equipment(q.replace(clean(explicit.name), ""))
      : equipment(q)) ??
    (!general && !explicit && !focus.length
      ? history
          .slice()
          .reverse()
          .map((t) => equipment(clean(t.question)))
          .find(Boolean)
      : undefined);
  const prefs = { ...p };
  if (suggested && p.equipment === "Full gym") prefs.equipment = suggested;
  if (/\bbeginner\b/.test(q)) prefs.level = "Beginner";
  const pool = eligible(prefs).filter(
    (e) =>
      (!swap || e.id !== target?.id) &&
      (!/no bench|without (?:a )?bench|dont have (?:a )?bench/.test(q) ||
        !extra[e.id]?.toLowerCase().includes("bench")),
  );
  const options = pool.filter(
    (e) =>
      (!muscles.length || muscles.includes(e.muscle)) &&
      (!suggested || suggested === "Full gym" || suggested === e.equipment),
  );
  const picks: Exercise[] = [];
  for (const m of new Set(muscles)) {
    const match = options.find((e) => e.muscle === m);
    if (match) picks.push(match);
  }
  for (const e of options) if (!picks.includes(e)) picks.push(e);
  return {
    q,
    prefs,
    swap,
    form,
    target,
    pool,
    picks,
    muscles,
    suggested,
    prior,
  };
}
export function localCoach(question: string, p: Profile, history: Turn[] = []) {
  function reply(answer: string, list: Exercise[] = [], sensitive = false) {
    return { answer, ids: list.map((e) => e.id).slice(0, 6), sensitive };
  }
  if (sensitive(question)) {
    if (/chest pain|can't breathe|shortness of breath|fainting/i.test(question))
      return reply(
        "Stop exercising and seek emergency medical help now. I can’t assess these symptoms in chat.",
        [],
        true,
      );
    return reply(
      "Stop the painful movement. I can’t assess an injury or pick a safe substitute. Ask a clinician or physiotherapist before resuming. In your profile, you can exclude affected muscle groups from future plans.",
      [],
      true,
    );
  }
  const {
    q,
    prefs,
    swap,
    form,
    target,
    pool,
    picks,
    muscles,
    suggested,
    prior,
  } = coachContext(question, p, history);
  const strength =
    /strength|stronger/.test(q) || prefs.goal === "Build strength";
  const dose = strength
    ? "3 sets of 5–6 reps"
    : prefs.goal === "General fitness"
      ? "2 sets of 10–12 reps"
      : "3 sets of 8–12 reps";
  const rest = strength ? "2–3 minutes" : "60–90 seconds";
  if (/\b(rest|break|between set)\b/.test(q))
    return reply(
      "Rest " +
        rest +
        " between working sets for your goal. Take longer after heavy compound lifts if your breathing or form hasn’t recovered. Start the next set when you can repeat the movement with control.",
      prior.filter((e) => pool.includes(e)),
    );
  if (/\b(progress\w*|plateau|heavier|increase|more weight|overload)\b/.test(q))
    return reply(
      "Track reps and load for the same exercise. Add one rep per set while keeping your form steady. When you reach the top of your rep range on two separate days, try the smallest weight increase and start at the bottom of the range again. Check Progress for your logged sets.",
    );
  if (/\b(protein|diet|nutrition|meal|food|eat|vegetarian)\b/.test(q))
    return reply(
      "Build a meal around a protein source, then add whole grains and vegetables. For a vegetarian option, try dal with rice and curd, or tofu with roti and vegetables. After training, a regular meal works too. What foods do you have available?",
    );
  if (
    /\b(fat loss|lose fat|lose weight|weight loss|burn fat|belly fat|cutting)\b/.test(
      q,
    )
  )
    return reply(
      "You can’t target fat loss in just one area. Keep a few consistent strength sessions, add walking or another activity you enjoy and eat balanced meals. Track how your strength and energy change over several weeks. Would you like a full-body session?",
    );
  if (/\b(warm up|warmup)\b/.test(q))
    return reply(
      "Start with a few minutes of easy movement, then rehearse your first exercise with a lighter load. Build up gradually without tiring yourself before your working sets.",
    );
  if (/\b(weekly|week|split|[1-6] day|plan for)\b/.test(q) && !muscles.length) {
    const days = Number(q.match(/\b([1-6]) day/)?.[1] ?? p.days);
    const week = makePlan({ ...prefs, days });
    return reply(
      week
        .map(
          (d) =>
            d.name +
            "\n" +
            (d.ids.map((id) => byId(id).name).join(", ") ||
              "No matching exercises"),
        )
        .join("\n\n") +
        "\n\nAim for " +
        dose +
        " per exercise. Use Weekly plan to customize and save.",
      week[0].ids.map(byId),
    );
  }
  if (/\b(rep|set|volume|how much|how many)\b/.test(q) && !swap)
    return reply(
      "Start with " +
        dose +
        (target && pool.includes(target)
          ? " for " + target.name
          : " per exercise") +
        ". Choose a load that leaves about two clean reps in reserve. Rest " +
        rest +
        " between sets. When every set feels controlled, add a rep.",
      target && pool.includes(target)
        ? [target]
        : prior.filter((e) => pool.includes(e)),
    );
  if (target && !swap && (form || q === clean(target.name))) {
    if (!pool.includes(target)) {
      const alternate = picks[0];
      return reply(
        target.name +
          " falls outside your profile or equipment limits." +
          (alternate
            ? " A matching exercise for " +
              alternate.muscle.toLowerCase() +
              " is " +
              alternate.name +
              ". " +
              alternate.steps.join(" ")
            : " Review your training profile."),
        alternate ? [alternate] : [],
      );
    }
    return reply(
      target.name +
        "\n" +
        target.steps.map((s, i) => i + 1 + ". " + s).join("\n") +
        "\n\nAvoid this mistake — " +
        target.mistake,
      [target],
    );
  }
  if (
    !muscles.length &&
    !swap &&
    /full body|whole body|workout|training session|routine|build muscle|gain muscle|strength|what should i train|train today/.test(
      q,
    )
  ) {
    const moves = makePlan({ ...prefs, days: 1 })[0].ids.map(byId);
    if (moves.length)
      return reply(
        "Try this session with your available equipment.\n" +
          moves.map((e, i) => i + 1 + ". " + e.name + " · " + dose).join("\n") +
          "\n\nRest " +
          rest +
          " between sets. Keep about two clean reps in reserve.",
        moves,
      );
  }
  if (swap && !target && !muscles.length)
    return reply(
      "Which movement do you want to replace, and what equipment do you have?",
    );
  if (muscles.length || suggested) {
    if (!picks.length && suggested && muscles.length) {
      const alternative = pool.find((e) => muscles.includes(e.muscle));
      if (alternative?.equipment === "Bodyweight")
        return reply(
          "I don’t have an exact match with " +
            suggested.toLowerCase() +
            " alone. If bodyweight works, try " +
            alternative.name +
            ". " +
            alternative.steps.join(" "),
          [alternative],
        );
    }
    if (!picks.length)
      return reply(
        "I don’t have a matching " +
          (muscles[0] ?? "exercise").toLowerCase() +
          " option for those constraints. Check your equipment and level in Profile, or tell me another muscle group.",
      );
    const list = picks.slice(0, swap ? 3 : 4);
    return reply(
      (swap
        ? "Instead of " +
          (target?.name ?? "that movement") +
          ", try " +
          list[0].name +
          " for " +
          list[0].muscle.toLowerCase() +
          "."
        : "Start with " +
          dose +
          " per movement. Rest " +
          rest +
          " between sets.") +
        "\n\n" +
        list.map((e) => e.name + " — " + e.steps[0]).join("\n\n"),
      list,
    );
  }
  return reply(
    "What would you like to work on today? Tell me a muscle group and your equipment, or ask about form, sets, rest, nutrition or a weekly split.",
  );
}
