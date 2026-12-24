// app.js — the page around the tree: the cover, the words, the song and the gestures.
// Based on Christmas Tree Code Photo Book · by Carlos Guzman · envynet.com · @guzmanzerouno (GitHub & Instagram)
// Free to use and adapt — keeping this author credit is a condition of the license (see LICENSE.txt).
const $ = id => document.getElementById(id), body = document.body;
const show = { on: false, ready: false, plain: false, t: -1, last: 0, touched: false };   // plain: there is no tree, only photos and words · touched: somebody already played with the tree

// ───────── the words, typed letter by letter ─────────
function write(el, text) {
  const whole = document.createElement('span'), typed = document.createElement('span');
  whole.className = 'sr'; whole.textContent = text;                 // for screen readers: the sentence in one piece
  typed.setAttribute('aria-hidden', 'true');
  [...text].forEach((ch, i) => {
    const one = document.createElement('i');
    one.textContent = ch;
    one.style.setProperty('--n', i >> 1);
    typed.append(one);
  });
  el.append(whole, typed);
  return { letters: [...typed.children], count: 0 };
}
function type(line, secs, speed) {
  const want = clamp(floor(secs * speed), 0, line.letters.length);
  while (line.count < want) line.letters[line.count++].classList.add('on');
  while (line.count > want) line.letters[--line.count].classList.remove('on');
}
const wish = write($('wish'), WISH), love = write($('love'), LOVE);

// ───────── startup ─────────
function boot() {
  const canvas = $('scene');
  try {
    if (!setupGL(canvas)) throw new Error('no WebGL');
    view.fade = 0;
    build(false);
    layout();
  } catch (e) { return plain(); }
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setupGL(canvas); layout(); });   // when coming back from the background
  requestAnimationFrame(tick);
  setTimeout(loadSong, 300);
  if (document.fonts) {                         // once the typeface arrives, the letters are drawn again with it
    Promise.all([document.fonts.load('700 20px "JetBrains Mono"'), document.fonts.load('800 20px "JetBrains Mono"')]).then(layout, () => {});
    document.fonts.addEventListener('loadingdone', layout);
  }
}
let pictures = [];
async function hang(list) {                     // photos.js calls this as soon as it arrives
  list = pictures = list.slice(0, 3);           // the tree has room for three
  if (show.plain) return plain();
  await Promise.all(list.map((src, k) => new Promise(done => {
    const img = new Image();
    img.onload = () => { try { loadPhoto(img, k); } catch (e) { /* the tree goes on without it */ } done(); };
    img.onerror = done;
    img.src = src;
  })));
  photos.splice(0, photos.length, ...photos.filter(Boolean));
  try { build(true); warmUp(); } catch (e) { return plain(); }
  show.ready = true;
  $('open').disabled = false;
  $('open').textContent = 'open your gift';
}
function plain() {                              // no WebGL: the photos and the words, without the tree
  show.plain = true;
  document.documentElement.classList.add('plain');
  $('plain').innerHTML = '';
  const add = (tag, text) => { const el = document.createElement(tag); el.textContent = text; $('plain').append(el); return el; };
  add('h1', WISH);
  for (const src of pictures) Object.assign(add('img', ''), { src, alt: '' });
  add('h2', LOVE); add('small', 'made by jerdzdidan · tree by @guzmanzerouno');
}
addEventListener('error', e => { if (!show.plain && /(arbolito|app)\.js/.test(e.filename || '')) plain(); });

view.sharp = 3;                                 // pixels drawn for each point of the screen, at most
function layout() {
  const box = $('stage').getBoundingClientRect(), wide = box.width - 28;
  if (box.width < 10 || box.height < 10) return;
  const fit = (text, most) => `${min(most, box.height * 0.066, wide / (text.length * 0.605)).toFixed(2)}px`;
  $('words').style.setProperty('--wish', fit(WISH, 46));
  $('words').style.setProperty('--love', fit(LOVE, 40));
  resize($('scene'), box.width, box.height, box.bottom - $('words').getBoundingClientRect().top + 11, min(window.devicePixelRatio || 1, view.sharp));
}
let relayout = 0;
addEventListener('resize', () => { clearTimeout(relayout); relayout = setTimeout(layout, 140); });

