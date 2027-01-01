# Deploy FitPulse AI from Windows

Work through one section at a time. Use the included Next.js project for all steps. You can deploy the guest version with no environment variables.

## A. Check a production build

Stop the development server with Ctrl+C, then run these commands in the VS Code terminal inside the folder with package.json.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd start
```

TypeScript catches inconsistent types. Tests exercise search, plan filtering, API validation, progression and a simulated Gemini response. Next compiles the project into .next. In the build summary, the circle beside / means the page was pre-rendered. The function symbol beside /api/plan and /api/coach means the server runs code for each request. Open the local URL, generate a plan and look at the Network response. Stop the server after testing.

## B. Put source control between your laptop and deployment

1. Install [Git](https://git-scm.com/downloads) if needed. Create an [empty GitHub repository](https://github.com/new) named fitpulse-ai. A private repository is fine. Leave GitHub's README, license and .gitignore options empty.
2. Replace YOUR-USERNAME below with the owner shown on GitHub. Run the first block in the project folder.

```powershell
git init
git add .
git status --short
```

Check that .env.example is present and .env.local, .next and node_modules are absent. Never commit a real key. If Git asks for your name and email, follow its prompt with your own GitHub details.

```powershell
git commit -m "Build FitPulse exercise explorer and workout log"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/fitpulse-ai.git
git push -u origin main
```

Git records a snapshot locally when you commit. Push uploads that snapshot to GitHub. The source repository alone does not run the API routes.

## C. Connect Vercel

1. Open [Vercel New Project](https://vercel.com/new). Connect GitHub, grant access to the repository, and import it. Pick the folder containing package.json as the root. Leave the Next.js preset and its build defaults in place. Use Node 24 if selecting a runtime. Leave the Output Directory override off.
2. Deploy without environment variables. Follow the build log through dependency installation, compilation and route output. Open the assigned HTTPS address. Save it for Supabase.
3. Check the home page, a GIF and POST /api/plan in browser DevTools. Look for status 200 and the Rule-based source. A label ending in “on device” means the fallback ran in the browser. Inspect the request for an error. A 405 when you open the route directly in the address bar is expected because that sends GET.
4. Visit the deployment's runtime logs when an API request fails. Build logs explain errors that happened before your app went live. Runtime logs explain errors while it was serving requests. Never log tokens, passwords, injury details or chat text.

**One safe change** — create a branch with `git switch -c learn-heading`. Edit the heading in components/FitPulse.tsx. Run tests, then use the commands below.

```powershell
git add components/FitPulse.tsx
git commit -m "Try a shorter explorer heading"
git push -u origin learn-heading
```

Open the preview URL from Vercel. Under normal Git integration settings your production address still serves main. Merge the pull request on GitHub when ready. Run `git switch main` followed by `git pull` locally. For a bad release, revert its commit on GitHub or restore the previous working deployment in Vercel. Restoring application code does not undo database changes.

## D. Add Supabase Auth and PostgreSQL

1. Create a [Supabase project](https://supabase.com/dashboard) and keep the database password private. Open SQL Editor, paste the contents of supabase.sql and run once. Inspect the empty training table. Check that email and password authentication is enabled.
2. Under Authentication URL Configuration set Site URL to your production HTTPS address. Allow that address and http://localhost:3000 for redirects. Email confirmation may return you to your Site URL. You can sign in locally after confirming.
3. From project connection settings copy the project URL and the **publishable** key. Never use a secret key or service role key in this app.
4. Run `Copy-Item .env.example .env.local` once in PowerShell. In VS Code set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local. Restart the dev server. Open the profile icon, select Create account, sign up with a test address you control, confirm the email if requested, and sign in.
5. Favorite an exercise. Wait for Saving to disappear. Inspect training in the Supabase Table Editor. One row has your user UUID, a revision and a JSON payload. Refresh and sign in on a second browser to verify persistence. Sign out and the original guest history reappears. Guest data never silently joins your cloud account.
6. In Vercel project settings add the same two names and values to Production environment variables. Redeploy. For isolated previews, use a separate development Supabase project or leave the preview variables unset. Test the production address in a fresh browser.

**Why can the browser have these keys?** The publishable key identifies the project. Supabase Auth issues a user session. The database evaluates row-level security for that session. The SQL policy requires auth.uid() to equal user_id for reads and writes. A second account should see an empty history. Test that with fictional records.

The revision is a simple safeguard against two tabs overwriting each other. Each save updates only the expected revision. After a conflict, reload and reapply your change. This demo rewrites one JSON document on every save. For a larger app, split logs, routines and favorites into related tables with their own policies, migrations and indexes.

## E. Google sign-in

The current deployment uses [FitPulse on Vercel](https://fit-pulse-ai-eight.vercel.app/) and the [Fitpulse Supabase project](https://supabase.com/dashboard/project/ubykjsjkinbfyfubtcfn/auth/providers). Use your own project URLs when deploying a fork.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure branding and audience if prompted. Create an OAuth client of type **Web application**. Set the JavaScript origin to `https://fit-pulse-ai-eight.vercel.app` and the authorized redirect URI to `https://ubykjsjkinbfyfubtcfn.supabase.co/auth/v1/callback`. For testing mode, add the Google accounts that should be able to try it. Choose an external audience and publish the consent configuration when ready for public sign-in.
2. In Supabase, open **Authentication → Sign In / Providers → Google**. Enter the client ID and secret directly there, enable the provider and save. Keep the secret out of your code, chat and browser environment variables.
3. Check [URL Configuration](https://supabase.com/dashboard/project/ubykjsjkinbfyfubtcfn/auth/url-configuration). Set the site URL and allow the exact return URL `https://fit-pulse-ai-eight.vercel.app/`. For local testing also allow `http://localhost:3000/`.
4. Open Profile → Continue with Google. The button checks live provider settings each time. If disabled, email sign-in remains available. After activation, select a Google account and return in the same browser to complete PKCE. Verify the account email, refresh, then sign out. No rebuild is required to activate the provider.

## F. Gemini access

Production uses the Supabase session and a shared database quota. The existing Fitpulse database already has this migration. For a fresh project run `supabase.sql`, then `coach-quota.sql`, then `coach-history.sql` once each. Without the quota function, cloud AI stays off. Only a server running locally without Supabase can make development calls without a login.

Set GEMINI_API_KEY and GEMINI_MODEL in Vercel Production. Use a model available to your Google AI Studio account with generateContent and structured JSON support. The earlier GEMINI_ALLOWED_USER_IDS variable is ignored. Never put Gemini keys in public variables. Configure provider spending limits separately.

Every verified, non-anonymous user can request Gemini coaching and planning. Both features share 5 attempts per UTC clock minute and 20 per UTC day per user, with 200 attempts per UTC day for the site. Failed provider calls also count. The quota table stores counters only. Built-in responses remain available after limits or provider errors. Check the source shown beneath each answer. When testing, look for Gemini and ask a follow-up about a recommended move.

The coach sends up to six recent non-sensitive exchanges, training goal, level, equipment, days, eligible exercises and relevant library instructions. Age, weight and the injury field are excluded from Gemini requests. Up to 12 recent entries can be included when the user opts in. The local log parser and progress calculator run before the model. Chat turns, including locally computed summaries and drafts, are saved in the guest browser or in an account-owned row in `coach_chats`. Deleting a chat leaves previously confirmed workout records intact.

Test the streaming endpoint with the browser Network panel. A signed-in request includes `Accept: application/x-ndjson`. Incremental text events precede the validated response. The API still supports JSON clients. Simulate quota denial before launch and verify a built-in response remains usable.

## Debug by symptom

| Symptom | First check |
| --- | --- |
| npm not recognized | Reopen VS Code after installing Node. Check node --version and npm.cmd --version. |
| package.json missing | Open the extracted project folder, not its parent. |
| Cloud sign-in missing | Both public variables must be set before the build. Restart or redeploy. |
| Empty history | Check site address, browser profile and whether you are signed in. |
| Cloud save failed | Inspect the failed request in Network, then check the SQL policy, table and revision. |
| No plan API call | Use the local or Vercel app. The separate practice preview runs its rules in the browser. |
| Local works but build fails | Run npm.cmd ci then npm.cmd run build. Check the first error and the case of imported filenames. |

## Official references

[Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables) · [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) · [Git deployments](https://vercel.com/docs/git) · [Vercel variables](https://vercel.com/docs/environment-variables) · [Supabase Auth](https://supabase.com/docs/guides/auth/passwords) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Gemini models](https://ai.google.dev/gemini-api/docs/models)
