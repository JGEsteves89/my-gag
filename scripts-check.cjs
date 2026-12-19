// Phone-size check of the live app. Usage: node scripts-check.cjs <url> <outdir> (needs playwright)
const { chromium, devices } = require(process.env.PW || 'playwright');
const [url, out] = process.argv.slice(2);
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: devices['iPhone 13'].userAgent });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.overlay .title', { timeout: 45000 });
  await p.waitForTimeout(2500);
  const title1 = await p.textContent('.overlay .title');
  log('1 post shown:', title1.trim().slice(0, 60), '| thumbs:', await p.locator('.thumb').count(), '| counter:', await p.textContent('.counter'));
  await p.screenshot({ path: out + '/1-main-view.png' });
  // like + save
  await p.click('.act:has-text("Like")'); await p.click('.act:has-text("Save")');
  log('2 like/save pressed:', await p.getAttribute('.act:has-text("Like")', 'aria-pressed'), await p.getAttribute('.act:has-text("Save")', 'aria-pressed'));
  // comments 50/50
  await p.click('.act:has(small:text-matches("^[0-9.KM]+$"))');
  await p.waitForSelector('.comments .comment', { timeout: 20000 });
  const st = await p.locator('.stage').boundingBox(), cm = await p.locator('.comments').boundingBox();
  log('3 comments open: stage h', Math.round(st.height), 'comments h', Math.round(cm.height), '| comments:', await p.locator('.cList > .comment').count());
  await p.locator('.cList').evaluate(e => e.scrollTo(0, e.scrollHeight));
  await p.waitForTimeout(3000);
  log('4 after scroll (load more):', await p.locator('.cList > .comment').count());
  const rb = p.locator('button:text-matches("^View [0-9]+ repl")').first();
  if (await rb.count()) { await rb.scrollIntoViewIfNeeded(); await rb.click(); await p.waitForSelector('.replies .comment', { timeout: 15000 }); log('5 replies loaded:', await p.locator('.replies .comment').count()); }
  else log('5 replies: no comment with replies on this post');
  await p.locator('.cList').evaluate(e => e.scrollTo(0, 0));
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + '/2-comments-50-50.png' });
  await p.click('button[aria-label="Close comments"]');
  // next x3
  for (let i = 0; i < 3; i++) { await p.click('button[aria-label="Next post"]'); await p.waitForTimeout(1200); }
  const title2 = await p.textContent('.overlay .title').catch(() => '(blocked/limit view)');
  log('6 after 3x next:', title2.trim().slice(0, 60), '| seen thumbs:', await p.locator('.thumb.seen').count(), '| counter:', await p.textContent('.counter'));
  // block: open sheet, block first tag (or poster) of this post
  await p.click('.act:has-text("Block")');
  await p.waitForSelector('.sheet');
  await p.fill('input[aria-label="Add to Words in the title"]', 'zzqtestword');
  await p.click('.ruleGroup:has(h4:text("Words in the title")) button[type=submit]');
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + '/4-block-options.png' });
  const quick = p.locator('.ruleGroup:has(h4:text("From this post")) .chip').first();
  const blockedWhat = (await quick.textContent()).trim();
  const blockedTitle = await p.textContent('.overlay .title').catch(() => '');
  await quick.click(); await p.waitForTimeout(1500);
  log('7 blocked', blockedWhat, '-> moved on to:', (await p.textContent('.overlay .title').catch(() => '?')).trim().slice(0, 50), '| blocked thumbs:', await p.locator('.thumb.blocked').count());
  // pick the blocked thumb -> info + reason
  await p.locator('.thumb.blocked').first().click(); await p.waitForTimeout(1200);
  log('8 picked blocked thumb: info =', (await p.textContent('.info').catch(() => 'none')).trim(), '| view =', (await p.textContent('.blockedText p').catch(() => 'none')).trim());
  await p.locator('.thumb').first().click(); await p.waitForTimeout(1200);
  log('9 picked first thumb: info =', (await p.textContent('.info').catch(() => 'none')).trim());
  await p.screenshot({ path: out + '/3-timeline-seen-liked-blocked.png' });
  // library
  await p.click('button[aria-label="Saved and liked posts"]'); await p.waitForSelector('.libRow');
  log('10 saved list rows:', await p.locator('.libRow').count(), '|', (await p.textContent('.libRow small')).trim());
  await p.click('button[aria-label="Close"]');
  // download link
  const dl = await p.evaluate(() => [...document.querySelectorAll('a.act')].map(a => a.href)[0] || null);
  log('11 download link on current post:', dl || 'none (photo post)');
  // daily limit: set count to 100 and reload
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('mygag.v2')); s.views = Array(100).fill(Date.now() - 60000); localStorage.setItem('mygag.v2', JSON.stringify(s)); });
  await p.reload(); await p.waitForSelector('.limit, .overlay .title', { timeout: 45000 }); await p.waitForTimeout(1500);
  log('12 at 100/100:', (await p.textContent('.limit h2').catch(() => 'NO LIMIT SCREEN')).trim(), '| counter', await p.textContent('.counter'));
  await p.screenshot({ path: out + '/5-daily-limit.png' });
  log('page errors:', errs.length ? errs : 'none');
  await b.close();
})().catch(e => { console.log('FAIL', e.message.split('\n')[0]); process.exit(1); });
