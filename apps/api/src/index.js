import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import passport from 'passport';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import { configurePassport } from './middleware/passport.js';
import { rateLimit } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.js';
import postsRoutes from './routes/posts.js';
import adminPostsRoutes from './routes/adminPosts.js';
import adminMediaRoutes from './routes/adminMedia.js';
import adminUsersRoutes from './routes/adminUsers.js';
import menusRoutes from './routes/menus.js';
import contactRoutes from './routes/contact.js';
import settingsRoutes from './routes/settings.js';
import adminSettingsRoutes from './routes/adminSettings.js';
import projectsRoutes from './routes/projects.js';
import adminProjectsRoutes from './routes/adminProjects.js';
import servicesRoutes from './routes/services.js';
import adminServicesRoutes from './routes/adminServices.js';
import coursesRoutes from './routes/courses.js';
import adminCoursesRoutes from './routes/adminCourses.js';
import slidesRoutes from './routes/slides.js';
import adminSlidesRoutes from './routes/adminSlides.js';
import { startScheduler } from './services/scheduler.js';

const MISSING_VARS = ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']
  .filter((k) => !process.env[k]);

if (MISSING_VARS.length > 0) {
  console.warn(`[startup] Missing env vars: ${MISSING_VARS.join(', ')} — some features will not work.`);
}

const app = express();

// Two trusted hops in production: Cloudflare edge -> nginx -> api. This makes
// req.ip (morgan logs, contact rate limiter) the real client instead of a
// Cloudflare edge IP. Assumes public traffic arrives via Cloudflare; direct-
// to-origin requests carry no trustworthy chain, so don't treat req.ip as an
// abuse-proof identity.
app.set('trust proxy', 2);
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:8899', credentials: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// CSP violation reports (Report-Only mode): unauthenticated by design — browsers
// POST here on their own. Throttled, size-capped, logged only; never stored.
app.post(
  '/api/csp-report',
  rateLimit({ prefix: 'csp', max: 60, windowMs: 60 * 1000 }),
  express.json({ type: ['application/json', 'application/csp-report'], limit: '10kb' }),
  (req, res) => {
    const r = req.body?.['csp-report'];
    if (r) {
      const sample = String(r['script-sample'] || r['source-file'] || '').slice(0, 120);
      console.warn(`[csp] blocked-uri=${r['blocked-uri'] || '?'} directive=${r['violated-directive'] || '?'} sample=${sample}`);
    }
    res.status(204).end();
  }
);

configurePassport(passport);
app.use(passport.initialize());

app.use(
  '/uploads',
  express.static(path.join(__dirname, '../uploads'), {
    setHeaders: (res, filePath) => {
      // PDFs can embed JS and phishing forms — never render them in site-origin
      // context; force a download instead.
      if (filePath.toLowerCase().endsWith('.pdf')) {
        res.setHeader('Content-Disposition', 'attachment');
      }
    },
  })
);
app.get('/api/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/pages', postsRoutes);
app.use('/api/menus', menusRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/courses', coursesRoutes);
app.use('/api/slides', slidesRoutes);
app.use('/api/admin/posts', adminPostsRoutes);
app.use('/api/admin/media', adminMediaRoutes);
app.use('/api/admin/users', adminUsersRoutes);
app.use('/api/admin/settings', adminSettingsRoutes);
app.use('/api/admin/projects', adminProjectsRoutes);
app.use('/api/admin/services', adminServicesRoutes);
app.use('/api/admin/courses', adminCoursesRoutes);
app.use('/api/admin/slides', adminSlidesRoutes);

// Unknown /api/* routes get JSON, not Express's default HTML error page.
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, _req, res, _next) => {
  console.error(err);
  // Production clients get a generic message (no PG internals leak); the full
  // error above stays in the server logs where it belongs.
  const message =
    process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message || 'Internal server error';
  res.status(err.status || 500).json({ error: message });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`API listening on :${PORT}`));

// Scheduled-post publisher: drafts with scheduled_at reached flip to
// published. Self-contained (errors only log), safe with a single API replica.
startScheduler();
