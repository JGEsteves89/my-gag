import { useCallback, useEffect, useRef, useState } from 'react';
import { useSwipeable } from 'react-swipeable';
import { fetchPosts, videoOf, downloadUrl, thumbOf, posterOf } from './api';
import { useStore, blockReason, slim, when, ago, short, LIMIT, WINDOW_MS, recentViews } from './store';
import Comments from './Comments';
import { BlockSheet, LibrarySheet } from './Sheets';
import './App.css';

const clock = (t) => {
	t = Math.max(0, Math.floor(t || 0));
	return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
};

// One shared video element is reused for every post. On a phone, once a tap has let it play with sound,
// every next video can start with sound by itself. No mute button: the phone volume is the control.
let soundOn = false;
let justUnlocked = false;
let userPaused = false;
let shared = null;
const sharedVideo = () => {
	if (!shared) {
		shared = document.createElement('video');
		shared.playsInline = true;
		shared.setAttribute('playsinline', '');
		shared.setAttribute('webkit-playsinline', '');
		shared.loop = true;
		shared.preload = 'auto';
		shared.muted = true;
	}
	return shared;
};
// The first touch anywhere in the app turns the sound on for the whole session.
const unlockSound = () => {
	if (!soundOn) {
		soundOn = true;
		justUnlocked = true;
		setTimeout(() => (justUnlocked = false), 500);
	}
	// Every touch also fixes a video that had to start without sound (the phone refused sound with no tap).
	if (shared && shared.src && shared.isConnected) {
		if (shared.muted) shared.muted = false;
		shared.volume = 1;
		if (shared.paused && !userPaused) shared.play().catch(() => {});
	}
};
if (typeof window !== 'undefined') {
	['touchend', 'pointerup', 'click', 'keydown'].forEach((n) => window.addEventListener(n, unlockSound, true));
}

