import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
	// <React.StrictMode>
	<App />
	// </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();

// A phone (or a home-screen app) can keep an old version open for days. When the app comes back
// to the screen, check for a newer version and reload it.
const myScript = (Array.from(document.scripts).find((s) => /\/static\/js\/main\./.test(s.src)) || {}).src;
const checkNewVersion = async () => {
	try {
		const html = await (await fetch('/?v=' + Date.now(), { cache: 'no-store' })).text();
		const m = html.match(/\/static\/js\/main\.[a-z0-9]+\.js/);
		if (m && myScript && !myScript.endsWith(m[0])) window.location.reload();
	} catch (e) {}
};
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkNewVersion());
checkNewVersion();
