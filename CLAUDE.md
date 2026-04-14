# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Install dependencies
npm install

# Deploy to AWS (default: dev environment)
npx cdk deploy --app "node bin/lambda-patton-score-card-api-optimized.js"

# Deploy to a specific environment
npx cdk deploy --app "node bin/lambda-patton-score-card-api-optimized.js" --context environment=staging
npx cdk deploy --app "node bin/lambda-patton-score-card-api-optimized.js" --context environment=prod

# Preview changes without deploying
npx cdk diff --app "node bin/lambda-patton-score-card-api-optimized.js"

# Synthesize CloudFormation template
npx cdk synth --app "node bin/lambda-patton-score-card-api-optimized.js"
```

The CDK entry point is `cdk-optimized.json` (not `cdk.json`), so always pass `--app` explicitly or rename `cdk-optimized.json` to `cdk.json`.

## Architecture

This is a serverless API deployed via AWS CDK (JavaScript). The stack creates:
- **API Gateway** → **Lambda** (`patton-score-card-function-{env}`) → **DynamoDB** (`RecruiterActivityV1`)

### Request Flow

```
API Gateway /score/{proxy+}
    → Lambda: lambda/httpHandler.js   (HTTP routing layer)
    → lambda/scoreServiceV2.js        (DynamoDB operations)
```

`httpHandler.js` translates API Gateway events into typed service events (e.g., `{ type: 'getRecByName', recruiterName: '...' }`) and calls `scoreServiceV2.handler()`. This means `scoreServiceV2` can also be invoked directly (without HTTP) by passing a typed event to the Lambda.

### DynamoDB Data Model

**Table: `RecruiterActivityV1`**

| Key | Pattern | Purpose |
|-----|---------|---------|
| PK | `RECRUITER#{NAME}` | Primary partition |
| SK | `ACTIVITY#{YEAR}#{MONTH}` | Sort by month |
| GSI1PK | `YEAR#{YEAR}#MONTH#{MONTH}` | Query all recruiters in a month |
| GSI1SK | `RECRUITER#{NAME}` | — |
| GSI2PK | `TEAM#{TEAM}` | Query by team |
| GSI2SK | `YEAR#{YEAR}#MONTH#{MONTH}` | Sort by period |

Recruiter names are normalized to uppercase with spaces replaced by `#` for use as key components (e.g., `John Doe` → `JOHN#DOE`).

**Table: `OrderActivityV1`** — separate table for order/placement records.

### Environment Configuration

All environment-specific values (memory, timeout, DynamoDB table names, CORS origins, throttling) live in `config/environments.js`. Supported environments: `dev`, `staging`, `prod`. Prod has termination protection enabled and uses different DynamoDB table names (`RecruiterActivityV1-Prod`).

### Known Issues

- `updateRecActivity` in `scoreServiceV2.js` is a stub that returns an empty string — `PUT /score/recruiter` does nothing.
- `scoreServiceV2.js` hardcodes `TABLE_NAME = "RecruiterActivityV1"` at the top, ignoring the environment-specific table name set via the `GAP_TABLE` env var. New queries should use `process.env.GAP_TABLE || "RecruiterActivityV1"`.
- Some service functions return `body` as a plain object instead of `JSON.stringify(body)`, which is inconsistent with API Gateway's expectation of a string body.
