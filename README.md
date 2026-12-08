# CourtVision

**Live demo:** https://court-vision-app.vercel.app

Predicts how many points an NBA player will score in their next game, with an honest 80% range, and lets you ask an AI agent about it in plain English ("Is Maxey going over 22.5 next game?"). The agent never makes up numbers: every stat it states comes from a tool call to the prediction API.

![CourtVision demo](docs/demo.gif)

## What it does

- **Predicts points for any player's next game.** Pick a player and one of their upcoming games; the app shows a point prediction, an 80% range, and the player's last 15 games against that range.
- **Compares to a points line.** Enter a line (e.g. 22.5) and see which way the model leans, labeled honestly as a toss-up, slight edge, or clear edge.
- **Answers questions with an AI agent.** Claude resolves fuzzy player names, looks up the schedule, runs the model, and explains the result, using four tools over the same API the UI uses.
- **Stays current on its own.** A scheduled job refreshes every player's game log and the season schedule at 3 AM PT.

## Architecture

```mermaid
flowchart LR
    U["Browser"] --> V["Next.js on Vercel<br/>UI + API routes (BFF)"]
    V -->|"/api/chat"| C["Claude agent<br/>4 tools"]
    C --> V
    V -->|HTTPS| G["API Gateway"]
    G --> P["Predict Lambda<br/>LightGBM, Docker, ARM64"]
    P --> S[("S3<br/>players · team games · schedule")]
    E["EventBridge<br/>daily 3 AM PT"] --> I["Ingest Lambda"]
    I -->|residential proxy| N["stats.nba.com"]
    I --> S
    SSM["SSM Parameter Store<br/>proxy URL, encrypted"] -.-> I
```

- **Frontend and BFF:** Next.js App Router on Vercel. The browser only talks to Next.js route handlers (`/api/predict`, `/api/players`, `/api/games`, `/api/upcoming`, `/api/chat`), so the AWS URL and the Anthropic API key never reach the client.
- **Prediction API:** a Python Lambda (Docker image, ARM64) behind an HTTP API Gateway. Models load once per container, so warm predictions take about 50 ms.
- **Data pipeline:** an ingest Lambda on an EventBridge schedule pulls the season's player games, team games, and schedule into S3 as Parquet. stats.nba.com blocks AWS IP ranges, so ingest goes through a residential proxy whose URL is stored as an encrypted SSM parameter that only the ingest function can read.
- **Infrastructure as code:** everything on AWS is defined in one AWS CDK stack (TypeScript) with least-privilege grants per function.

## The model

LightGBM trained on ~78K player-games across three seasons.

| | |
|---|---|
| Mean absolute error | **5.05 points** (season-average baseline: 5.19) |
| 80% range coverage | **78.3%** of real results land inside the predicted range |
| Test set | 8,255 games after a date cutoff (never seen in training) |

**Features:** rolling averages of points, rebounds, assists, and minutes over the last 5 and 10 games and the season; rest days; games missed before this one; home or away; the opponent's points allowed over their last 10 games.

**How it avoids leakage:** every feature is computed from games *before* the one being predicted (`shift(1)` before every rolling window, grouped per player), the train/test split is by date rather than random, and a perturbation test confirms that changing a game's own stats doesn't change its features.

**Ranges:** two extra quantile models (10th and 90th percentile) produce the 80% range, which is checked against real results for coverage.

**Training/serving consistency:** predictions for an upcoming game are made by appending a placeholder row and running it through the *same* feature functions used in training, so there's one code path, not two that can drift apart.

## The agent

Built with the Vercel AI SDK and Claude Haiku. The design rule: **the language model handles language; real systems handle facts.**

| Tool | Backed by | Purpose |
|---|---|---|
| `find_player` | `/players` | Turns "maxey" or "doncic" into an exact name; asks when a name is ambiguous |
| `get_upcoming_games` | `/upcoming` | Turns "tonight" or "next game" into a real date and opponent |
| `predict_points` | `/predict` | The model's prediction and 80% range |
| `get_recent_games` | `/games` | Last 15 games, for "how has he been playing?" |

**Guardrails:**
- The system prompt requires every stat to come from a tool result in the conversation.
- Tools return errors instead of throwing, so the agent can explain them ("WAS doesn't play ORL tonight; their next game is Thursday vs IND").
- At most 6 steps per question, capped output length, a 500-character question limit, and a per-visitor rate limit.
- Prepaid API credits with auto-reload off as the hard spending cap.

## Engineering decisions

- **Make invalid states unrepresentable.** The form offers one Matchup dropdown built from the real schedule instead of separate opponent, date, and home/away fields, so users can't request a game that doesn't exist.
- **Never trust the client.** `/predict` still validates the matchup against the schedule on the server and takes home/away from the schedule, not the request.
- **A status check instead of a clock check.** "Upcoming" means "not final yet," not "date ≥ today," which avoids UTC vs Pacific bugs on late-night games.
- **Cost:** serverless and scale-to-zero. The daily pipeline runs for a few cents a month.

## Tech stack

**Frontend:** Next.js 16, React, TypeScript, Tailwind CSS v4, Recharts, Vercel AI SDK
**ML:** Python 3.12, pandas, LightGBM, nba_api, pytest (21 tests)
**Infrastructure:** AWS Lambda (Docker, ARM64), API Gateway, S3, EventBridge, SSM Parameter Store, AWS CDK, Vercel
**AI:** Claude Haiku via the Anthropic API, tool calling

## Repository layout

```
ml/      Python: data fetching, features, training, prediction, Lambda handlers, tests, notebooks
infra/   AWS CDK stack (TypeScript)
web/     Next.js app: UI, API routes, agent
```

## Running locally

```bash
# ML: fetch data, train, run tests
cd ml
uv sync
uv run python -m ml.ingest
uv run python -m ml.train
uv run pytest

# Web: needs BACKEND_URL and ANTHROPIC_API_KEY in web/.env.local
cd web
npm install
npm run dev
```

## Limitations and next steps

- **Injuries:** the model knows a player missed games, but not why, and it doesn't see injury reports, minutes restrictions, or which teammates are out.
- **Opponent defense:** uses raw points allowed, which mixes defense with pace. Next step: defensive rating plus a separate pace feature, and defense by position.
- **Ranges:** too wide for very consistent players. Next step: player-specific variance.
- **Monitoring:** log every prediction and score it against the real result after each game, to catch model drift.
- **Rate limiting:** in-memory per server instance. Next step: a shared store such as Redis.

---

Built by Daniel Nguyen · [GitHub](https://github.com/dnguy634/CourtVision)