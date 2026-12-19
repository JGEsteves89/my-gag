const corsHeaders = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET,HEAD,POST,OPTIONS',
	'Access-Control-Max-Age': '86400',
};
function handleOptions(request) {
	// Make sure the necessary headers are present
	// for this to be a valid pre-flight request
	let headers = request.headers;
	if (
		headers.get('Origin') !== null &&
		headers.get('Access-Control-Request-Method') !== null &&
		headers.get('Access-Control-Request-Headers') !== null
	) {
		// Handle CORS pre-flight request.
		// If you want to check or reject the requested method + headers
		// you can do that here.
		let respHeaders = {
			...corsHeaders,
			// Allow all future content Request headers to go back to browser
			// such as Authorization (Bearer) or X-Client-Name-Version
			'Access-Control-Allow-Headers': request.headers.get(
				'Access-Control-Request-Headers'
			),
		};
		return new Response(null, {
			headers: respHeaders,
		});
	} else {
		// Handle standard OPTIONS request.
		// If you want to allow other HTTP Methods, you can do that here.
		return new Response(null, {
			headers: {
				Allow: 'GET, HEAD, POST, OPTIONS',
			},
		});
	}
}
addEventListener('fetch', (event) => {
	event.respondWith(handleRequest(event.request));
});

async function handleRequest(request) {
	if (request.method === "OPTIONS") {
		return handleOptions(request);
	}
	if (request.method === 'GET' && request.url.includes('hot')) {
		return getPosts(request);
	}
	return new Response("something is not right");
}

async function getPosts(request) {
	let url = 'https://9gag.com/v1/feed-posts/group/default/type/hot';
	if (request.url.includes('?')) {
		url += "?" + request.url.split('?')[1];
	}

	const newRequest = new Request(url);

	newRequest.headers.set('Host', '9gag.com');
	newRequest.headers.set('Referer', 'https://9gag.com/hot');
	newRequest.headers.set('Pragma', 'no-cache');
	newRequest.headers.set('User-Agent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.11; rv:78.0) Gecko/20100101 Firefox/78.0');

	const data = await fetch(newRequest).then((res)=> res.json()).then((res)=> res.data);

	for (const post of data.posts) {
		post.comments = await fetchComments(post.id, newRequest);
	}
	response = new Response(JSON.stringify(data));
	response.headers.set("Access-Control-Allow-Origin", "*")
	response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
	return response;
}



async function fetchComments(postId, previousRequest) {
	const url = 'https://comment-cdn.9gag.com/v2/cacheable/comment-list.json?appId=a_dd8f2b7d304a10edaf6f29517ea0ca4100a43d1b&count=10&type=hot&url=http%3A%2F%2F9gag.com%2Fgag%2F' +
			postId
	const newRequest = new Request(url, previousRequest);

	return fetch(newRequest).then((res)=> res.json()).then((res)=> res.payload);
}

