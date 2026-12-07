import { createHash, timingSafeEqual } from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import dotenv from 'dotenv';
import { supabase } from './config/supabase';
import { peekUser } from './middleware/auth';
import { requestLog, logFatal, logSchemaWarmup } from './middleware/request-log';
import { authRouter } from './routes/auth.routes';
import { squadRouter } from './routes/squad.routes';
import { adminRouter } from './routes/admin.routes';
import { financeRouter } from './routes/finance.routes';
import { accreditationRouter } from './routes/accreditation.routes';
import { accommodationRouter } from './routes/accommodation.routes';
import { scheduleRouter } from './routes/schedule.routes';
import { callRoomRouter } from './routes/callroom.routes';
import { rollCallRouter } from './routes/rollcall.routes';
import { fieldRouter } from './routes/field.routes';
import { trackRouter } from './routes/track.routes';
import { combinedRouter } from './routes/combined.routes';
import { leaderboardRouter } from './routes/leaderboard.routes';
import { publicRouter } from './routes/public.routes';
import { athleteRouter } from './routes/athlete.routes';
import { cateringRouter } from './routes/catering.routes';
import { officialsRouter } from './routes/officials.routes';
import { pedRouter } from './routes/ped.routes';
import { runPedReminderTick } from './utils/ped-alerts';
import { processPushBroadcasts } from './utils/push-broadcasts';
import { runStartListTick } from './utils/start-list';

dotenv.config();

const app = express();

// Behind nginx, req.ip must come from X-Forwarded-For — otherwise every user shares the proxy's
// IP and one rate-limit bucket. TRUST_PROXY = number of proxy hops (docker-compose sets 1).
// Leave unset when the API is exposed directly, so clients cannot spoof their IP.
const trustProxyHops = parseInt(process.env.TRUST_PROXY || '0', 10);
if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);
const PORT = process.env.PORT || 5000;

// 1. HTTP Security Headers
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// 2. CORS configuration (allowing web and mobile app clients)
const allowedOrigins = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*';
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// 3. Body parsers with size limit
app.use(compression()); // gzip JSON — the officials roster is ~1 MB raw
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// One structured log line per request (meet-day debugging + traffic numbers). After the body
// parsers so it can pick up an offline scan's id; before the limiters so a 429 is logged too.
app.use(requestLog);

// 4. Rate Limiting — designed for shared networks.
// At the venue hundreds of phones share ONE public IP (stadium Wi-Fi, Jio/Airtel carrier NAT),
// so limiting per IP alone would lock everyone out. Logged-in traffic (the AURA apps) is limited
// per user; anonymous traffic (public leaderboard, logins) gets a high per-IP ceiling — those
// endpoints are cached. Brute-force protection for logins is per account (login_attempts table).
// Meet days: athletes, officials, PEDs and spectators can all sit behind ONE venue IP, so per-IP
// ceilings are set far above real traffic (they only stop a runaway client). Counters are per
// API instance (memory store), so the effective ceiling grows with the number of instances.
// Load test 26 Nov 2026: 4,000 athletes from one IP ≈ 180 req/s in total.
const WINDOW_MS = 15 * 60 * 1000;
/** Per logged-in device, 15 min. Athlete app ≈ 45; an official's tablet flushing a queue of offline
 *  scans (one request each) or a busy food counter can send thousands — never throttle staff work. */
const PER_DEVICE_MAX: Record<string, number> = { athlete: 3000 };
const STAFF_DEVICE_MAX = 20000;
/** Anonymous traffic per IP, 15 min (public standings / results / heats, all cached): ~330 req/s */
const ANON_IP_MAX = 300000;
const generalLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: (req: Request) => {
    const user = peekUser(req);
    if (!user) return ANON_IP_MAX;
    return PER_DEVICE_MAX[user.role] ?? STAFF_DEVICE_MAX;
  },
  keyGenerator: (req: Request) => {
    const user = peekUser(req);
    if (!user) return `ip:${ipKeyGenerator(req.ip || '')}`;
    // One budget per LOGIN (device), not per staff account: every phone that logs in with the same
    // duty PIN is the same staff row, so keying on the account alone made all food counters / wardens /
    // call-room tablets share one 600-request budget. A token is minted per login, so hash it in.
    const device = createHash('sha256').update(String(req.headers.authorization || '')).digest('hex').slice(0, 16);
    return `user:${user.role}:${user.entityId}:${device}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a minute and try again.' },
});

// Staff/squad logins: per-IP cap high enough for a venue full of officials on one network.
// Guessing a PIN / passphrase is stopped per account (login_attempts table), not here.
const authLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 10000,
  keyGenerator: (req: Request) => `ip:${ipKeyGenerator(req.ip || '')}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please wait 15 minutes.' },
});

app.use('/api/', generalLimiter);
app.use('/api/auth/', authLimiter);

