import express from 'express';
import cors from 'cors';
import type { Db } from './db/connection.js';
import { attachAuth } from './middleware/auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createTripsRouter } from './routes/trips.js';
import { createRequestsRouter } from './routes/requests.js';
import { createOrdersRouter } from './routes/orders.js';
import { createCalculatorRouter } from './routes/calculator.js';
import { createLookupsRouter } from './routes/lookups.js';

export function createApp(db: Db) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '4mb' }));
  app.use(attachAuth(db));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'JastipGo API', database: 'postgresql' });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/trips', createTripsRouter(db));
  app.use('/api/requests', createRequestsRouter(db));
  app.use('/api/orders', createOrdersRouter(db));
  app.use('/api/calculator', createCalculatorRouter());
  app.use('/api/lookups', createLookupsRouter());

  return app;
}
