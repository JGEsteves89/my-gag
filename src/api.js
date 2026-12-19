const WORKER = 'https://my-gag.ijimiguel.workers.dev';

async function getJson(url) {
	const res = await fetch(url);
	const data = await res.json();
	if (!res.ok || data.error) throw new Error(data.error || 'HTTP ' + res.status);
	return data;
}

// One page of hot posts. Each post already has its first 10 comments.
export function fetchPosts(cursor) {
	return getJson(WORKER + '/hot' + (cursor ? '?' + cursor : ''));
}

// More comments (next page), or the replies of one comment.
export function fetchComments({ postId, next, replyTo }) {
	const q = new URLSearchParams();
	if (next) q.set('next', next);
	else {
		q.set('post', postId);
		if (replyTo) q.set('reply', replyTo);
	}
	return getJson(WORKER + '/comments?' + q.toString());
}

export function videoOf(post) {
	return post && post.images && post.images.image460sv;
}

// MP4 (H.264 + AAC): plays on iPhone. The worker adds the "download" header.
export function downloadUrl(post) {
	const v = videoOf(post);
	if (!v) return null;
	return WORKER + '/dl?' + new URLSearchParams({ url: v.url, name: 'mygag-' + post.id }).toString();
}

export function thumbOf(post) {
	const i = (post && post.images) || {};
	const best = i.image460 || i.image700 || i.imageFbThumbnail || {};
	return best.webpUrl || best.url;
}

export function posterOf(post) {
	return (post.creator && post.creator.loginName) || (post.postSection && post.postSection.name) || '';
}
