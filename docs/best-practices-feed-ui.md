# Best practices: phone-first vertical video and meme feed (UI rules)

## Project summary
A phone-first feed like TikTok or Reels. One post fills the screen. Swipe up for the next. A comments sheet slides up to half the screen while the video keeps playing. A top strip shows thumbnails of the next posts. Users can like, save, block, and hit a daily limit.

**Assumptions:** mobile web app, portrait only, iPhone and Android users, short captions.

## Key findings
- Tap targets: 44x44 pt (iOS) or 48x48 dp (Android). 24x24 px is the legal floor (WCAG AA).
- Keep buttons and captions out of the platform's own overlay zones and the phone's safe areas.
- A half-height comments sheet is standard. The video keeps playing; the close control must stay reachable.
- Overlay text needs a dark scrim. Plain white text on a bright frame fails contrast.
- Preload the next one or two videos. Release the far ones. Show a poster and a spinner, never a black screen.
- Autoplay needs a visible pause control. "Reduce motion" alone is not enough.

## Format options
| Option | Good for | Poor fit when |
|---|---|---|
| Mobile web app with snap-scrolling list | Fast to build and test on any phone | Needs deep OS features or heavy editing |
| Native app (Swift or Kotlin) | Smoothest video and native sheets | Two codebases, slower to ship |
| Cross-platform (React Native, Flutter) | One codebase, near-native | Team unfamiliar; video plugins vary |

**Chosen:** mobile web app with snap paging. Fastest to test on a real phone; the rules below apply the same way.

## Top examples studied
Kept short (6 searches): platform guidance and developer write-ups, not a full study of TikTok or Reels screens.
- Mux, Reels UI guide (snap to screen height): https://www.mux.com/docs/frameworks/react-native-stories-reels-ui.md
- Mux, "Slop Social" (preload 5 ahead, 1 behind): https://mux.com/blog/slop-social
- Android Developers, Instagram and Facebook with Media3 PreloadManager: https://developer.android.com/blog/posts/instagram-and-facebook-deliver-instant-playback-and-boost-user-engagement-with-media3-preload-manager

## Best practices by part

### Touch targets
**What works:** hit area at least 44x44 px. A smaller icon is fine if padding makes the hit area bigger.
**Avoid:** 16-20 px icons with no padding; buttons packed together.
**For our project:** like, save, comment, block and close are 44x44 px or larger, with 8 px gaps.
- **Must** — every tap target is at least 44x44 px (checked in dev tools).
- **Must** — no two tap targets overlap.
- **Should** — at least 8 px between neighbouring buttons.

### Safe areas and platform overlay zones
**What works:** use `env(safe-area-inset-*)` so the top strip, caption and side buttons clear the notch and home bar. Keep the caption in the centre band, away from the right-side button column and the bottom text the platform covers. Sources disagree on exact sizes (900x1400 px vs 996x1400 px in a 1080x1920 frame), so check on a phone. Source: https://reap.video/blog/short-form-video-safe-zones
**Avoid:** a long caption at bottom-right, where the like button sits.
- **Must** — nothing important is hidden under the notch, home bar or button column (checked on an iPhone simulator).
- **Should** — the longest two-line caption is tested on a phone.

### Gestures and swipe
**What works:** vertical swipe moves one post at a time, snapping to a full post. No horizontal swipe in the feed. Double-tap to like is common.
**Avoid:** free scrolling that stops between two posts; a swipe that also presses a button.
- **Must** — each swipe lands on exactly one full-screen post (checked with 10 swipes in a row).
- **Must** — a swipe that starts on a button does not press it.
- **Should** — double-tap on the video likes it, with a short heart animation.

### Bottom sheet (comments)
**What works:** opens at about half the screen; can be dragged to full height and back. Visible grab handle. Video keeps playing. Closes by a close button, by dragging down, or by tapping outside. Apple advises a grabber on any resizable sheet. Source: https://developer.apple.com/design/human-interface-guidelines/sheets.md
**Avoid:** a sheet that covers its own close button; no grab handle; a sheet that jumps size.
- **Must** — opens at about 50% height; the video keeps playing.
- **Must** — closes by button and by dragging down; close control at least 44x44 px.
- **Should** — visible grab handle; comment input stays above the keyboard.