function tick(now) {
  if (show.plain) return;
  requestAnimationFrame(tick);
  const gap = now - show.last;
  if (gap < 10.5) return;                       // a 120 Hz screen doesn't need 120 trees per second
  show.last = now;
  if (gap < 250) govern(gap);
  const dt = clamp(gap / 1000, 0.001, 0.1);     // with the page hidden the show waits: nothing is missed
  if (show.on) show.t += dt;
  view.fade = min(1, view.fade + dt * 1.2);
  const start = performance.now();
  frame(show.t, dt);
  pace.spent = performance.now() - start;
  type(wish, show.t - T.wish, 13);
  type(love, show.t - T.love, 11);
  body.classList.toggle('said', show.t > T.wish - 0.4);
  body.classList.toggle('loved', show.t > T.love + 3);
  body.classList.toggle('hint', !show.touched && !shot.on && show.t > T.love + 5 && show.t < T.love + 11);
}

// ───────── a slow phone gets a lighter tree instead of a jerky one ─────────
const pace = { frames: -60, spent: 0, cost: 0, gap: 0, before: 0, sharp: 0, fine: 0 };   // the first second doesn't count: everything is still warming up
function govern(gap) {                          // gap: from one picture to the next, in ms
  if (++pace.frames <= 0) return;
  pace.cost += pace.spent; pace.gap += gap;
  if (pace.frames < 40) return;
  const think = pace.cost / pace.frames, every = pace.gap / pace.frames;
  pace.frames = pace.cost = pace.gap = 0;
  if (pace.before) {                            // there are fewer pixels since a moment ago: did it help?
    if (every > 0.85 * pace.before) { view.sharp = pace.sharp; pace.fine = every; layout(); }   // no (it may be saving battery): sharp again
    pace.before = 0;
  } else if (think > 11 && view.rounds > 2) view.rounds--;          // too much thinking: fewer needles
  else if (every > max(24, 1.4 * pace.fine) && view.dpr > 1.5) {    // too much painting: fewer pixels
    pace.before = every; pace.sharp = view.sharp;
    view.sharp = view.dpr > 2 ? 2 : 1.5; layout();
  }
}

