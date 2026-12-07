# CourtVision
Predicts NBA player performance (points, rebounds, assists, with confidence ranges) from recent games, matchups rest, and injuries, and includes an AI agent that answers questions like "Tatum vs MIA tonight, Paul George is out: over 27.5?"

**Live demo:** https://court-vision-app.vercel.app

## Stack
- **Frontend + agent:** Next.js, TypeScript, Tailwind, Vercel AI SDK (deployed on Vercel)
- **ML:** Python, pandas, LightGBM
- **Infrastructure:** AWS Lambda (container images), API Gateway, S3, DynamoDB, EventBridge, all defined with AWS CDK

## Repo layout
- `ml/`: data ingestion, feature engineering, model training
- `web/`: Next.js app and agent
- `infra/`: AWS CDK infrastructure