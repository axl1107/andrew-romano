(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* live drag: the content follows the finger / mouse while dragging, then onEnd decides to advance or snap back.
     Works with touch, pen and mouse; vertical page scroll stays native (touch-action: pan-y). */
  function onDrag(el, { onStart, onMove, onEnd }) {
    let x0 = 0, y0 = 0, id = null, moved = false, dir = null;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; moved = false; dir = null;
      onStart && onStart();
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!dir && Math.hypot(dx, dy) > 6) dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (dir !== 'x') return;
      if (!moved) { moved = true; try { el.setPointerCapture(id); } catch (_) {} el.classList.add('is-dragging'); }
      onMove(dx);
    });
    const end = e => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0; id = null;
      el.classList.remove('is-dragging');
      if (moved) onEnd(dx); else onEnd(0, true);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // if the pointer is released anywhere else (or the gesture is cancelled), still finish the drag so autoplay never gets stuck
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    addEventListener('blur', () => { if (id !== null) { id = null; el.classList.remove('is-dragging'); onEnd(0, true); } });
    // a drag must not trigger the link/button underneath
    el.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    el.addEventListener('dragstart', e => e.preventDefault());
  }
  /* swipe / drag handler: touch + mouse; fires fn(+1 next | -1 prev) on a horizontal gesture */
  function onSwipe(el, fn) {
    let x0 = 0, y0 = 0, on = false;
    const down = (x, y) => { x0 = x; y0 = y; on = true; };
    const up = (x, y) => {
      if (!on) return; on = false;
      const dx = x - x0, dy = y - y0;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) fn(dx < 0 ? 1 : -1);
    };
    el.addEventListener('touchstart', e => down(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    el.addEventListener('touchend', e => up(e.changedTouches[0].clientX, e.changedTouches[0].clientY), { passive: true });
    el.addEventListener('touchcancel', () => on = false, { passive: true });
    el.addEventListener('mousedown', e => down(e.clientX, e.clientY));
    addEventListener('mouseup', e => up(e.clientX, e.clientY));
  }

  /* ---- listings: rendered from listings.js (imported from the funnel hub) ---- */
  const ICON = { bed: 'assets/3de40.svg', bath: 'assets/12bc7.svg', area: 'assets/c4a1a.svg' };
  const TAG = { active: ['ACTIVE', 'tag tag--red'], pending: ['PENDING', 'tag'], contract: ['UNDER CONTRACT', 'tag'], sold: ['SOLD', 'tag tag--dark'] };
  const VISIBLE_FIRST = 6;
  const bannersEl = $('#banners'), moreBtn = $('#moreBtn');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  bannersEl.innerHTML = window.LISTINGS.map(l => `
    <article class="banner" data-status="${l.status}">
      <img class="banner__img" src="${esc(l.img)}" alt="${esc(l.title)}, ${esc(l.city)}" referrerpolicy="no-referrer" loading="lazy" ${l.fallback ? `data-fallback="${l.fallback}"` : ''}>
      <div class="banner__inner wrap">
        <div class="banner__top">
          <div class="banner__info">
            <p class="banner__loc">●&nbsp; ${esc(l.city)}</p>
            <h3>${esc(l.title)}</h3>
            <p class="banner__desc">${esc(l.desc)}</p>
            <div class="pills">${l.pills.map(p => `<span class="pill"><img src="${ICON[p[0]]}" alt="">${esc(p[1])}</span>`).join('')}</div>
          </div>
          <span class="${TAG[l.status][1]}">${TAG[l.status][0]}</span>
        </div>
        <div class="banner__bottom">
          <div><div class="price"><span class="serif">${esc(l.price)}</span>${l.note ? `<b>${esc(l.note)}</b>` : ''}</div><small>MLS#${esc(l.mls)}</small></div>
          <a class="btn btn--light btn--lg" href="#contact">${l.status === 'sold' ? 'View sold details' : 'View details'}</a>
        </div>
      </div>
    </article>`).join('');
  // remote photos: retry a couple of times (the photo host can throttle bursts), then fall back to a local photo
  $$('.banner__img', bannersEl).forEach(im => {
    const orig = im.getAttribute('src'); let tries = 0;
    im.addEventListener('error', () => {
      if (im.src.endsWith(im.dataset.fallback || '\0')) return;
      if (tries++ < 3) setTimeout(() => { im.src = ''; im.src = orig; }, 700 * tries);
      else if (im.dataset.fallback) im.src = im.dataset.fallback;
      else im.closest('.banner').classList.add('no-photo');   // dark placeholder shows instead of a broken image
    });
  });
  const banners = $$('.banner', bannersEl);
  let filter = 'all', expanded = false;
  const total = banners.length;
  const applyListings = () => {
    banners.forEach((b, i) => {
      const match = filter === 'all' || b.dataset.status === filter;
      const collapsed = filter === 'all' && !expanded && i >= VISIBLE_FIRST;
      b.classList.toggle('is-hidden', !match || collapsed);
    });
    const showMore = filter === 'all' && !expanded;
    moreBtn.hidden = !showMore;
    moreBtn.textContent = `See more properties (${total - VISIBLE_FIRST} more)`;
  };
  moreBtn.addEventListener('click', () => { expanded = true; applyListings(); });
  applyListings();

  /* ---- page load: image settles, headline lines rise, nav/stats fade in ---- */
  const start = () => {
    document.body.classList.remove('is-loading');
    document.body.classList.add('is-ready');
    countUp();
  };
  const heroImg = $('.hero__img');
  if (heroImg.complete) requestAnimationFrame(start); else heroImg.addEventListener('load', start, { once: true });
  setTimeout(() => !document.body.classList.contains('is-ready') && start(), 2500);

  /* ---- count-up stats ---- */
  function countUp() {
    $$('[data-count]').forEach((el, idx) => {
      if (reduce) return;
      const end = parseFloat(el.dataset.count), dec = +el.dataset.dec || 0;
      const pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
      const t0 = performance.now() + 600 + idx * 160, dur = 1500;
      const tick = now => {
        const p = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
        el.textContent = pre + (end * e).toFixed(dec) + suf;
        if (p < 1) requestAnimationFrame(tick);
      };
      el.textContent = pre + (0).toFixed(dec) + suf;
      requestAnimationFrame(tick);
    });
  }

  /* ---- scroll reveals (headings mask-rise, blocks fade/blur up, banners stage in) ---- */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  $$('[data-reveal],.banner,.head__title').forEach(el => io.observe(el));
  if (reduce) $$('[data-reveal],.banner,.head__title').forEach(el => el.classList.add('in'));

  /* ---- scroll-linked: hero shrink + parallax, banner/contact parallax ---- */
  const hero = $('.hero'), media = $('.hero__media');
  const par = $$('.banner,.contact');
  let ticking = false, scrollTimer;
  const onScroll = () => {
    document.body.classList.add('is-scrolling');
    clearTimeout(scrollTimer); scrollTimer = setTimeout(() => document.body.classList.remove('is-scrolling'), 120);
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (reduce) return;
      const y = scrollY, h = hero.offsetHeight, p = clamp(y / h, 0, 1);
      media.style.setProperty('--py', (y * 0.18).toFixed(1) + 'px');
      media.style.setProperty('--sc', (1 + p * 0.08).toFixed(3));
      const vh = innerHeight;
      par.forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) return;
        const c = (r.top + r.height / 2 - vh / 2) / vh;
        const img = $('img.banner__img,img.contact__img', el);
        img.style.setProperty('--py', (c * -60).toFixed(1) + 'px');
        img.style.setProperty('--sc', (1.08 - Math.abs(c) * 0.03).toFixed(3));
      });
    });
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---- listing tabs: filter with height/opacity transitions ---- */
  $$('.tab').forEach(t => t.addEventListener('click', () => {
    $$('.tab').forEach(x => x.classList.toggle('is-on', x === t));
    filter = t.dataset.filter;
    applyListings();
  }));

  /* ---- mobile: filter button reveals the other tabs ---- */
  const tabsEl = $('.tabs'), fbtn = $('.tabs__filter');
  fbtn.addEventListener('click', () => { const o = tabsEl.classList.toggle('is-open'); fbtn.setAttribute('aria-expanded', o); });
  $$('.tab').forEach(t => t.addEventListener('click', () => { tabsEl.classList.remove('is-open'); fbtn.setAttribute('aria-expanded', false); }));

  /* ---- reviews slider ---- */
  /* infinite, auto-advancing; next card peeks in as a ghost; arrows + dots + swipe */
  const track = $('#rvTrack'), dots = $$('#rvDots button');
  const orig = $$('.rcard', track), N = orig.length;
  orig.forEach(c => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); track.appendChild(k); });
  orig.forEach(c => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); track.appendChild(k); });
  const cards = $$('.rcard', track);
  let rv = 0, timer, paused = false, busy = false;
  const perView = () => innerWidth <= 760 ? 1 : innerWidth <= 1100 ? 2 : 3;
  // track x for the current slide; the loop runs on the middle set so there is always a card on each side.
  // mobile: the active card is centred in the screen.
  const rvX = () => {
    const w = cards[0].offsetWidth + 14, box = $('.rv');
    const off = innerWidth <= 760 ? (box.clientWidth - cards[0].offsetWidth) / 2 - parseFloat(getComputedStyle(box).paddingLeft) : 0;
    return -(rv + N) * w + off;
  };
  const paint = (animate = true) => {
    if (!animate) track.style.transition = 'none';
    track.style.transform = `translateX(${rvX()}px)`;
    const pv = perView(), p = rv + N, mobile = innerWidth <= 760;
    cards.forEach((c, k) => {
      if (!animate) c.style.transition = 'none';
      if (mobile) {            // centered card, ghosted neighbours on both sides, everything else hidden
        c.classList.toggle('is-off', Math.abs(k - p) > 1);
        c.classList.toggle('is-ghost', Math.abs(k - p) === 1);
      } else {
        c.classList.toggle('is-off', k < p);
        c.classList.toggle('is-ghost', k >= p + pv);
      }
    });
    dots.forEach((d, k) => d.classList.toggle('is-on', k === ((rv % N) + N) % N));
    if (!animate) { track.offsetWidth; track.style.transition = ''; cards.forEach(c => c.style.transition = ''); }
  };
  const go = d => {
    if (busy) return; busy = true;
    if (d < 0 && rv === 0) { rv = N; paint(false); }
    rv += d; paint();
    setTimeout(() => { if (rv >= N) { rv -= N; paint(false); } busy = false; }, 950);
  };
  const play = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => !paused && !window.__rvDrag && go(1), 4200); };
  $('#rvNext').addEventListener('click', () => { go(1); play(); });
  $('#rvPrev').addEventListener('click', () => { go(-1); play(); });
  dots.forEach((d, k) => d.addEventListener('click', () => { rv = k; paint(); play(); }));
  onDrag(track, {
    onStart: () => { window.__rvDrag = true; },
    onMove: dx => {
      const w = cards[0].offsetWidth + 14;
      track.style.transition = 'none';
      track.style.transform = `translateX(${rvX() + clamp(dx, -w, w)}px)`;
    },
    onEnd: (dx, tap) => {
      window.__rvDrag = false; track.style.transition = '';
      if (!tap && Math.abs(dx) > 50) { busy = false; go(dx < 0 ? 1 : -1); play(); } else paint();
    }
  });
  // the reviews keep looping on their own (no hover-pause); only an active drag holds them for a moment
  addEventListener('resize', () => paint(false));
  paint(false); play();

  /* ---- process: stacked-card carousel (next tile / back card swap) ---- */
  const steps = $$('.step'); let st = 0;
  const isMobileSteps = () => innerWidth <= 760;
  // mobile: "01 Discovery" is always the open step (stacked list); desktop/tablet: rotating stacked cards
  const layoutSteps = () => { if (isMobileSteps()) st = 0; steps.forEach((s, i) => s.dataset.pos = String((i - st + steps.length) % steps.length)); };
  const goStep = d => { if (isMobileSteps()) return; st = (st + d + steps.length) % steps.length; layoutSteps(); };
  addEventListener('resize', layoutSteps);
  $('.steps__prev').addEventListener('click', () => goStep(-1));
  $('.steps__next').addEventListener('click', () => goStep(1));
  steps.forEach((s, i) => s.addEventListener('click', () => {
    if (isMobileSteps()) { s.classList.toggle('is-open'); return; }   // mobile: tap toggles any step (01 starts open)
    if (i !== st) { st = i; layoutSteps(); }
  }));
  // mobile: 01 stays open; 02 and 03 open by themselves as they scroll into view
  steps[0].classList.add('is-open');
  const autoOpenSteps = () => {
    if (!isMobileSteps()) return;
    steps.slice(1).forEach(s => {
      if (s.classList.contains('is-open') || s.dataset.auto) return;
      const r = s.getBoundingClientRect();
      if (r.top < innerHeight * 0.78 && r.bottom > innerHeight * 0.15) { s.dataset.auto = '1'; s.classList.add('is-open'); }
    });
  };
  addEventListener('scroll', autoOpenSteps, { passive: true }); addEventListener('resize', autoOpenSteps);
  layoutSteps();

  /* ---- Meet Andrew: coverflow of cards + progress bar ---- */
  /* rotating coverflow: cards loop around the ring; the leaving card swings out left (rotateY) and re-enters from the right */
  const cf = $$('#cf .ccard'), fill = $('#cfFill'), cfn = cf.length; let ci = 0, cfBusy = false;
  const prevD = cf.map((_, i) => i);
  const cfState = d => {
    const w = cf[0].offsetWidth + 10;
    if (innerWidth <= 760 && d >= 0 && d < cfn) {
      // mobile: the active card is centred; previous / next cards peek in ghosted on either side; the rest stay hidden
      const s = d > cfn / 2 ? d - cfn : d;
      const off = ($('#cf').clientWidth - cf[0].offsetWidth) / 2;
      return { tx: off + s * w, ry: 0, op: s === 0 ? 1 : Math.abs(s) === 1 ? .9 : 0, sc: s === 0 ? 1 : .96, z: 10 - Math.abs(s) };
    }
    if (d < 0) return { tx: -w * .85, ry: 42, op: 0, sc: .9, z: 0 };
    if (d >= cfn) return { tx: cfn * w, ry: -42, op: 0, sc: .9, z: 0 };
    // desktop: 3 cards visible (front, next, dimmed third), rest hidden.
    // mobile: 1 full card + just a small snippet of the next one, rest hidden.
    const mobile = innerWidth <= 760;
    const op = mobile ? (d === 0 ? 1 : d === 1 ? .9 : 0) : (d < 2 ? 1 : 0);   // desktop: exactly 2 cards visible
    return { tx: d * w, ry: d >= 2 ? -10 : 0, op, sc: d >= 2 ? .96 : 1, z: 10 - d };
  };
  const cfApply = (c, s, anim) => {
    c.style.transition = anim ? '' : 'none';
    c.style.setProperty('--tx', s.tx + 'px'); c.style.setProperty('--ry', s.ry + 'deg');
    c.style.setProperty('--sc', s.sc); c.style.setProperty('--op', s.op); c.style.zIndex = s.z;
  };
  const raf2 = f => requestAnimationFrame(() => requestAnimationFrame(f));
  const layoutCf = (init = false) => {
    cf.forEach((c, i) => {
      const d = (i - ci + cfn) % cfn, pd = prevD[i]; prevD[i] = d;
      const target = cfState(d);
      if (init || reduce) cfApply(c, target, false);
      else if (innerWidth <= 760) cfApply(c, target, true);        // mobile: plain slide, no off-screen wrap trick
      else if (pd === 0 && d === cfn - 1) {            // forward: swing out left, re-enter at the back
        cfApply(c, cfState(-1), true);
        setTimeout(() => { cfApply(c, cfState(cfn), false); raf2(() => cfApply(c, target, true)); }, 600);
      } else if (pd === cfn - 1 && d === 0) {          // backward: swing in from the left
        cfApply(c, cfState(cfn), true);
        setTimeout(() => { cfApply(c, cfState(-1), false); raf2(() => cfApply(c, target, true)); }, 600);
      } else cfApply(c, target, true);
    });
    fill.style.width = ((ci + 1) / cfn * 100).toFixed(1) + '%';
  };
  const cfGo = d => { if (cfBusy) return; cfBusy = true; ci = (ci + d + cfn) % cfn; layoutCf(); setTimeout(() => cfBusy = false, 1300); };
  $('#cfNext').addEventListener('click', () => cfGo(1));
  $('#cfPrev').addEventListener('click', () => cfGo(-1));
  const cfEl = $('#cf'); let cfDragging = false;
  const cfSnap = () => cf.forEach((c, i) => cfApply(c, cfState((i - ci + cfn) % cfn), true));
  onDrag(cfEl, {
    onStart: () => { cfDragging = true; },
    onMove: dx => {
      const lim = cf[0].offsetWidth;
      const x = clamp(dx, -lim, lim);
      cf.forEach((c, i) => {
        const d = (i - ci + cfn) % cfn, s = cfState(d);
        c.style.transition = 'none';
        c.style.setProperty('--tx', (s.tx + x) + 'px');
        // the card being dragged away fades slightly, like the video's lift
        if (d === 0) c.style.setProperty('--op', 1 - Math.min(.45, Math.abs(x) / lim * .45));
      });
    },
    onEnd: (dx, tap) => {
      cfDragging = false;
      cfBusy = false;
      if (!tap && Math.abs(dx) > 60) cfGo(dx < 0 ? 1 : -1); else cfSnap();
    }
  });
  addEventListener('resize', () => layoutCf(true)); layoutCf(true);

  /* ---- FAQ accordion (one open at a time, chevron flips) ---- */
  const chevUp = 'assets/b54b4.svg', chevDown = 'assets/f04b1.svg';
  $$('.fitem').forEach(item => $('.fq', item).addEventListener('click', () => {
    const open = !item.classList.contains('is-open');
    $$('.fitem').forEach(o => {
      const on = o === item && open;
      o.classList.toggle('is-open', on);
      $('.fq', o).setAttribute('aria-expanded', on);
      $('.fq img', o).src = on ? chevUp : chevDown;
    });
  }));

  /* ---- autoplay: process steps + Meet Andrew cards move on their own (pause on hover / off-screen) ---- */
  const autoplay = (el, fn, ms) => {
    if (reduce) return;
    // the timer only counts while the carousel is actually on screen, and starts from zero each time it comes into view,
    // so on reload / first arrival the FIRST card is always shown for a full dwell before anything moves
    let hover = false, dwell = 0;
    el.addEventListener('mouseenter', () => hover = true);
    el.addEventListener('mouseleave', () => hover = false);
    const inView = () => { const r = el.getBoundingClientRect(), vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); return vis > Math.min(r.height, innerHeight) * 0.4; };
    el.addEventListener('click', () => dwell = 0);
    setInterval(() => {
      if (hover || !inView()) { dwell = 0; return; }
      dwell += 250;
      if (dwell >= ms) { dwell = 0; fn(); }
    }, 250);
  };
  autoplay($('#steps'), () => goStep(1), 4000);
  autoplay($('.meet__right'), () => { if (!cfDragging) $('#cfNext').click(); }, 4500);

  /* ---- smooth, inertial page scroll (the reference video's "lifting" feel); mouse/trackpad only ---- */
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const root = document.documentElement;
    root.style.scrollBehavior = 'auto';
    let target = scrollY, cur = scrollY, lastSet = scrollY, running = false;
    const maxY = () => root.scrollHeight - innerHeight;
    const tick = () => {
      cur += (target - cur) * 0.09;
      if (Math.abs(target - cur) < 0.5) cur = target;
      lastSet = cur; scrollTo(0, cur);
      if (cur !== target) requestAnimationFrame(tick); else running = false;
    };
    const kick = () => { if (!running) { running = true; requestAnimationFrame(tick); } };
    addEventListener('wheel', e => {
      if (e.ctrlKey || root.classList.contains('no-scroll')) return;
      e.preventDefault();
      target = clamp(target + e.deltaY * (e.deltaMode === 1 ? 32 : 1), 0, maxY());
      kick();
    }, { passive: false });
    // native scrolls (keyboard, scrollbar drag, find-in-page) re-sync the target
    addEventListener('scroll', () => { if (Math.abs(scrollY - lastSet) > 2) { target = cur = lastSet = scrollY; } }, { passive: true });
    // in-page anchors glide with the same easing
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="#"]'); if (!a || a.getAttribute('href') === '#') return;
      const el = document.getElementById(a.getAttribute('href').slice(1)); if (!el) return;
      e.preventDefault();
      target = clamp(el.getBoundingClientRect().top + scrollY - (el.id === 'home' ? 0 : 68), 0, maxY()); kick();
    });
  }

  /* ---- footer awards marquee (seamless loop, pauses on hover) ---- */
  const strip = $('.awardsband__strip');
  if (strip) {
    const set = document.createElement('div'); set.className = 'marquee__set';
    while (strip.firstChild) set.appendChild(strip.firstChild);
    const track = document.createElement('div'); track.className = 'marquee__track';
    track.appendChild(set); strip.appendChild(track);
    // repeat the set until it more than fills the strip, then slide exactly one set-width per loop (seamless)
    const build = () => {
      while (track.children.length > 1) track.lastChild.remove();
      const w = set.getBoundingClientRect().width; if (!w) return;
      const copies = Math.ceil(strip.clientWidth / w) + 1;
      for (let i = 0; i < copies; i++) { const c = set.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c); }
      track.style.setProperty('--w', w + 'px');
      track.style.animationDuration = Math.max(14, w / 55) + 's';
    };
    build();
    addEventListener('load', build); addEventListener('resize', build);
  }

  /* ---- mobile menu ---- */
  /* mobile header: transparent over hero -> solid bar once scrolled; full-screen menu overlay */
  const mhead = $('.mhead'), mmenu = $('.mmenu');
  const setMenu = on => {
    mmenu.classList.toggle('is-open', on);
    mmenu.setAttribute('aria-hidden', !on);
    $$('.nav__menu,.mhead__menu').forEach(b => b.setAttribute('aria-expanded', on));
    document.documentElement.classList.toggle('no-scroll', on);
  };
  $$('.nav__menu,.mhead__menu').forEach(b => b.addEventListener('click', () => setMenu(true)));
  $('.mmenu__close').addEventListener('click', () => setMenu(false));
  $$('.mmenu a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  addEventListener('keydown', e => e.key === 'Escape' && setMenu(false));
  addEventListener('resize', () => innerWidth > 760 && setMenu(false));
  /* desktop header: solid after scroll + scroll-spy indicator that glides under the active link */
  const dhead = $('#dhead'), dlinks = $$('#dheadLinks a'), dind = $('#dheadInd');
  const spyIds = dlinks.map(a => a.dataset.spy);
  let lastY = scrollY, goingUp = false;
  const moveInd = id => {
    const a = dlinks[spyIds.indexOf(id)]; if (!a) return;
    dlinks.forEach(x => x.classList.toggle('is-active', x === a));
    dind.style.width = a.offsetWidth + 'px'; dind.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  const solid = () => {
    const y = scrollY, on = y > 80;
    // desktop + mobile headers: only visible while scrolling UP (hide on the way down and back at the top)
    if (Math.abs(y - lastY) > 4) { goingUp = y < lastY; lastY = y; }
    mhead.classList.toggle('is-solid', on && goingUp);
    dhead.classList.toggle('is-solid', on && goingUp);
    let cur = 'home';
    spyIds.forEach(id => { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top <= 140) cur = id; });
    // pick the section nearest the top, in page order
    const order = spyIds.map(id => [id, document.getElementById(id).getBoundingClientRect().top]).filter(([, t]) => t <= 140).sort((a, b) => b[1] - a[1]);
    moveInd(order.length ? order[0][0] : 'home');
  };
  addEventListener('scroll', solid, { passive: true }); addEventListener('resize', solid); solid();

  /* ---- form (front-end only; shows confirmation) ---- */
  $('#leadForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.currentTarget, b = $('.btn', f);
    b.textContent = 'Thanks — I’ll call you soon'; f.classList.add('is-sent'); b.disabled = true;
  });
})();