// ───────── opening the present ─────────
function begin() {
  if (!show.ready || show.on) return;
  strike();                                     // inside the tap: that is what lets a phone make sound
  rewind(cam.th - PI / 2 * round((cam.th - 0.07) / (PI / 2)));      // in quarter turns, so the present doesn't jump
  Object.assign(show, { on: true, t: 0 });
  body.classList.add('live');
  stayAwake();
}
$('cover').addEventListener('click', begin);
$('k-again').addEventListener('click', () => { rewind(); show.t = 0; strike(); });
async function stayAwake() {                    // the screen doesn't go dark in the middle of the show
  try { if (show.on && navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });

// ───────── gestures: dragging spins the tree, a tap brings the photo closer ─────────
const stage = $('stage'), drag = { id: null, x: 0, moved: 0, t0: 0, tm: 0, v: 0 };
stage.addEventListener('pointerdown', e => {
  if (!show.on || drag.id !== null || e.target.closest('#keys')) return;
  Object.assign(drag, { id: e.pointerId, x: e.clientX, moved: 0, t0: e.timeStamp, tm: e.timeStamp, v: 0 });
  cam.grab = show.touched = true;
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, secs = max(0.004, (e.timeStamp - drag.tm) / 1000), turned = dx * 0.0085;
  drag.x = e.clientX; drag.tm = e.timeStamp; drag.moved += abs(dx);
  cam.th += turned;
  drag.v = mix(drag.v, turned / secs, 0.5);
});
const release = e => {
  if (e.pointerId !== drag.id) return;
  drag.id = null; cam.grab = false;
  if (!shot.on) shot.last = max(shot.last, show.t - (T.love < Infinity ? 0 : 1));   // whoever is playing with the tree isn't interrupted
  if (e.type === 'pointerup' && drag.moved < 8 && e.timeStamp - drag.t0 < 400) return closeUp();
  cam.fling = e.timeStamp - drag.tm < 120 ? clamp(drag.v, -7, 7) : 0;
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
function closeUp() {                            // move in on the photo that faces the camera most, or go back
  if (!medals.length || show.t < T.photo) return;
  if (shot.on) { shot.until = show.t; return; }
  let best = 0, least = 9;
  medals.forEach((m, k) => {
    const off = abs(wrap(-PI / 2 - m.a - cam.th));
    if (off < least) { least = off; best = k; }
  });
  visit(best, show.t, 12);
}

// ───────── the song: SoundCloud's official player ─────────
const SONGS = [                                 // each one by its SoundCloud track number; all of them play whole, not just a 30-second preview
  { id: 6736771, name: 'All I Want for Christmas Is You', by: 'Mariah Carey' },
  { id: 354973016, name: 'Snowman', by: 'Sia' },
  { id: 718754533, name: 'Like It\'s Christmas', by: 'Jonas Brothers' },
  { id: 1676346657, name: 'Last Christmas', by: 'Wham!' },
];
const LOOK = { auto_play: false, hide_related: true, show_comments: false, show_user: false, show_reposts: false, show_teaser: false,
               sharing: false, buying: false, download: false, show_artwork: false, color: '#f2b45c' };
const song = { widget: null, ready: false, wanted: false, playing: false, quiet: false, played: false, watch: 0, away: 0 };
function loadSong() {
  const one = SONGS[clamp(round(SONG), 1, SONGS.length) - 1], tag = document.createElement('script');
  $('song').textContent = `♪ ${one.name}\n${one.by}`;
  tag.src = 'https://w.soundcloud.com/player/api.js';
  tag.onerror = () => { $('k-music').hidden = true; };
  tag.onload = () => {
    if (!window.SC || !SC.Widget) return tag.onerror();             // an ad blocker emptied it: the show goes on without the song
    const E = SC.Widget.Events, options = { url: `https://api.soundcloud.com/tracks/${one.id}`, ...LOOK };
    $('sc').src = 'https://w.soundcloud.com/player/?' + new URLSearchParams(options);
    const w = song.widget = SC.Widget($('sc'));
    w.bind(E.READY, () => { song.ready = true; if (show.on) strike(); else rehearse(); });
    w.bind(E.PLAY, () => playing(true));
    w.bind(E.PAUSE, () => playing(false));
    w.bind(E.FINISH, () => { w.seekTo(0); w.play(); });             // when it ends, it starts over
  };
  document.head.append(tag);
}
// Safari only lets sound through when it starts inside a tap, and the first time the song takes a while to load: by the
// time it arrives the tap is over. So it is rehearsed in silence behind the cover, and the tap only has to turn it up.
function rehearse() {
  song.quiet = true;                            // while the rehearsal lasts, its play and pause events don't count
  song.widget.setVolume(0); song.widget.play();
  setTimeout(settle, 3500);
}
function settle() {                             // end of the rehearsal: pause, back to the start and volume up
  if (song.quiet !== true) return;
  song.quiet = 'closing';
  song.widget.pause(); song.widget.seekTo(0); song.widget.setVolume(100);
  setTimeout(() => { if (song.quiet === 'closing') song.quiet = false; }, 600);
}
function sound() {                              // really make sound; it only works when called inside a tap
  const w = song.widget;
  song.quiet = false; song.wanted = true;
  w.setVolume(90); w.setVolume(100);            // moving the volume inside the tap is what Safari takes as permission
  w.play();
  clearTimeout(song.watch); song.watch = setTimeout(listen, 2600);
}
function strike() {                             // the song, from the beginning
  if (!song.ready) return;                      // still loading: it will start by itself when it arrives
  const back = song.played || song.quiet === true;
  sound();
  if (back) song.widget.seekTo(0);
  song.played = true;
}
function listen() {                             // is it really advancing? If the browser silenced it, the player comes up
  if (!song.wanted) return;
  song.widget.getPosition(before => setTimeout(() => song.widget.getPosition(after => {
    const silent = song.wanted && !(song.playing && after - before > 150);
    body.classList.toggle('hush', silent);
    clearTimeout(song.away);                    // it leaves before the photos come out; the ♪ button brings it back
    if (silent) song.away = setTimeout(() => body.classList.remove('hush'), 11000);
  }), 700));
}
function playing(on) {
  if (song.quiet) { if (on) settle(); return; }
  song.playing = on;
  body.classList.toggle('music', on);
  $('k-music').classList.toggle('off', !on);
  if (on && body.classList.contains('hush')) { song.wanted = true; setTimeout(listen, 900); }
}
$('k-music').addEventListener('click', () => {
  if (!song.ready) return;
  if (song.playing) { song.wanted = false; song.widget.pause(); } else sound();
});
$('hide').addEventListener('click', () => { song.wanted = false; body.classList.remove('hush'); });

boot();
