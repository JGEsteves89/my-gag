import { useEffect, useRef, useState } from 'react';
import { fetchComments } from './api';
import { ago, short } from './store';

function CommentMedia({ comment }) {
	const m = comment.media && comment.media[0] && comment.media[0].imageMetaByType;
	if (!m) return null;
	if (m.video && m.video.url) {
		return <video className="cMedia" src={m.video.url} playsInline muted loop autoPlay controls />;
	}
	if (m.image && m.image.url) {
		return <img className="cMedia" src={m.image.webpUrl || m.image.url} alt="" loading="lazy" />;
	}
	return null;
}

function Comment({ comment, postId, isReply }) {
	const [replies, setReplies] = useState(null);
	const [next, setNext] = useState(null);
	const [busy, setBusy] = useState(false);
	const total = comment.childrenTotal || 0;

	async function loadReplies(more) {
		setBusy(true);
		try {
			const p = await fetchComments(more ? { next } : { postId, replyTo: comment.commentId });
			setReplies((r) => (more ? [...(r || []), ...(p.comments || [])] : p.comments || []));
			setNext(p.next || null);
		} catch (e) {
			setReplies((r) => r || []);
		}
		setBusy(false);
	}

	const user = comment.user || {};
	const permalink = comment.permalink || 'https://9gag.com/gag/' + postId;
	return (
		<li className={'comment' + (isReply ? ' reply' : '')}>
			<img className="avatar" src={user.avatarUrl} alt="" loading="lazy" />
			<div className="cBody">
				<div className="cHead">
					<b>{user.displayName}</b> <span>{comment.timestamp ? ago(comment.timestamp) : ''}</span>
				</div>
				{comment.text && <p className="cText">{comment.text}</p>}
				<CommentMedia comment={comment} />
				<div className="cActions">
					<span>♥ {short(comment.likeCount)}</span>
					<a href={permalink.replace('http://', 'https://')} target="_blank" rel="noreferrer">
						Reply
					</a>
					{!isReply && total > 0 && replies === null && (
						<button onClick={() => loadReplies(false)} disabled={busy}>
							{busy ? 'Loading…' : `View ${total} ${total === 1 ? 'reply' : 'replies'}`}
						</button>
					)}
					{replies !== null && (
						<button onClick={() => setReplies(null)}>Hide replies</button>
					)}
				</div>
				{replies && (
					<ul className="replies">
						{replies.map((r) => (
							<Comment key={r.commentId} comment={r} postId={postId} isReply />
						))}
						{next && (
							<li>
								<button className="moreBtn" onClick={() => loadReplies(true)} disabled={busy}>
									{busy ? 'Loading…' : 'More replies'}
								</button>
							</li>
						)}
					</ul>
				)}
			</div>
		</li>
	);
}

export default function Comments({ post, onClose }) {
	const first = post.comments || {};
	const [list, setList] = useState(first.comments || []);
	const [next, setNext] = useState(first.next || null);
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	const end = useRef(null);

	async function loadMore() {
		if (!next || busy) return;
		setBusy(true);
		setFailed(false);
		try {
			const p = await fetchComments({ next });
			setList((l) => {
				const ids = new Set(l.map((c) => c.commentId));
				return [...l, ...(p.comments || []).filter((c) => !ids.has(c.commentId))];
			});
			setNext(p.next || null);
		} catch (e) {
			setFailed(true);
		}
		setBusy(false);
	}

	// Load the next page when the end of the list comes into view.
	useEffect(() => {
		const el = end.current;
		if (!el || !next) return;
		const io = new IntersectionObserver((entries) => {
			if (entries[0].isIntersecting) loadMore();
		});
		io.observe(el);
		return () => io.disconnect();
	});

	return (
		<section className="comments" aria-label="Comments">
			<header className="cTop">
				<span className="grab" aria-hidden="true" />
				<b>{short(first.total || post.commentsCount || list.length)} comments</b>
				<button className="iconBtn" onClick={onClose} aria-label="Close comments">
					✕
				</button>
			</header>
			<ul className="cList">
				{list.map((c) => (
					<Comment key={c.commentId} comment={c} postId={post.id} />
				))}
				{list.length === 0 && <li className="empty">No comments yet.</li>}
				<li ref={end} className="cEnd">
					{next ? (
						<button className="moreBtn" onClick={loadMore} disabled={busy}>
							{busy ? 'Loading…' : failed ? 'Try again' : 'Load more comments'}
						</button>
					) : (
						list.length > 0 && <span className="muted">That's all.</span>
					)}
				</li>
			</ul>
		</section>
	);
}
