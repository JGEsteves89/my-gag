// my-gag backend (Cloudflare Worker).
// 9gag's web feed is now behind a bot check, so posts come from the 9gag app API
// with a guest token. Comments come from the public comment CDN.
const APP = 'com.ninegag.android.app';
const API = 'https://api.9gag.com';
const COMMENTS = 'https://comment-cdn.9gag.com/v2/cacheable/comment-list.json';
const COMMENT_APP_ID = 'a_dd8f2b7d304a10edaf6f29517ea0ca4100a43d1b';

const CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, OPTIONS',
	'Access-Control-Allow-Headers': '*',
	'Access-Control-Max-Age': '86400',
};

let device = null;
let token = null;
let tokenExpiry = 0;

async function sha1(text) {
	const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
	return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function apiGet(path, userToken) {
	if (!device) device = crypto.randomUUID().replace(/-/g, '');
	const ts = String(Date.now());
	const headers = {
		'9GAG-9GAG_TOKEN': userToken || (await sha1(device)),
		'9GAG-TIMESTAMP': ts,
		'9GAG-APP_ID': APP,
		'X-Package-ID': APP,
		'9GAG-DEVICE_UUID': device,
		'X-Device-UUID': device,
		'9GAG-DEVICE_TYPE': 'android',
		'9GAG-BUCKET_NAME': 'MAIN_RELEASE',
		'9GAG-REQUEST-SIGNATURE': await sha1(`*${ts}_._${APP}._.${device}9GAG`),
	};
	const res = await fetch(API + path, { headers });
	const body = await res.json();
	if (!body || !body.meta || body.meta.status !== 'Success') {
		throw new Error('9gag api: ' + JSON.stringify(body && body.meta));
	}
	return body.data;
}

async function guestToken() {
	if (token && Date.now() < tokenExpiry) return token;
	const data = await apiGet('/v2/guest-token');
	token = data.userToken;
	tokenExpiry = Date.now() + Math.min(data.secondsTillExpiry || 3600, 86400) * 1000 - 60000;
	return token;
}

async function fetchComments(params) {
	const res = await fetch(COMMENTS + '?' + params, {
		headers: { 'User-Agent': 'Mozilla/5.0', Origin: 'https://9gag.com' },
	});
	const body = await res.json();
	return body.payload;
}

function firstCommentsQuery(postId, count, replyTo) {
	const q = new URLSearchParams({
		appId: COMMENT_APP_ID,
		url: 'http://9gag.com/gag/' + postId,
		count: String(count),
		type: 'hot',
		origin: 'https://9gag.com',
	});
	if (replyTo) {
		q.set('commentId', replyTo);
		q.set('level', '2');
	}
	return q.toString();
}

function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
	});
}

async function getPosts(url) {
	const after = url.searchParams.get('after');
	let path = '/v2/post-list/group/default/type/hot/count/10';
	if (after && /^[A-Za-z0-9]+$/.test(after)) path += '/olderThan/' + after;
	let data;
	try {
		data = await apiGet(path, await guestToken());
	} catch (e) {
		token = null; // token may be expired: get a fresh one and try once more
		data = await apiGet(path, await guestToken());
	}
	const all = data.posts || [];
	const posts = all.filter((p) => !p.promoted);
	await Promise.all(
		posts.map(async (p) => {
			try {
				p.comments = await fetchComments(firstCommentsQuery(p.id, 10));
			} catch (e) {
				p.comments = { comments: [], next: null, total: 0 };
			}
		})
	);
	const last = all[all.length - 1];
	return json({ posts, nextCursor: last ? 'after=' + last.id : null });
}

async function getComments(url) {
	const next = url.searchParams.get('next');
	const post = url.searchParams.get('post');
	const reply = url.searchParams.get('reply');
	let query;
	if (next) {
		const q = new URLSearchParams(next);
		if (!q.get('appId')) q.set('appId', COMMENT_APP_ID);
		query = q.toString();
	} else if (post) {
		query = firstCommentsQuery(post, 10, reply);
	} else {
		return json({ error: 'post or next needed' }, 400);
	}
	return json(await fetchComments(query));
}

async function download(url) {
	const src = url.searchParams.get('url') || '';
	if (!/^https:\/\/img-9gag-fun\.9cache\.com\/photo\/[A-Za-z0-9_]+\.mp4$/.test(src)) {
		return json({ error: 'bad url' }, 400);
	}
	const name = (url.searchParams.get('name') || 'my-gag').replace(/[^A-Za-z0-9_-]/g, '');
	const res = await fetch(src);
	return new Response(res.body, {
		status: res.status,
		headers: {
			...CORS,
			'Content-Type': 'video/mp4',
			'Content-Disposition': `attachment; filename="${name}.mp4"`,
		},
	});
}

export default {
	async fetch(request) {
		if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
		const url = new URL(request.url);
		try {
			if (url.pathname === '/hot') return await getPosts(url);
			if (url.pathname === '/comments') return await getComments(url);
			if (url.pathname === '/dl') return await download(url);
			return json({ ok: true });
		} catch (e) {
			return json({ error: String(e && e.message) }, 502);
		}
	},
};
