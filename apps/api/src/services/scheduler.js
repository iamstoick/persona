import { pool } from '../db/pool.js';
import { cacheDelPattern } from '../cache/redis.js';
import { purgeUrls } from '../cache/cloudflare.js';

const SITE_URL = process.env.FRONTEND_URL || 'http://localhost:8899';
const postUrl = (slug) => `${SITE_URL}/blog/${slug}`;

// Flips every due draft to published: scheduled_at reached and still a draft.
// published_at takes the scheduled time so list ordering matches intent, even
// if the worker was down when the date passed.
export async function publishDuePosts(now = new Date()) {
  const { rows } = await pool.query(
    `UPDATE posts
     SET status = 'published',
         published_at = scheduled_at,
         scheduled_at = NULL
     WHERE status = 'draft' AND scheduled_at IS NOT NULL AND scheduled_at <= $1
     RETURNING id, slug`,
    [now.toISOString()]
  );

  if (rows.length > 0) {
    await cacheDelPattern('cache:posts:*');
    await purgeUrls(rows.map((r) => postUrl(r.slug)));
  }
  return rows.length;
}

let running = false;

export function startScheduler({ intervalMs = 60 * 1000 } = {}) {
  const tick = async () => {
    // A slow DB must never stack ticks — skip while the previous run is live.
    if (running) return;
    running = true;
    try {
      const n = await publishDuePosts();
      if (n > 0) console.log(`[scheduler] published ${n} scheduled post(s)`);
    } catch (err) {
      console.warn('[scheduler] publish failed:', err.message);
    } finally {
      running = false;
    }
  };

  // Catch up on boot (e.g. dates that passed during downtime), then poll.
  tick();
  const timer = setInterval(tick, intervalMs);
  return () => clearInterval(timer);
}
