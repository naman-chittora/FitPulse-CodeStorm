# FitPulse AI | CodeStorm

Build a workout from a muscle map, record it in English or Hinglish, and see what changed over time. This separate edition serves a Next.js export and a Dart workout planner on Serverpod Cloud. It can run without a login, a database, or API keys.

Based on [Naman Chittora’s FitPulse AI](https://github.com/naman-chittora/FitPulse-AI/tree/3b761af770f4c99a2decb86f48fd381e03eb53f0). The original project and its Vercel deployment are independent.

## Deploy the included build

1. Use your account created through the [CodeStorm console link](https://serverpod.dev/to/codestorm-console). If you have already done this, use that same account.
2. Install the [Dart SDK](https://dart.dev/get-dart) if needed. Use the current stable release. The build was tested with Dart 3.14.5. Flutter users can use the included Dart SDK.
3. In Windows, open the extracted folder with this README and double-click **Deploy-Windows.cmd**. This installs the official Cloud CLI if missing, restores packages and runs the launch command. The script pauses before launch. It does not push to GitHub.
4. Follow the browser sign-in prompt. Choose a **new project** with a unique ID, for example `fitpulse-naman` if available. Leave the database off. Check that the console shows the expected trial and review pricing before you confirm. If it shows a charge you do not want, stop there.
5. Wait for rollout. Copy the actual **Web** URL from the console. It normally has the form `https://<project-id>.serverpod.space/`. Open it in an incognito window. Run the demo below and refresh the coach page. Use that working Web URL for [CodeStorm on Unstop](https://unstop.com/hackathons/codestorm-igdtuw-delhi-1854921).

The same steps in a terminal, starting beside this README, are below. Use the [Cloud CLI guide](https://docs.serverpod.dev/cloud/getting-started/installation) if the scloud command is missing from PATH.

```sh
dart install serverpod_cloud_cli
cd fitpulse
dart pub get
scloud launch
```

If you already have a working Serverpod CLI, you can use `serverpod cloud launch` in the fitpulse directory. The web build is included in fitpulse/fitpulse_server/web/site. You can skip npm for the initial deployment. No private credentials belong in the archive or in Git.

## One-minute demo

1. Open Explore, select Chest, and view a movement demonstration. The library includes 53 exercises.
2. Choose Workouts → Generate plan. Pick three days and dumbbells. Generate the plan, look for “Serverpod · Rule-based”, then save it. “On device” means the fallback ran. Check the POST to /api/plan if that happens.
3. Open AI Coach and enter “Aaj bench press 40kg ke 3 sets 10 reps aur 20 pushups kiye”. Select **Review log**, check both entries, then choose **Confirm and save**. Use invented data in the demo.
4. Ask “Review my last workout”. Open Progress and refresh to see the saved log.

The guest coach uses built-in rules. Gemini streaming, account sync and Supabase login belong to the original signed-in edition. Browser storage is specific to the device and origin. The planner receives goal, level, equipment, days and the injury filter. It does not receive age, weight, chat text or logs. The filters are approximate and cannot establish exercise safety.

## Suggested submission description

FitPulse AI helps users turn everyday gym notes into a training history. Explore 53 movements on an interactive muscle map, generate a weekly plan for the equipment you have, and log a session in English or Hinglish. Review parsed sets, reps and weights before saving, then track progress over time. This guest edition uses Serverpod for web hosting and workout planning, with a built-in coach and local storage for chats and logs.

## Local development

Run these commands from the repository root to serve the prebuilt app at http://localhost:8082.

```sh
cd fitpulse/fitpulse_server
dart pub get
dart test test/planner_test.dart
dart run bin/main.dart
```

To change the UI or filters, start in the frontend folder with Node 24 and run the commands below. The packaging step replaces the generated site and refreshes the Dart catalogue and parity fixtures. Restart the backend afterwards.

```sh
npm ci
npm run check
npm test
npm run package:serverpod
```

The frontend/original folder preserves reference material and the legacy routes used in the TypeScript regression tests. Those routes are outside the exported app. Exercise, illustration and font credits are included in the frontend licence files and the web build.

## Optional private GitHub copy

The extracted folder is a separate Git repository with no remote. Publishing to GitHub is optional for deployment. If a new private repository has not already been created, you can run the following in this folder using GitHub CLI while signed in as naman-chittora. The create command stops if the name already exists.

```sh
gh auth status
git remote -v
gh repo create naman-chittora/FitPulse-CodeStorm --private --source=. --remote=origin --push
```

Confirm the remote list is empty before creating a repository. Keep any production deployment settings separate from this demo.
