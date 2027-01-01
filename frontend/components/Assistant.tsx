import { useState } from "react";
import { Bot } from "lucide-react";
import {
  Profile,
  goals,
  gear,
  avoid,
  levels,
  Routine,
  byId,
  makePlan,
} from "@/lib/training";

import { cloud, preview, request, googleEnabled } from "@/lib/cloud";
import { Button, Select, Modal } from "./ui/shared";
type Props = { profile: Profile; close: () => void };
function Preferences({ p, set }: { p: Profile; set: (p: Profile) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {(["goal", "level", "equipment", "injury"] as const).map((k, i) => (
        <label key={k}>
          {["Goal", "Level", "Equipment", "Injury to avoid"][i]}
          <Select
            label={k}
            options={[goals, levels, gear, avoid][i]}
            value={p[k]}
            change={(v) => set({ ...p, [k]: v })}
          />
        </label>
      ))}
      <label className="col-span-2">
        Training days per week
        <Select
          label="Days"
          options={["1", "2", "3", "4", "5", "6"]}
          value={String(p.days)}
          change={(v) => set({ ...p, days: +v })}
        />
      </label>
    </div>
  );
}
export function Account({
  profile,
  email,
  submit,
  close,
}: Props & { email?: string; submit: (p: Profile) => void }) {
  const [p, set] = useState(profile),
    [mode, toggle] = useState(false),
    [message, say] = useState(""),
    [pending, busy] = useState(false);
  async function google() {
    if (!cloud || pending) return;
    busy(true);
    say("");
    try {
      if (!(await googleEnabled())) {
        say("Google sign-in isn’t enabled yet. Please use email for now.");
        busy(false);
        return;
      }
      const { error } = await cloud.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: location.origin + "/",
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch {
      say("Couldn’t connect to Google. Try again or use email.");
      busy(false);
    }
  }
  return (
    <Modal title="Training profile" close={close}>
      <div className="stack">
        {email ? (
          <div className="row justify-between">
            <p>{email}</p>
            <Button
              variant="outline"
              onClick={async () => {
                const result = await cloud?.auth.signOut({ scope: "local" });
                if (!result?.error) location.reload();
                else say(result.error.message);
              }}
            >
              Sign out
            </Button>
          </div>
        ) : cloud ? (
          <form
            className="stack note"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const creds = {
                email: String(fd.get("email")),
                password: String(fd.get("password")),
              };
              say("Connecting…");
              const result = mode
                ? await cloud!.auth.signUp(creds)
                : await cloud!.auth.signInWithPassword(creds);
              if (result.error) say(result.error.message);
              else if (!result.data.session)
                say("Check your email to confirm your account.");
              else location.reload();
            }}
          >
            <p>
              Guest workouts stay in this browser. Your account has separate
              cloud data.
            </p>
            <Button
              type="button"
              disabled={pending}
              onClick={google}
              className="bg-white text-[#1f1f1f] hover:bg-[#edf2ff]"
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"
                />
              </svg>
              {pending ? "Connecting…" : "Continue with Google"}
            </Button>
            {message && <p role="status">{message}</p>}
            <div className="auth-divider">or use email</div>
            <input
              required
              autoComplete="email"
              type="email"
              name="email"
              aria-label="Email"
              placeholder="Email"
            />
            <input
              required
              type="password"
              autoComplete={mode ? "new-password" : "current-password"}
              minLength={8}
              name="password"
              aria-label="Password"
              placeholder="Password (8+ characters)"
            />
            <div className="row">
              <Button disabled={pending}>{mode ? "Sign up" : "Sign in"}</Button>
              <button
                type="button"
                onClick={() => {
                  toggle(!mode);
                  say("");
                }}
              >
                {mode ? "Use existing account" : "Create account"}
              </button>
            </div>
          </form>
        ) : (
          <p className="note">
            This demo saves workouts and chat history in this browser. No account is needed.
          </p>
        )}
        {email && message && <p role="status">{message}</p>}
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit(p);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label>
              Age
              <input
                type="number"
                min="13"
                max="120"
                value={p.age}
                onChange={(e) => set({ ...p, age: e.target.value })}
              />
            </label>
            <label>
              Weight (kg)
              <input
                type="number"
                min="1"
                max="700"
                step=".1"
                value={p.weight}
                onChange={(e) => set({ ...p, weight: e.target.value })}
              />
            </label>
          </div>
          <Preferences p={p} set={set} />
          <Button>Save profile</Button>
        </form>
      </div>
    </Modal>
  );
}
export function Planner({
  profile,
  submit,
  close,
}: Props & { submit: (rs: Routine[]) => void }) {
  const [p, set] = useState(profile),
    [plan, result] = useState<Omit<Routine, "id">[]>([]),
    [source, label] = useState(""),
    [busy, wait] = useState(false);
  async function generate() {
    wait(true);
    const { age, weight, ...prefs } = p;
    try {
      if (preview) throw Error();
      const out = await request("plan", prefs);
      label([out.source, out.notice].filter(Boolean).join(" · "));
      result(out.plan);
    } catch {
      label("Rule-based · on device");
      result(makePlan(p));
    } finally {
      wait(false);
    }
  }
  const incomplete = plan.some((r) => !r.ids.length);
  return (
    <Modal title="Weekly planner" close={close}>
      <div className="stack">
        {!plan.length ? (
          <>
            <Preferences p={p} set={set} />
            <p>
              Includes bodyweight exercises. Injury filters exclude related
              muscle groups, but cannot assess safety. Review your plan with a
              professional if injured.
            </p>
            <p>
              {preview
                ? "This preview uses on-device rules."
                : "Serverpod uses these five preferences to build your plan. Your age, weight and workout history stay on this device."}
            </p>
            <Button disabled={busy} onClick={generate}>
              <Bot size={19} />
              {busy ? "Planning…" : "Generate plan"}
            </Button>
          </>
        ) : (
          <>
            <p>
              {source} · {p.goal} · {p.equipment}
            </p>
            {plan.map((r) => (
              <div key={r.name} className="note">
                <strong>{r.name}</strong>
                <p>
                  {r.ids.map((i) => byId(i).name).join(" · ") ||
                    "No suitable exercises for this day."}
                </p>
                <p>{r.target} per exercise</p>
              </div>
            ))}
            <p>
              {incomplete
                ? "Try fewer days or a different equipment selection."
                : "Unlisted days are rest days. Adjust targets to your ability and stop if you feel pain."}
            </p>
            <div className="row">
              <Button variant="outline" onClick={() => result([])}>
                Edit
              </Button>
              <Button
                className="grow"
                disabled={incomplete}
                onClick={() =>
                  submit(plan.map((r) => ({ ...r, id: crypto.randomUUID() })))
                }
              >
                Save as workouts
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
