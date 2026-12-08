# CourtVision

NBA player performance predictor with an AI agent. Portfolio project for AI/agent new-grad SWE roles.

## What it does
- Predicts a player's next-game stats (points, rebounds, assists) with a range (e.g. 24.1 pts, 19–29).
- Inputs: last N games (rolling/weighted averages), opponent defense vs the player's position, pace, rest days/back-to-backs, home/away, the player's injury status, and teammates who are out (usage boost).
- A chat agent answers questions like "Tatum vs MIA tonight, Brown is out — over 27.5?" by calling tools (get_player_logs, get_injuries, predict, explain_prediction) and explaining which factors drove the number.

## Architecture
- web/ — Next.js (TypeScript, App Router, Tailwind) deployed on Vercel. Frontend + API routes. The agent lives in a route handler using the Vercel AI SDK with tool calling; tools call the AWS API.
- ml/ — Python 3.12, managed with uv. pandas for features, LightGBM for the model (quantile regression for ranges). Data from nba_api; injuries from ESPN's public endpoint.
- infra/ — AWS CDK (TypeScript). Run via npx cdk (no global installs).
  - Ingest Lambda (EventBridge, daily): pulls game logs + injuries -> S3 as Parquet.
  - Train Lambda (EventBridge, weekly): builds features, trains model, saves model to S3.
  - Predict Lambda behind API Gateway: loads model, returns prediction + range + top factors.
  - DynamoDB caches predictions. Python Lambdas are Docker container images (pandas + LightGBM exceed the zip size limit).

## Milestones
0. ✅ Repo setup — .gitignore (Node + Python), README, CLAUDE.md, .vscode settings.

1. ✅ Data exploration — pulled game logs with nba_api; explored in notebooks (01_explore).
   - Learned: API returns games newest-first; GAME_DATE is text; MATCHUP encodes home/away + opponent.

2. ✅ Features + baseline — ml package (data, features, dataset, evaluate) with unit tests.
   - Features: rolling PTS/REB/AST/MIN averages (5, 10, season), REST_DAYS, MISSED_BEFORE
     (team schedule vs player games), HOME, OPP_PTS_ALLOWED_AVG (opponent's last 10).
   - Leakage protection: shift(1) before every rolling calc, grouped per player;
     test perturbs a game's outcome and asserts its features don't change.
   - Team is recorded per game (point-in-time correct; handles trades).

3. ✅ Model — LightGBM trained on league-wide data (3 seasons, ~78K player-games, 1 API call/season).
   - First attempt (12 players, 460 rows) overfit: train MAE 3.8 vs test 7.8; lost to baseline.
   - Fix was more data, not a different model.
   - Result (test = Feb–Apr 2025, rotation players): MAE 5.05 vs 5.19 season-average baseline (~2.7%).
   - Quantile models (p10/p90) give 80% ranges; actual coverage 78.3%.
   - `uv run python -m ml.train` evaluates on held-out games, then retrains on all data;
     saves models + metadata.json (features, metrics).

4. ✅ Serving — predict.py reuses training feature code via a placeholder row
   (test guarantees no training/serving skew). Lambda handler returns 200/400/404.
   - Containerized (ARM64, Lambda base image); tested locally with the Runtime Interface Emulator.
   - Local cold start ~0.9s, warm prediction ~50ms.

5. ✅ AWS deploy with CDK — separate `courtvision` AWS account (Organizations), $10 budget alert.
   - Stack: S3 data bucket, ingest Lambda (daily 3 AM PT via EventBridge),
     predict Lambda, HTTP API (GET /predict). Least-privilege grants per Lambda.
   - stats.nba.com silently blocks AWS IPs (ReadTimeout). Fixed by routing ingest through a
     residential proxy; URL stored as SSM SecureString `/courtvision/nba-proxy-url`,
     readable only by the ingest Lambda.

6. ✅ Next.js UI on Vercel — live at https://court-vision-app.vercel.app
   - BFF pattern: browser → Next.js route handlers (/api/predict, /players, /games)
     → API Gateway. Backend URL stays server-side; one retry on 503 cold starts.
   - Bold UI with design tokens (Tailwind v4 @theme) and next/font; prediction card
     with 80% range bar; optional points line computes the lean client-side.
   - Recharts chart of last 15 games vs the predicted band; date dropdown for the
     next 14 days built from the visitor's local clock (avoids UTC hydration mismatch).

6.5. ✅ Schedule awareness — daily ingest also saves the NBA schedule (ScheduleLeagueV2)
     to S3; GET /upcoming returns a player's next 6 games; /predict rejects games
     that aren't scheduled (404 with the real next game) and takes home/away from
     the schedule, not the request.
   - UI: one Matchup dropdown ("Thu, Dec 10, @DET") replaces opponent/date/home —
     invalid matchups can't be entered.
   - "Not final" status check instead of a clock check avoids UTC vs Pacific bugs.
   - Deploy ordering: ran ingest manually right after deploy so /predict never
     read a missing schedule.parquet.

7. ⬜ Agent with tool calling.
8. ⬜ README, architecture diagram, metrics, demo GIF, resume bullets.

## Known limitations
- Predictions only valid for a player's NEXT game (features are as of today).
- Container Lambda cold start can exceed API Gateway's 30s limit on the first request.
- API is public with no auth or rate limiting; CORS currently allows '*'.
- predict_for_player doesn't verify the matchup is on the real schedule.

## Environment
- macOS, Apple Silicon. Node 26 (installed via .pkg), uv + Python 3.12, Docker Desktop, Git.
- Never use sudo. Never install npm packages globally; use npx or project dependencies.
- AWS: use a dedicated IAM user/profile for this project and a $10 budget alert. Never commit credentials or .env files.

## How to work with me (Daniel)
- Explain the why before the how, in plain language.
- Work one milestone at a time, in small steps. Don't jump ahead.
- After each step, output command lines to run and what to expect.
- Keep code readable over clever; comment non-obvious lines.
- At the end of each milestone, ask me 2–3 interview-style questions about what we built.
- Suggest a git commit (with a clear message) at natural checkpoints.

## Cleanup
cd ~/Projects/CourtVision/infra
npx cdk gc --unstable=gc --profile courtvision