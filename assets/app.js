(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- nav, progress ---------- */
  var nav = $('#nav'), bar = $('#progress');
  function onScroll() {
    nav.classList.toggle('scrolled', window.scrollY > 12);
    var h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, window.scrollY / h) : 0) + ')';
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  var tgl = $('#navToggle'), mm = $('#mobileMenu');
  tgl.addEventListener('click', function () {
    var o = mm.classList.toggle('show');
    tgl.classList.toggle('open', o);
    tgl.setAttribute('aria-expanded', o);
  });
  $$('a', mm).forEach(function (a) {
    a.addEventListener('click', function () { mm.classList.remove('show'); tgl.classList.remove('open'); tgl.setAttribute('aria-expanded', 'false'); });
  });

  /* ---------- reveal, counters, funnel ---------- */
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function runCounter(el) {
    var to = parseFloat(el.getAttribute('data-count'));
    var pre = el.getAttribute('data-prefix') || '', suf = el.getAttribute('data-suffix') || '';
    if (reduce) { el.textContent = pre + fmt(to) + suf; return; }
    var t0 = null, dur = 1500;
    function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + fmt(to * e) + suf;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  // set starting state so numbers don't flash final value then reset
  $$('[data-count]').forEach(function (el) {
    if (!reduce) el.textContent = (el.getAttribute('data-prefix') || '') + '0' + (el.getAttribute('data-suffix') || '');
  });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      var t = e.target;
      t.classList.add('in');
      $$('[data-count]', t).forEach(runCounter);
      if (t.matches('[data-count]')) runCounter(t);
      var f = $('#funnel', t); if (f) setTimeout(function () { f.classList.add('in'); }, 250);
      io.unobserve(t);
    });
  }, { threshold: .15, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach(function (el) { io.observe(el); });
  if (reduce) { var fn = $('#funnel'); if (fn) fn.classList.add('in'); }

  /* ---------- active nav ---------- */
  var links = {}; $$('.nav-links a[href^="#"]').forEach(function (l) { links[l.getAttribute('href').slice(1)] = l; });
  var so = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) {
        Object.keys(links).forEach(function (k) { links[k].classList.remove('active'); });
        if (links[e.target.id]) links[e.target.id].classList.add('active');
      }
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  ['work', 'about', 'skills', 'experience', 'contact'].forEach(function (id) { var s = document.getElementById(id); if (s) so.observe(s); });

  /* ---------- card spotlight ---------- */
  if (window.matchMedia('(hover: hover)').matches) {
    $$('[data-spot]').forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
  }

  /* ---------- document viewer ---------- */
  var DOCS = {
    breltz: {
      title: 'Breltz: returns and customer experience',
      docs: [
        { label: 'Solution one-pager', src: 'docs/Breltz_One_Pager.pdf', file: 'Breltz_One_Pager.pdf' },
        { label: 'Returns review', src: 'docs/Breltz_Returns_Review.pdf', file: 'Breltz_Returns_Review.pdf' }
      ]
    },
    neofin: {
      title: 'NeoFin: loan disbursal conversion',
      docs: [{ label: 'Solution document', src: 'docs/NeoFin_Solution.pdf', file: 'NeoFin_Solution.pdf' }]
    }
  };

  var V = $('#viewer'), vScroll = $('#vScroll'), vPages = $('#vPages'), vStatus = $('#vStatus'), vPager = $('#vPager');
  var vTabs = $('#vTabs'), vTitle = $('#vTitle'), vMeta = $('#vMeta'), vDl = $('#vDownload'), vClose = $('#vClose');
  var pdfjs = null, current = null, pdfDoc = null, loadToken = 0, pageEls = [], pageObs = null, lastFocus = null, curPage = 1;

  function loadLib() {
    if (pdfjs) return Promise.resolve(pdfjs);
    var base = new URL('vendor/pdfjs/', document.baseURI).href;
    return import(base + 'pdf.min.mjs').then(function (m) {
      m.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
      pdfjs = m; return m;
    });
  }

  function setStatus(msg) {
    if (!msg) { vStatus.style.display = 'none'; return; }
    vStatus.style.display = 'flex'; vStatus.innerHTML = '<div class="sp"></div>' + msg;
  }

  function fitWidth() { return Math.max(260, Math.min(1000, vScroll.clientWidth - (window.innerWidth < 720 ? 16 : 32))); }

  function renderPage(el) {
    if (el._busy || el._done) return;
    el._busy = true; el.classList.add('loading');
    var token = loadToken, w = fitWidth();
    pdfDoc.getPage(el._n).then(function (page) {
      if (token !== loadToken) return;
      var vp1 = page.getViewport({ scale: 1 }), scale = w / vp1.width, d = Math.min(window.devicePixelRatio || 1, 2);
      var vp = page.getViewport({ scale: scale * d });
      var cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
      return page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function () {
        if (token !== loadToken) return;
        el.innerHTML = ''; el.appendChild(cv); el.classList.remove('loading'); el._done = true; el._busy = false;
      });
    }).catch(function () { el._busy = false; el.classList.remove('loading'); });
  }

  function layoutPages() {
    var w = fitWidth();
    pageEls.forEach(function (el) {
      el.style.width = w + 'px'; el.style.height = Math.round(w * el._ratio) + 'px';
      if (el._done) { el._done = false; el.innerHTML = ''; }
      el._busy = false;
    });
    pageEls.forEach(function (el) { pageObs.unobserve(el); pageObs.observe(el); });
  }

  function updatePager() {
    if (!pageEls.length) return;
    var mid = vScroll.scrollTop + vScroll.clientHeight * .4, n = 1;
    for (var i = 0; i < pageEls.length; i++) { if (pageEls[i].offsetTop <= mid) n = i + 1; else break; }
    if (vScroll.scrollTop + vScroll.clientHeight >= vScroll.scrollHeight - 6) n = pageEls.length;
    curPage = n; vPager.textContent = n + ' / ' + pageEls.length; vPager.hidden = pageEls.length < 2;
  }

  function showFallback(d) {
    setStatus('');
    vPages.innerHTML = '';
    var f = document.createElement('div'); f.className = 'v-fallback';
    f.innerHTML = '<iframe src="' + d.src + '" title="' + d.label + '"></iframe><p>Can’t see the document? <a href="' + d.src + '" target="_blank" rel="noopener">Open it in a new tab</a></p>';
    vScroll.appendChild(f); vPager.hidden = true;
  }

  function openDoc(set, idx) {
    var d = DOCS[set].docs[idx], token = ++loadToken;
    current = { set: set, idx: idx };
    vTitle.textContent = DOCS[set].title;
    vMeta.textContent = d.label;
    vDl.href = d.src; vDl.setAttribute('download', d.file);
    $$('.v-tab', vTabs).forEach(function (t, i) { t.setAttribute('aria-selected', i === idx ? 'true' : 'false'); });
    var old = $('.v-fallback', vScroll); if (old) old.remove();
    vPages.innerHTML = ''; pageEls = []; vScroll.scrollTop = 0; vPager.hidden = true; setStatus('Loading document');
    if (pageObs) pageObs.disconnect();
    pageObs = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) renderPage(e.target); });
    }, { root: vScroll, rootMargin: '900px 0px' });

    loadLib().then(function (lib) {
      return lib.getDocument({ url: d.src }).promise;
    }).then(function (doc) {
      if (token !== loadToken) return;
      pdfDoc = doc;
      var ps = []; for (var i = 1; i <= doc.numPages; i++) ps.push(doc.getPage(i));
      return Promise.all(ps).then(function (pages) {
        if (token !== loadToken) return;
        var w = fitWidth();
        pages.forEach(function (pg, i) {
          var vp = pg.getViewport({ scale: 1 }), el = document.createElement('div');
          el.className = 'v-page loading'; el._n = i + 1; el._ratio = vp.height / vp.width;
          el.style.width = w + 'px'; el.style.height = Math.round(w * el._ratio) + 'px';
          vPages.appendChild(el); pageEls.push(el); pageObs.observe(el);
        });
        setStatus(''); updatePager();
      });
    }).catch(function () { if (token === loadToken) showFallback(d); });
  }

  function buildTabs(set) {
    vTabs.innerHTML = '';
    var docs = DOCS[set].docs;
    if (docs.length < 2) { vTabs.hidden = true; return; }
    vTabs.hidden = false;
    docs.forEach(function (d, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'v-tab'; b.setAttribute('role', 'tab'); b.textContent = d.label;
      b.addEventListener('click', function () { if (!(current && current.set === set && current.idx === i)) openDoc(set, i); });
      vTabs.appendChild(b);
    });
  }

  function openViewer(set) {
    lastFocus = document.activeElement;
    buildTabs(set);
    V.classList.add('open'); V.setAttribute('aria-hidden', 'false'); document.body.classList.add('locked');
    openDoc(set, 0);
    vClose.focus();
  }
  function closeViewer() {
    V.classList.remove('open'); V.setAttribute('aria-hidden', 'true'); document.body.classList.remove('locked');
    loadToken++; if (pageObs) pageObs.disconnect();
    vPages.innerHTML = ''; pageEls = []; var f = $('.v-fallback', vScroll); if (f) f.remove();
    if (pdfDoc) { try { pdfDoc.destroy(); } catch (e) {} pdfDoc = null; }
    current = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  $$('[data-viewer]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); openViewer(a.getAttribute('data-viewer')); });
  });
  vClose.addEventListener('click', closeViewer);
  V.addEventListener('click', function (e) { if (e.target === V) closeViewer(); });
  vScroll.addEventListener('scroll', function () { requestAnimationFrame(updatePager); }, { passive: true });
  document.addEventListener('keydown', function (e) {
    if (!V.classList.contains('open')) return;
    if (e.key === 'Escape') { closeViewer(); return; }
    if (e.key === 'Tab') {
      var f = $$('button,a[href]', V).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var rz; window.addEventListener('resize', function () {
    if (!V.classList.contains('open') || !pageEls.length) return;
    clearTimeout(rz); rz = setTimeout(layoutPages, 200);
  });
})();
