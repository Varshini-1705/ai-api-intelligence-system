# AI-API Intelligence System (MERN)

Monitors your APIs (uptime, response time, status codes), flags anomalies, and uses Google Gemini to explain
problems and suggest fixes. React + Node/Express + MongoDB. One server serves both API and website.

## Features
- Register / login (JWT, bcrypt)
- Add APIs (URL, method, check interval 1-60 min); background checker runs every 30s
- Dashboard: uptime %, average and p95 response time, anomaly count, response-time chart, recent checks
- Anomaly detection: failures, or response more than 3x the recent average
- AI insights (Gemini): summary, risks, likely causes, fixes. Falls back to rule-based text if no key
- Security: private/local IPs blocked (SSRF), 20 APIs per user, logs auto-delete after 14 days

## Run locally
1. Install Node 18+ and get a MongoDB URI (Atlas free or local).
2. `cp .env.example .env` and fill values.
3. `npm install && npm run build`
4. `npm start` -> http://localhost:5000

Dev mode: `npm run dev:server` and in another terminal `npm run dev:client` (http://localhost:5173).

## Deploy for a public link (free, about 15 minutes)

### 1. MongoDB Atlas
1. mongodb.com/atlas -> create free M0 cluster.
2. Database Access -> add a user and password.
3. Network Access -> Add IP `0.0.0.0/0` (Render has changing IPs).
4. Connect -> Drivers -> copy the connection string, put the password in, add `/ai-api-intel` before the `?`.

### 2. Gemini key
aistudio.google.com -> Get API key -> copy it.

### 3. GitHub
Create a repo and push this folder (`.env` is already git-ignored).

### 4. Render (Web Service)
1. render.com -> New -> Web Service -> connect your repo.
2. Runtime: Node. Build Command: `npm install && npm run build`. Start Command: `npm start`.
3. Environment variables: `MONGO_URI`, `JWT_SECRET` (any long random text), `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`.
4. Deploy. You get a public link like `https://ai-api-intelligence-system.onrender.com`.

Note: Free Render services sleep after inactivity, so the first open can take about 50 seconds, and background
checks pause while asleep. Use a free uptime pinger on `/api/health` to keep it awake, or a paid plan.
If the Gemini model name is rejected later, change `GEMINI_MODEL` to a current one from aistudio.google.com.

## Folder structure
```
server/  server.js, models.js, routes/(auth, apis), services/(checker, ai)
client/  Vite + React app (src/App.jsx, api.js, styles.css)
```
