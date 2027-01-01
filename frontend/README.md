# FitPulse web client

See the [deployment and demo instructions](../README.md). The static build runs in guest mode and calls the Serverpod web route at /api/plan. Next.js API files under original are reference code for regression tests. The original Vercel deployment notes in that folder do not apply to this edition.

Use Node 24 and npm. Run `npm ci`, then `npm run package:serverpod` from here to refresh the generated site, movement catalogue and planner tests. The web build is already packaged for initial deployment.

Movement media is adapted from Free Exercise DB, with SVG anatomy paths adapted from react-native-body-highlighter. See the exercise, anatomy, Inter and Manrope licence files in this folder.
