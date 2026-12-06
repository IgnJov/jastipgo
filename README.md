# JastipGo

Full-stack Indonesian **Jasa Titip (Jastip)** web application supporting **PO Handcarry** (overseas flight baggage with FX `Kurs`, `DP 50% + Pelunasan`, and Indonesia **Bea Cukai USD 500** check) and **Ready Indo** (Jastiper's own items on hand in Indonesia, zero international flight, direct IDR all-in pricing, manual local courier dispatch via GoSend / GrabExpress / Paxel / JNE / J&T).

## Stack
- **Frontend**: React 19 + Vite + TypeScript + Vanilla CSS (Desktop + Mobile bottom-nav layout)
- **Backend**: Node.js 22 + Express 5 + TypeScript + PostgreSQL (`pg`)
- **Database**: Neon PostgreSQL (Free Tier) — with `pg-mem` in-memory fallback for local dev & CI tests
- **Hosting**: Single Vercel Project (`client/dist` + `/api/index.ts` Serverless Function)

## Local Development
```bash
npm install && npm install --prefix server && npm install --prefix client
npm run dev:server   # Express API on :3001 (uses DATABASE_URL or pg-mem fallback)
npm run dev:client   # Vite frontend on :5173
```

## Run Tests & Build
```bash
npm test    # Runs 16 backend (domain + Postgres API) + 5 frontend component tests
npm run build
```

## Deploy to Vercel + Neon (Free Tier)
1. Create a free PostgreSQL database at [console.neon.tech](https://console.neon.tech) (Region: **AWS Singapore `ap-southeast-1`**) and copy the **Pooled connection string**.
2. Import this GitHub repository at [vercel.com/new](https://vercel.com/new).
3. Add Environment Variable `DATABASE_URL` = *(your Neon pooled connection string)*.
4. Click **Deploy** — schema and demo accounts (`siti@jastipgo.id` / `budi@jastipgo.id`, password `demo1234`) auto-initialize on the first request.
