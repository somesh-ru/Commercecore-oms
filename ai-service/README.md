# CommerceCore Intelligence — Python FastAPI ML Service

Standalone microservice powering:
- **Demand Forecasting** (7, 15, 30 days) — Pandas + Scikit-learn + XGBoost
- **Fraud & Anomaly Detection** — Isolation Forest + explainable risk factors (advisory human-review only)
- **Smart Recommendations** — TF-IDF cosine similarity + order co-occurrence

## Run Locally
```bash
cd ai-service
python -m venv .venv
.venv\Scripts\activate  # Windows
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Then set in `backend/.env`:
```env
AI_SERVICE_URL=http://localhost:8000
```

> When `AI_SERVICE_URL` is not running (e.g., serverless Vercel demo mode), the Node.js backend automatically falls back to transparent statistical & co-occurrence algorithms over the live database and reports `"engine": "node-statistical-fallback"`.