### Overlay text legibility
**What works:** at least 4.5:1 contrast (3:1 for large text: 18 pt, or 14 pt bold). Use a bottom scrim (transparent to about 60-70% black) and optionally a thin dark outline. Source: https://www.nngroup.com/articles/text-over-images/
**Avoid:** white text on a raw frame; a light semi-transparent box; a scrim covering only part of the caption.
- **Must** — overlay text is at least 4.5:1 on the worst frame of a bright test clip.
- **Must** — a scrim or outline sits behind all overlay text.
- **Should** — caption text is 16 px or larger.

### Loading states
**What works:** show the poster image before the video plays. Preload the current video and the next one or two. Show a spinner while buffering. Release far players by emptying their source. Source: https://mux.com/blog/slop-social
**Avoid:** a black frame with no poster; loading every video at once.
- **Must** — each post shows its poster before the video starts.
- **Must** — a loading indicator shows while buffering; the next post starts loading before the swipe.
- **Should** — posts more than two away are released from memory.

### Autoplay, pause and motion
**What works:** muted autoplay with a visible tap-to-pause and unmute control. Honour `prefers-reduced-motion` by not autoplaying. A visible pause control is still needed for WCAG 2.2.2. Source: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide
**Avoid:** autoplay with sound by default; motion the user cannot stop.
- **Must** — feed starts muted, with a visible unmute control.
- **Must** — tap pauses and resumes, with a pause indicator.
- **Must** — no autoplay when reduced motion is set.
- **Should** — animations last about 200-300 ms and stop under reduced motion.

### Accessibility
**What works:** every icon button has a spoken name ("Like", "Save", "Comments, 42"). Focus order follows screen order. Layout survives large phone text sizes.
- **Must** — every icon-only button has an accessible name.
- **Must** — sheet and feed work with VoiceOver or TalkBack (checked on a real phone).
- **Should** — no buttons cut off at large text sizes.

## Recommended plan for our project
1. Full-screen snap list, each post one screen tall inside the safe areas.
2. Right-side column (like, save, comments, block): 44 px targets, 8 px gaps.
3. Caption in the centre band over a bottom scrim.
4. Comments sheet at about 50%, grab handle, video keeps playing.
5. Top strip of next-post thumbnails (44 px or taller, each with a poster).
6. Preload the next two posts; release the rest; muted autoplay with pause and unmute.

## Gaps
- Top strip thumbnail design and daily-limit screen: not researched.
- **Need from you:** what "block filters" hide, and what the daily limit does when reached.
- No testing on real phones yet.

## Final checklist
- [ ] Every tap target at least 44x44 px; no overlaps
- [ ] Safe areas and overlay zones respected
- [ ] Each swipe lands on one full post; swipe on a button does not press it
- [ ] Comments sheet at about 50%, video keeps playing, closes by button and drag
- [ ] Overlay text at least 4.5:1 on the worst frame; scrim behind it
- [ ] Poster before each video; loading indicator; next post preloaded
- [ ] Feed starts muted; visible pause and unmute; no autoplay under reduced motion
- [ ] Icon buttons have accessible names

## Sources
- Touch targets: https://www.w3.org/WAI/WCAG22/understanding/target-size-minimum.html
- Safe zones: https://reap.video/blog/short-form-video-safe-zones ; https://www.tella.com/docs/help/editing/social-safe-zones
- Bottom sheets: https://developer.apple.com/design/human-interface-guidelines/sheets.md
- Snap and gestures: https://www.mux.com/docs/frameworks/react-native-stories-reels-ui.md
- Overlay contrast: https://www.nngroup.com/articles/text-over-images/ ; https://docs.acquia.com/web-governance/text-top-image-gradient-or-backdrop-filter-should-have-minimum-contrast
- Loading and preload: https://mux.com/blog/slop-social ; https://developer.android.com/blog/posts/instagram-and-facebook-deliver-instant-playback-and-boost-user-engagement-with-media3-preload-manager
- Autoplay and motion: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide
