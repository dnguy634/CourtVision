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
0. Repo setup: folders, .gitignore (Node + Python), README skeleton, first commit.
1. Pull game logs with nba_api locally; explore in a Jupyter notebook.
2. Feature engineering + season-average baseline. NO DATA LEAKAGE: features for a game may only use games before it.
3. Train LightGBM, backtest by date against the baseline (MAE), quantile ranges.
4. Local predict() function, then wrap as Lambda handlers; test containers locally with Docker.
5. Deploy AWS with CDK.
6. Next.js UI: player search, prediction card, charts.
7. Agent with tool calling.
8. README, architecture diagram, metrics, demo GIF, resume bullets.

## Known risks
- stats.nba.com often blocks AWS IPs; test ingestion from Lambda early. Fallback: balldontlie API or run ingestion locally and upload to S3.
- Container Lambda cold starts; document rather than pay for provisioned concurrency.

## Environment
- macOS, Apple Silicon. Node 26 (installed via .pkg), uv + Python 3.12, Docker Desktop, Git.
- Never use sudo. Never install npm packages globally; use npx or project dependencies.
- AWS: use a dedicated IAM user/profile for this project and a $10 budget alert. Never commit credentials or .env files.

## How to work with me (Daniel)
- I'm learning. Explain the why before the how, in plain language.
- Work one milestone at a time, in small steps. Don't jump ahead.
- After each step, tell me the exact command to run and what output to expect.
- Keep code readable over clever; comment non-obvious lines.
- At the end of each milestone, ask me 2–3 interview-style questions about what we built.
- Suggest a git commit (with a clear message) at natural checkpoints.