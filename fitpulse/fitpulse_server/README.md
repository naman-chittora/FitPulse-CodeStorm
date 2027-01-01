# FitPulse server

Run `dart pub get` followed by `dart run bin/main.dart` from this folder. The web app listens on port 8082. The POST /api/plan route only accepts goal, equipment, level, injury and days. It returns exercise IDs for the bundled movement catalogue.

Run `dart test test/planner_test.dart` for parity with the TypeScript planner. Use the [repository guide](../../README.md) to deploy.