function Media({ post, onToggleInfo, zones, seeking, setSeeking }) {
	const ref = useRef(null);
	const bar = useRef(null);
	const [paused, setPaused] = useState(false);
	const host = useRef(null);
	const [drag, setDrag] = useState(null);
	const idle = useRef(null);
	const v = videoOf(post);

	// Move the progress bar smoothly (every frame).
	useEffect(() => {
		if (!v) return;
		let id;
		const tick = () => {
			const el = ref.current;
			if (el && el.duration && bar.current && !bar.current.dataset.scrub) {
				bar.current.style.setProperty('--p', String(el.currentTime / el.duration));
			}
			id = requestAnimationFrame(tick);
		};
		id = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(id);
	}, [v, post.id]);

	// Leaving this post always leaves seek mode.
	useEffect(
		() => () => {
			clearTimeout(idle.current);
			setSeeking(false);
		},
		[setSeeking]
	);

	// Progress bar: tapping it starts seek mode. Own touch handling, so dragging never swipes to another post.
	useEffect(() => {
		const b = bar.current;
		if (!b) return;
		let active = false;
		let wasPlaying = false;
		const seek = (e) => {
			const el = ref.current;
			if (!el || !el.duration) return;
			const r = b.getBoundingClientRect();
			const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
			el.currentTime = f * el.duration;
			b.style.setProperty('--p', String(f));
			setDrag({ t: f * el.duration, d: el.duration });
		};
		const stop = (e) => e.stopPropagation();
		const down = (e) => {
			e.stopPropagation();
			clearTimeout(idle.current);
			active = true;
			b.dataset.scrub = '1';
			setSeeking(true);
			const el = ref.current;
			wasPlaying = !!el && !el.paused;
			if (wasPlaying) el.pause();
			try {
				b.setPointerCapture(e.pointerId);
			} catch (err) {}
			seek(e);
		};
		const move = (e) => {
			e.stopPropagation();
			if (active) seek(e);
		};
		const up = (e) => {
			e.stopPropagation();
			if (!active) return;
			active = false;
			delete b.dataset.scrub;
			const el = ref.current;
			if (wasPlaying && el) el.play().catch(() => {});
			// Seek mode stays a little, so it can be adjusted again; a tap outside closes it.
			idle.current = setTimeout(() => {
				setSeeking(false);
				setDrag(null);
			}, 3500);
		};
		const events = [
			['pointerdown', down],
			['pointermove', move],
			['pointerup', up],
			['pointercancel', up],
			['touchstart', stop],
			['touchmove', stop],
			['touchend', stop],
			['mousedown', stop],
			['click', stop],
		];
		events.forEach(([n, f]) => b.addEventListener(n, f));
		return () => events.forEach(([n, f]) => b.removeEventListener(n, f));
	}, [post.id, v, setSeeking]);

	// Every video starts by itself, with sound once the first tap has happened.
	useEffect(() => {
		if (!v || !host.current) return;
		const el = sharedVideo();
		ref.current = el;
		host.current.appendChild(el);
		userPaused = false;
		let alive = true; // this post is still the one on screen
		el.muted = !soundOn;
		el.poster = thumbOf(post) || '';
		el.src = v.url;
		setPaused(false);
		const p = el.play();
		if (p && p.catch) {
			p.catch(() => {
				if (!alive) return;
				// Sound refused: start without sound; the first touch turns it on (see unlockSound).
				el.muted = true;
				el.play().catch(() => alive && setPaused(true));
			});
		}
		return () => {
			// Leaving the screen: stop it, silence it and empty it, so nothing can play from another post.
			alive = false;
			el.pause();
			el.muted = true;
			el.removeAttribute('src');
			el.load();
			if (el.parentNode) el.parentNode.removeChild(el);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [post.id]);

	if (v) {
		const toggle = () => {
			const el = ref.current;
			if (el.paused) {
				userPaused = false;
				el.play().catch(() => setPaused(true));
				setPaused(false);
			} else {
				userPaused = true;
				el.pause();
				setPaused(true);
			}
		};
		// Middle of the video = play / pause. A bit lower (bottom part) = hide / show the info.
		const tap = (e) => {
			const r = e.currentTarget.getBoundingClientRect();
			if (zones && (e.clientY - r.top) / r.height > 0.65) onToggleInfo();
			else if (!justUnlocked) toggle(); // the very first tap in the middle only turns the sound on
		};
		return (
			<>
				<div className="media" onClick={tap}>
					<div ref={host} style={{ display: 'contents' }} />
					{paused && <span className="bigPlay" aria-hidden="true">▶</span>}
				</div>
				{seeking && <div className="seekBackdrop" onClick={() => setSeeking(false)} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()} />}
				<div className={'seek' + (seeking ? ' big' : '') + (drag && seeking ? ' dragging' : '')} ref={bar} role="slider" aria-label="Video position" aria-valuemin={0} aria-valuemax={100} aria-valuenow={drag ? Math.round((drag.t / drag.d) * 100) : 0}>
					{seeking && (
						<span className="seekTime">
							{drag ? clock(drag.t) + ' / ' + clock(drag.d) : 'Drag to move in the video'}
						</span>
					)}
					<span className="seekTrack">
						<span className="seekFill" />
						<span className="seekKnob" />
					</span>
				</div>
			</>
		);
	}
	const img = post.images.image700 || post.images.image460 || {};
	const tall = img.height / img.width > 1.6;
	return (
		<div
			className={'media' + (tall ? ' tall' : '')}
			onClick={(e) => {
				const r = e.currentTarget.getBoundingClientRect();
				if (zones && (e.clientY - r.top) / r.height > 0.65) onToggleInfo();
			}}>
			<img src={img.webpUrl || img.url} alt={post.title} />
		</div>
	);
}

function Timeline({ posts, index, status, onPick }) {
	const strip = useRef(null);
	useEffect(() => {
		const el = strip.current && strip.current.querySelector('.thumb.current');
		if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
	}, [index, posts.length]);
	return (
		<nav className="timeline" ref={strip} aria-label="Posts timeline">
			{posts.map((p, i) => {
				const s = status(p);
				const cls = ['thumb', i === index && 'current', s.seen && 'seen', s.blocked && 'blocked'].filter(Boolean).join(' ');
				return (
					<button key={p.id} className={cls} onClick={() => onPick(i)} aria-label={`Post ${i + 1}: ${p.title}${s.blocked ? ' (blocked)' : s.seen ? ' (seen)' : ''}`}>
						<img src={thumbOf(p)} alt="" loading="lazy" />
						{s.blocked && <span className="badge block">⛔</span>}
						{!s.blocked && s.liked && <span className="badge like">♥</span>}
						{!s.blocked && !s.liked && s.saved && <span className="badge save">🔖</span>}
					</button>
				);
			})}
		</nav>
	);
}

export default function App() {
	const [store, update] = useStore();
	const [posts, setPosts] = useState([]);
	const [index, setIndex] = useState(-1);
	const [cursor, setCursor] = useState('');
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState(null);
	const [wantNext, setWantNext] = useState(false);
	const [dir, setDir] = useState('next');
	const [panel, setPanel] = useState(null); // 'comments' | 'block' | 'library'
	const [info, setInfo] = useState(null);
	const [showAnyway, setShowAnyway] = useState({});
	const [seeking, setSeeking] = useState(false);
	const emptyPages = useRef(0);
	const sessionSeen = useRef(new Set()); // posts shown since the app was opened

	const post = posts[index];
	const reason = (p) => blockReason(p, store.rules);
	const status = (p) => ({
		seen: p.id in store.seen,
		liked: !!store.liked[p.id],
		saved: !!store.saved[p.id],
		blocked: !!reason(p),
	});
	const fresh = (p) => !(p.id in store.seen) && !reason(p);
	// Going forward: new posts, and posts already shown in this session (so back, then forward, returns to where I was).
	const forward = (p) => !reason(p) && (!(p.id in store.seen) || sessionSeen.current.has(p.id));

	const loadMore = useCallback(async () => {
		if (loading || cursor === null) return;
		setLoading(true);
		setError(null);
		try {
			const data = await fetchPosts(cursor);
			setPosts((old) => {
				const ids = new Set(old.map((p) => p.id));
				return [...old, ...data.posts.filter((p) => !ids.has(p.id))];
			});
			setCursor(data.nextCursor || null);
		} catch (e) {
			setError('Could not load posts. Check the internet and try again.');
		}
		setLoading(false);
	}, [loading, cursor]);

	// Keep a few new posts ready ahead of the current one.
	const ahead = posts.slice(index + 1).filter(fresh).length;
	useEffect(() => {
		if (ahead >= 4 || loading || error || cursor === null) return;
		if (emptyPages.current > 15) return; // stop if many pages in a row had nothing new
		loadMore();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ahead, loading, error, cursor]);

	const goTo = useCallback((i, d) => {
		setDir(d || 'next');
		setIndex(i);
		setPanel((p) => (p === 'comments' ? p : null));
	}, []);

	const goNext = useCallback(() => {
		const j = posts.findIndex((p, i) => i > index && forward(p));
		if (j >= 0) {
			emptyPages.current = 0;
			goTo(j, 'next');
			setWantNext(false);
		} else {
			emptyPages.current += 1;
			setWantNext(true);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [posts, index, store.seen, store.rules, goTo]);

	// First load, or "next" pressed before new posts arrived.
	useEffect(() => {
		if ((index === -1 || wantNext) && posts.length) {
			const j = posts.findIndex((p, i) => i > index && fresh(p));
			if (j >= 0) {
				goTo(j, 'next');
				setWantNext(false);
			} else if (index === -1 && cursor === null) {
				goTo(posts.length - 1, 'next');
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [posts, wantNext]);

	const goPrev = useCallback(() => {
		for (let i = index - 1; i >= 0; i--) {
			if (!reason(posts[i])) return goTo(i, 'prev');
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [posts, index, store.rules, goTo]);

	const blocked = post ? reason(post) : null;
	const hidden = false; // a blocked post that is selected shows right away (no extra step)
	const recent = recentViews(store);
	const full = recent.length >= LIMIT;
	const freeAt = full ? recent[recent.length - LIMIT] + WINDOW_MS : null;
	const [, setTick] = useState(0);
	useEffect(() => {
		if (!freeAt) return;
		const t = setTimeout(() => setTick((n) => n + 1), Math.max(1000, freeAt - Date.now() + 500));
		return () => clearTimeout(t);
	}, [freeAt]);
	const overLimit = post && !(post.id in store.seen) && !blocked && full;

	// Mark as seen (and count for the 3-hour limit) once it is really shown.
	useEffect(() => {
		if (post && !hidden && !overLimit) sessionSeen.current.add(post.id);
		if (!post || hidden || overLimit || post.id in store.seen) return;
		update((s) => {
			if (post.id in s.seen) return;
			s.seen[post.id] = Date.now();
			if (!blockReason(post, s.rules)) s.views.push(Date.now());
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [post && post.id, hidden, overLimit]);

	function pick(i) {
		const p = posts[i];
		const s = status(p);
		const parts = [];
		const r = reason(p);
		if (r) parts.push('⛔ Blocked: ' + r);
		if (s.seen) parts.push('👁 Seen ' + when(store.seen[p.id]));
		if (s.liked) parts.push('♥ Liked ' + when(store.liked[p.id].ts));
		if (s.saved) parts.push('🔖 Saved ' + when(store.saved[p.id].ts));
		if (!parts.length) parts.push('New post');
		setInfo({ id: p.id, text: parts.join(' · ') });
		goTo(i, i < index ? 'prev' : 'next');
	}
	useEffect(() => {
		if (!info) return;
		const t = setTimeout(() => setInfo(null), 5000);
		return () => clearTimeout(t);
	}, [info]);

	function toggle(kind) {
		update((s) => {
			if (s[kind][post.id]) delete s[kind][post.id];
			else s[kind][post.id] = { ts: Date.now(), post: slim(post) };
		});
	}

	function openFromLibrary(p) {
		setPanel(null);
		const i = posts.findIndex((x) => x.id === p.id);
		if (i >= 0) return pick(i);
		const copy = { ...p, comments: p.comments || { comments: [], next: null } };
		setPosts((old) => [...old.slice(0, index + 1), copy, ...old.slice(index + 1)]);
		setShowAnyway((m) => ({ ...m, [p.id]: true }));
		goTo(index + 1, 'next');
	}

	useEffect(() => {
		const onKey = (e) => {
			if (e.target.tagName === 'INPUT') return;
			if (e.key === 'ArrowRight') goNext();
			if (e.key === 'ArrowLeft') goPrev();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [goNext, goPrev]);

	const swipe = useSwipeable({
		delta: 40,
		preventScrollOnSwipe: false,
		onSwipedLeft: goNext,
		onSwipedRight: goPrev,
		onSwipedUp: () => post && !hidden && setPanel('comments'),
		onSwipedDown: () => panel === 'comments' && setPanel(null),
	});

	const commentsOpen = panel === 'comments' && post && !hidden && !overLimit;

	return (
		<div className={'app' + (commentsOpen ? ' split' : '') + (seeking ? ' seeking' : '')}>
			<header className="top">
				<Timeline posts={posts} index={index} status={status} onPick={pick} />
				<div className="topRight">
					<span className={'counter' + (full ? ' full' : '')} title={`New posts in the last 3 hours (limit ${LIMIT})`}>
						{recent.length}/{LIMIT} · 3h
					</span>
					<button className="iconBtn" onClick={() => setPanel('library')} aria-label="Saved and liked posts">
						🔖
					</button>
				</div>
				{info && info.id === (post && post.id) && <div className="info" role="status">{info.text}</div>}
			</header>

			<main className="stage" {...swipe}>
				{!post && !error && <div className="center"><span className="spinner" aria-label="Loading" /></div>}
				{!post && error && (
					<div className="center">
						<p>{error}</p>
						<button className="pill" onClick={loadMore}>Try again</button>
					</div>
				)}
				{post && overLimit && (
					<div className="center limit">
						<div className="big">🌙</div>
						<h2>That's {LIMIT} posts in 3 hours</h2>
						<p>Next new post at {freeAt ? new Date(freeAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'soon'}. You can still open posts you already saw.</p>
						<button className="pill" onClick={() => setPanel('library')}>My saved posts</button>
					</div>
				)}
				{post && hidden && !overLimit && (
					<div className="center blockedView">
						<img className="blur" src={thumbOf(post)} alt="" />
						<div className="blockedText">
							<div className="big">⛔</div>
							<h2>Blocked</h2>
							<p>Reason: {blocked}</p>
							<div className="row">
								<button className="pill" onClick={() => setShowAnyway((m) => ({ ...m, [post.id]: true }))}>Show anyway</button>
								<button className="pill primary" onClick={goNext}>Next ›</button>
							</div>
						</div>
					</div>
				)}
				{post && !hidden && !overLimit && (
					<div key={post.id} className={'slide ' + dir}>
						<Media post={post} onToggleInfo={() => update((s) => (s.infoHidden = !s.infoHidden))} zones={!commentsOpen} seeking={seeking} setSeeking={setSeeking} />
						{!commentsOpen && (
							<div className={'overlay' + (store.infoHidden ? ' infoOff' : '')}>
								<div
									className="meta"
									role="button"
									tabIndex={store.infoHidden ? -1 : 0}
									aria-label="Hide post info"
									aria-hidden={!!store.infoHidden}
									onClick={() => update((s) => (s.infoHidden = !s.infoHidden))}
									onKeyDown={(e) => e.key === 'Enter' && update((s) => (s.infoHidden = true))}>
									<div className="who">
										@{posterOf(post) || '9gag'} · {ago(post.creationTs)}
										{blocked && <span className="tagBlocked"> · blocked: {blocked}</span>}
									</div>
									<h1 className="title">{post.title}</h1>
									<div className="tags">
										{(post.tags || []).slice(0, 4).map((t) => (
											<span key={t.key}>#{t.key}</span>
										))}
									</div>
									<div className="stats">▲ {short(post.upVoteCount)} points</div>
								</div>
								{store.infoHidden && (
									<button className="infoPill" onClick={() => update((s) => (s.infoHidden = false))} aria-label="Show post info">
										︿ info
									</button>
								)}
								<div className="rail">
									<button className={'act' + (store.liked[post.id] ? ' on like' : '')} onClick={() => toggle('liked')} aria-pressed={!!store.liked[post.id]}>
										<span>♥&#xFE0E;</span>
										<small>Like</small>
									</button>
									<button className={'act' + (store.saved[post.id] ? ' on save' : '')} onClick={() => toggle('saved')} aria-pressed={!!store.saved[post.id]}>
										<span>🔖</span>
										<small>Save</small>
									</button>
									<button className="act" onClick={() => setPanel('comments')}>
										<span>💬</span>
										<small>{short(post.commentsCount)}</small>
									</button>
									{downloadUrl(post) && (
										<a className="act" href={downloadUrl(post)} download={'mygag-' + post.id + '.mp4'}>
											<span>⬇</span>
											<small>Save MP4</small>
										</a>
									)}
									<button className="act" onClick={() => setPanel('block')}>
										<span>⛔</span>
										<small>Block</small>
									</button>
								</div>
							</div>
						)}
						{!commentsOpen && (
							<button className="swipeHint" onClick={() => setPanel('comments')}>
								︿ Swipe up for comments
							</button>
						)}
					</div>
				)}
				{post && (
					<>
						<button className="navBtn prev" onClick={goPrev} aria-label="Previous post" disabled={index <= 0}>‹</button>
						<button className="navBtn next" onClick={goNext} aria-label="Next post">›</button>
					</>
				)}
				{wantNext && loading && <div className="toast">Loading more…</div>}
			</main>

			{commentsOpen && <Comments key={post.id} post={post} onClose={() => setPanel(null)} />}

			{panel === 'block' && (
				<BlockSheet
					post={post}
					rules={store.rules}
					setRules={(kind, list) => update((s) => (s.rules[kind] = list))}
					onBlocked={() => {
						setPanel(null);
						setWantNext(true);
					}}
					onClose={() => setPanel(null)}
				/>
			)}
			{panel === 'library' && <LibrarySheet store={store} onOpen={openFromLibrary} onClose={() => setPanel(null)} />}
		</div>
	);
}
