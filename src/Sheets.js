import { useState } from 'react';
import { posterOf, thumbOf } from './api';
import { when } from './store';

export function Sheet({ title, onClose, children }) {
	return (
		<div className="backdrop" onClick={onClose}>
			<div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
				<header className="sheetTop">
					<span className="grab" aria-hidden="true" />
					<b>{title}</b>
					<button className="iconBtn" onClick={onClose} aria-label="Close">
						✕
					</button>
				</header>
				<div className="sheetBody">{children}</div>
			</div>
		</div>
	);
}

const GROUPS = [
	['posters', 'Posters', 'username'],
	['tags', 'Tags', 'tag'],
	['title', 'Words in the title', 'word'],
	['comments', 'Words in the first 5 comments', 'word'],
];

function RuleGroup({ kind, label, hint, rules, setRules }) {
	const [text, setText] = useState('');
	const list = rules[kind];
	function add(e) {
		e.preventDefault();
		const v = text.trim().replace(/^[@#]/, '');
		if (v && !list.some((x) => x.toLowerCase() === v.toLowerCase())) setRules(kind, [...list, v]);
		setText('');
	}
	return (
		<div className="ruleGroup">
			<h4>{label}</h4>
			<div className="chips">
				{list.length === 0 && <span className="muted">None</span>}
				{list.map((x) => (
					<button key={x} className="chip on" onClick={() => setRules(kind, list.filter((y) => y !== x))} aria-label={'Remove ' + x}>
						{x} ✕
					</button>
				))}
			</div>
			<form className="addRow" onSubmit={add}>
				<input value={text} onChange={(e) => setText(e.target.value)} placeholder={'Add a ' + hint} aria-label={'Add to ' + label} />
				<button type="submit" disabled={!text.trim()}>
					Block
				</button>
			</form>
		</div>
	);
}

export function BlockSheet({ post, rules, setRules, onBlocked, onClose }) {
	const poster = post ? posterOf(post) : '';
	function quick(kind, value) {
		if (!rules[kind].some((x) => x.toLowerCase() === value.toLowerCase())) setRules(kind, [...rules[kind], value]);
		onBlocked();
	}
	return (
		<Sheet title="Block" onClose={onClose}>
			{post && (
				<div className="ruleGroup">
					<h4>From this post</h4>
					<div className="chips">
						{poster && (
							<button className="chip" onClick={() => quick('posters', poster)}>
								⛔ @{poster}
							</button>
						)}
						{(post.tags || []).map((t) => (
							<button key={t.key} className="chip" onClick={() => quick('tags', t.key)}>
								⛔ #{t.key}
							</button>
						))}
					</div>
				</div>
			)}
			<p className="muted small">Blocked posts are skipped. They do not count for the limit (100 per 3 hours).</p>
			{GROUPS.map(([kind, label, hint]) => (
				<RuleGroup key={kind} kind={kind} label={label} hint={hint} rules={rules} setRules={setRules} />
			))}
		</Sheet>
	);
}

export function LibrarySheet({ store, onOpen, onClose }) {
	const [tab, setTab] = useState('saved');
	const items = Object.entries(store[tab])
		.map(([id, v]) => ({ id, ...v }))
		.sort((a, b) => b.ts - a.ts);
	return (
		<Sheet title="My posts" onClose={onClose}>
			<div className="tabs" role="tablist">
				{['saved', 'liked'].map((t) => (
					<button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab on' : 'tab'} onClick={() => setTab(t)}>
						{t === 'saved' ? '🔖 Saved' : '♥ Liked'} ({Object.keys(store[t]).length})
					</button>
				))}
			</div>
			{items.length === 0 && <p className="muted">Nothing here yet.</p>}
			<ul className="libList">
				{items.map((it) => (
					<li key={it.id}>
						<button className="libRow" onClick={() => onOpen(it.post)}>
							<img src={thumbOf(it.post)} alt="" loading="lazy" />
							<span>
								<b>{it.post.title}</b>
								<small>
									{tab === 'saved' ? 'Saved' : 'Liked'} {when(it.ts)}
								</small>
							</span>
						</button>
					</li>
				))}
			</ul>
		</Sheet>
	);
}
