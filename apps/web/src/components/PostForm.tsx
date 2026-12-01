'use client';

import { useCallback, useState } from 'react';
import { TiptapEditor } from './TiptapEditor';
import { PostPreview } from './PostPreview';
import { authFetch } from '@/lib/auth/client';
import { useRouter } from 'next/navigation';

interface PostData {
  id?: string;
  type?: string;
  status?: string;
  slug?: string;
  title?: string;
  excerpt?: string;
  content?: Record<string, unknown> | null;
  featured_image_url?: string;
  is_featured?: boolean;
  meta_title?: string;
  meta_description?: string;
  categories?: string[];
  tags?: string[];
  author_name?: string | null;
  published_at?: string | null;
  scheduled_at?: string | null;
}

// datetime-local needs local "YYYY-MM-DDTHH:mm" — toISOString is UTC, so build it manually.
function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

interface Props {
  initial?: PostData;
}

export function PostForm({ initial = {} }: Props) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const closePreview = useCallback(() => setShowPreview(false), []);
  const [form, setForm] = useState({
    type: initial.type || 'post',
    status: initial.status || 'draft',
    slug: initial.slug || '',
    title: initial.title || '',
    excerpt: initial.excerpt || '',
    featured_image_url: initial.featured_image_url || '',
    is_featured: initial.is_featured ?? false,
    meta_title: initial.meta_title || '',
    meta_description: initial.meta_description || '',
    categories: (initial.categories || []).join(', '),
    tags: (initial.tags || []).join(', '),
    content: initial.content || null,
    scheduledAt: initial.scheduled_at ? isoToLocalInput(initial.scheduled_at) : '',
  });

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.6rem 0.75rem',
    backgroundColor: '#141414',
    border: '1px solid #1F1F1F',
    color: '#E8E8E8',
    fontFamily: 'var(--font-body)',
    fontSize: '0.9rem',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    color: '#888888',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.75rem',
    marginBottom: '0.35rem',
  };

  async function save(status?: string) {
    setSaving(true);
    setError(null);
    // datetime-local parses as local time; the API stores UTC. Empty clears the schedule.
    const ms = form.scheduledAt ? Date.parse(form.scheduledAt) : NaN;
    const body = {
      ...form,
      scheduledAt: undefined,
      scheduled_at: Number.isNaN(ms) ? null : new Date(ms).toISOString(),
      status: status || form.status,
    };
    const method = initial.id ? 'PUT' : 'POST';
    const path = initial.id ? `/api/admin/posts/${initial.id}` : '/api/admin/posts';

    try {
      const res = await authFetch(path, { method, body: JSON.stringify(body) });
      if (res.ok) {
        router.push('/admin/posts');
        return;
      }
      const data = await res.json().catch(() => null);
      setError(data?.error || `Save failed (${res.status})`);
    } catch {
      setError('Save failed — check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: '2rem', alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div>
          <label style={labelStyle}>Title</label>
          <input style={{ ...inputStyle, fontSize: '1.1rem' }} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>

        <div>
          <label style={labelStyle}>Content</label>
          <TiptapEditor content={form.content} onChange={(json) => setForm({ ...form, content: json })} />
        </div>

        <div>
          <label style={labelStyle}>Excerpt</label>
          <textarea style={{ ...inputStyle, minHeight: '80px', resize: 'vertical' }} value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={labelStyle}>Categories (comma-separated)</label>
            <input style={inputStyle} value={form.categories} onChange={(e) => setForm({ ...form, categories: e.target.value })} placeholder="ai, engineering" />
          </div>
          <div>
            <label style={labelStyle}>Tags (comma-separated)</label>
            <input style={inputStyle} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="claude-code, llm" />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={labelStyle}>Meta title</label>
            <input style={inputStyle} value={form.meta_title} onChange={(e) => setForm({ ...form, meta_title: e.target.value })} />
          </div>
          <div>
            <label style={labelStyle}>Meta description</label>
            <input style={inputStyle} value={form.meta_description} onChange={(e) => setForm({ ...form, meta_description: e.target.value })} />
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', position: 'sticky', top: '1rem' }}>
        <div style={{ backgroundColor: '#141414', border: '1px solid #1F1F1F', padding: '1rem' }}>
          <h3 style={{ fontFamily: 'var(--font-space-grotesk)', fontWeight: 700, color: '#E8E8E8', fontSize: '0.9rem', marginBottom: '1rem' }}>Settings</h3>

          <label style={labelStyle}>Type</label>
          <select style={{ ...inputStyle, marginBottom: '0.75rem' }} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="post">Post</option>
            <option value="page">Page</option>
          </select>

          <label style={labelStyle}>Status</label>
          <select style={{ ...inputStyle, marginBottom: '0.75rem' }} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>

          {form.status === 'draft' && (
            <div style={{ marginBottom: '0.75rem' }}>
              <label style={labelStyle}>Publish on (schedule)</label>
              <input
                type="datetime-local"
                style={{ ...inputStyle, fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              />
              <p style={{ color: '#888888', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', margin: '0.35rem 0 0' }}>
                {form.scheduledAt
                  ? 'Stays a draft until then — the site publishes it automatically.'
                  : 'Leave empty for a plain draft.'}
              </p>
            </div>
          )}

          <label style={labelStyle}>Slug</label>
          <input style={{ ...inputStyle, marginBottom: '0.75rem', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />

          <label style={labelStyle}>Featured image URL</label>
          <input style={{ ...inputStyle, marginBottom: '0.75rem' }} value={form.featured_image_url} onChange={(e) => setForm({ ...form, featured_image_url: e.target.value })} />

          <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.is_featured}
              onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
            />
            Featured post
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {error && (
            <p style={{ color: '#FF4444', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', margin: 0 }}>
              {error}
            </p>
          )}
          <button
            onClick={() => save('published')}
            disabled={saving}
            style={{ padding: '0.6rem', backgroundColor: '#63E6A0', color: '#0D0D0D', fontFamily: 'var(--font-space-grotesk)', fontWeight: 700, fontSize: '0.875rem', border: 'none', cursor: 'pointer' }}
          >
            {saving ? 'Saving…' : 'Publish'}
          </button>
          <button
            onClick={() => setShowPreview(true)}
            disabled={saving}
            style={{ padding: '0.6rem', backgroundColor: 'transparent', color: '#E8E8E8', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', border: '1px solid #1F1F1F', cursor: 'pointer' }}
          >
            Preview
          </button>
          <button
            onClick={() => save('draft')}
            disabled={saving}
            style={{ padding: '0.6rem', backgroundColor: 'transparent', color: '#888888', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', border: '1px solid #1F1F1F', cursor: 'pointer' }}
          >
            Save draft
          </button>
        </div>
      </div>
      {showPreview && (
        <PostPreview
          draft={{
            title: form.title,
            excerpt: form.excerpt,
            content: form.content,
            featured_image_url: form.featured_image_url,
            slug: form.slug,
            categories: form.categories,
            tags: form.tags,
          }}
          authorName={initial.author_name ?? null}
          publishedAt={initial.published_at ?? null}
          onClose={closePreview}
        />
      )}
    </div>
  );
}