// 5. Deep Health Check (DEPLOY-02)
app.get('/health', async (_req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const { error } = await supabase.from('meet_settings').select('id').limit(1);
    const latencyMs = Date.now() - startTime;

    if (error) {
      return res.status(503).json({
        status: 'degraded',
        database: 'unreachable',
        error: error.message,
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      status: 'healthy',
      database: 'connected',
      latencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(503).json({
      status: 'unhealthy',
      database: 'error',
      error: err.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// 6. Mount modular API routes
// Legacy registration/finance/admin endpoints duplicate the website (frontend/web), which is the
// only place enforcing the full registration rules (uniqueness, quotas, DOB, photos, roster lock,
// bank-confirmed payment amounts). They are OFF in production so they can't be used to bypass it.
// Local development keeps them for the old scripts/test-*.mjs flows.
const LEGACY_REGISTRATION_ROUTES =
  process.env.NODE_ENV !== 'production' || process.env.ENABLE_LEGACY_REGISTRATION_ROUTES === 'true';
if (!LEGACY_REGISTRATION_ROUTES) {
  const gone = (_req: Request, res: Response) =>
    res.status(410).json({ error: 'This endpoint is not available. Use the VTU SportsOS website.' });
  app.use('/api/auth/squad', gone);
  app.use('/api/squad', gone);
  app.use('/api/finance', gone);
  app.use('/api/admin', gone);
}

app.use('/api/auth', authRouter);
app.use('/api/squad', squadRouter);
app.use('/api/admin', adminRouter);
app.use('/api/finance', financeRouter);
app.use('/api/accreditation', accreditationRouter);
app.use('/api/accommodation', accommodationRouter);
app.use('/api/schedule', scheduleRouter);
app.use('/api/callroom/rollcalls', rollCallRouter);
app.use('/api/callroom', callRoomRouter);
app.use('/api/field', fieldRouter);
app.use('/api/track', trackRouter);
app.use('/api/combined', combinedRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/athlete', athleteRouter);
app.use('/api/catering', cateringRouter);
app.use('/api/officials', officialsRouter);
app.use('/api/ped', pedRouter);

// PED call room alerts (30 / 20 / 10 min before the call room time). Cloud Run idles when there
// is no traffic, so Cloud Scheduler calls this every minute with the X-Cron-Secret header
// (PED_CRON_SECRET). Each alert is claimed in ped_alerts_sent, so repeats are harmless.
const PED_CRON_SECRET = process.env.PED_CRON_SECRET || '';
app.post('/api/internal/ped-alerts/tick', async (req: Request, res: Response) => {
  const given = Buffer.from(String(req.headers['x-cron-secret'] || ''));
  const want = Buffer.from(PED_CRON_SECRET);
  if (!PED_CRON_SECRET || given.length !== want.length || !timingSafeEqual(given, want)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  try {
    const startList = await runStartListTick().catch((err) => ({ error: err?.message }));
    const broadcasts = await processPushBroadcasts().catch((err) => ({ error: err?.message }));
    return res.json({ success: true, ...(await runPedReminderTick()), startList, broadcasts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
// Admin "Send notification": the website queued a row in push_broadcasts (service role only) and
// calls this to send it now. It only sends what is already queued, so it needs no login.
app.post('/api/push-broadcasts/kick', async (_req: Request, res: Response) => {
  try {
    return res.json({ success: true, processed: await processPushBroadcasts() });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});
app.use('/api', publicRouter);

// 7. Global 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// 8. Global Error Handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  logFatal('unhandled_route_error', err);
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal Server Error',
  });
});

// 9. Start Server with Graceful Shutdown
// While a production instance is up, also check every minute on its own (the cron call covers idle
// time). Off elsewhere, so a laptop pointed at a real database never sends real pushes.
if (process.env.NODE_ENV === 'production' || process.env.PED_ALERT_TIMER === '1') {
  const pedTimer = setInterval(() => {
    runStartListTick().catch((err) => console.warn('Start-list tick failed:', err?.message));
    runPedReminderTick().catch((err) => console.warn('PED alert tick failed:', err?.message));
    processPushBroadcasts().catch((err) => console.warn('Push broadcast tick failed:', err?.message));
  }, 60_000);
  pedTimer.unref();
}

const server = app.listen(PORT, () => {
  logSchemaWarmup();
  console.log(`=============================================`);
  console.log(`🚀 VTU SportsOS Backend API running`);
  console.log(`   Port: http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/health`);
  console.log(`=============================================`);
});

const gracefulShutdown = (signal: string) => {
  console.log(`Received ${signal}. Gracefully shutting down...`);
  server.close(() => {
    console.log('HTTP server closed cleanly.');
    process.exit(0);
  });

  setTimeout(() => {
    console.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 10000);
};

process.on('unhandledRejection', (reason) => logFatal('unhandled_rejection', reason));
process.on('uncaughtException', (err) => {
  logFatal('uncaught_exception', err);
  process.exit(1);
});
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export default app;
