import { useCallback, useEffect, useState } from 'react';
import { posterOf } from './api';

// Everything is kept on this device (localStorage).
const KEY = 'mygag.v2';
export const LIMIT = 100; // new posts...
export const WINDOW_MS = 3 * 60 * 60 * 1000; // ...per 3 hours (rolling)
export const recentViews = (store) => store.views.filter((t) => t > Date.now() - WINDOW_MS);

export const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

function load() {
	let s = {};
	try {
		s = JSON.parse(localStorage.getItem(KEY)) || {};
	} catch (e) {
		s = {};
	}
	s.seen = s.seen || {}; // id -> time first seen
	s.liked = s.liked || {}; // id -> { ts, post }
	s.saved = s.saved || {}; // id -> { ts, post }
	s.rules = { posters: [], tags: [], title: [], comments: [], ...(s.rules || {}) };
	s.views = (s.views || []).filter((t) => t > Date.now() - WINDOW_MS); // times of new posts seen
	delete s.daily;
	delete s.muted;
	// The old version kept a list of seen ids under "seen".
	try {
		const old = JSON.parse(localStorage.getItem('seen'));
		if (old && Array.isArray(old.seen)) {
			old.seen.forEach((id) => {
				if (!(id in s.seen)) s.seen[id] = 0;
			});
			localStorage.removeItem('seen');
		}
	} catch (e) {}
	return s;
}

export function useStore() {
	const [store, setStore] = useState(load);
	useEffect(() => {
		try {
			localStorage.setItem(KEY, JSON.stringify(store));
		} catch (e) {
			console.warn('Could not save', e);
		}
	}, [store]);
	const update = useCallback((fn) => {
		setStore((prev) => {
			const next = { ...prev, seen: { ...prev.seen }, liked: { ...prev.liked }, saved: { ...prev.saved }, rules: { ...prev.rules }, views: (prev.views || []).filter((t) => t > Date.now() - WINDOW_MS) };
			fn(next);
			return next;
		});
	}, []);
	return [store, update];
}

// A small copy of the post for the Saved and Liked lists.
export function slim(post) {
	const { comments, ...rest } = post;
	return rest;
}

function escapeRe(s) {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function hasWord(text, word) {
	const w = word.trim();
	if (!w) return false;
	return new RegExp('(^|[^\\p{L}\\p{N}])' + escapeRe(w) + '($|[^\\p{L}\\p{N}])', 'iu').test(text);
}

// Returns why a post is blocked, or null.
export function blockReason(post, rules) {
	if (!post) return null;
	const poster = posterOf(post).toLowerCase();
	const p = rules.posters.find((x) => x.toLowerCase() === poster);
	if (p) return 'poster @' + p;
	const tags = (post.tags || []).map((t) => String(t.key).toLowerCase());
	const t = rules.tags.find((x) => tags.includes(x.toLowerCase()));
	if (t) return 'tag #' + t;
	const w = rules.title.find((x) => hasWord(post.title || '', x));
	if (w) return 'word "' + w + '" in the title';
	const first5 = ((post.comments && post.comments.comments) || [])
		.slice(0, 5)
		.map((c) => c.text || '')
		.join('\n');
	const c = rules.comments.find((x) => hasWord(first5, x));
	if (c) return 'word "' + c + '" in the first comments';
	return null;
}

export function when(ts) {
	if (!ts) return 'before';
	const d = new Date(ts);
	const sameDay = d.toLocaleDateString('en-CA') === today();
	const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
	return sameDay ? 'today ' + time : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + time;
}

export function ago(sec) {
	const s = Math.max(0, Date.now() / 1000 - sec);
	if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm';
	if (s < 86400) return Math.round(s / 3600) + 'h';
	return Math.round(s / 86400) + 'd';
}

export function short(n) {
	if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
	if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
	return String(n || 0);
}
