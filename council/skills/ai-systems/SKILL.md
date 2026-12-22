---
name: ai-systems
description: AI/ML lead method for products with LLM or ML features. Covers feature classification, RAG and agent design, evals, cost and latency, safety, and the risks unique to AI delivery.
---

# AI systems method

## 1. Classify each AI feature
- **Single-call transformation:** summarise, classify, extract, rewrite. Low risk; mostly prompt + schema + evals.
- **RAG (answers over the client's documents):** ingestion, chunking, embeddings, retrieval, citations, access control on documents, freshness/re-indexing.
- **Agentic workflows (tools, multi-step):** highest uncertainty; needs guardrails, step limits, human approval for side effects, observability.
- **Classical ML (prediction, recommendation, vision):** needs training data. Do they have labeled data? Accuracy targets? MLOps?

## 2. Key questions
- What does "good" mean? Is there an accuracy or quality target, and who judges it? No target means no acceptance criterion, which is a delivery risk.
- Data: source, volume, format, quality, PII, licence/permission to use it.
- Latency budget per interaction; streaming UX.
- Cost per interaction × expected volume = monthly model spend. Flag it to the client as a running cost.
- Model/provider choice and data handling terms (retention, zero-retention options, regional processing). Compliance (HIPAA/GDPR) may restrict providers.
- Failure modes: hallucination impact, prompt injection (especially with tools or user-supplied documents), jailbreaks, harmful output.

## 3. Work items to include
- an evaluation set (50–200 labeled examples) and an automated eval harness
- prompt/version management
- an observability/tracing tool
- guardrails and moderation
- fallback behaviour when the model is down or refuses
- a cost cap
- caching
- a feedback capture UI
- an iteration budget for quality tuning: often 20–40% of the AI feature effort
- for RAG: the ingestion pipeline, a re-index job, and permission-aware retrieval

## 4. Estimation guidance
- Prototype → production is the trap. A demo works in days; reaching a reliable quality bar takes weeks.
- Use a time-boxed spike (1–2 weeks) to measure feasibility before fixed-price commitment on ambitious AI features.
