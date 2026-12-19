/* lvudum.com — shared page behaviour: menu, reveal, project filter, contact form, visitor count */
(function () {
  'use strict';

  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  // Header border once the page scrolls
  var hdr = document.getElementById('hdr');
  if (hdr) {
    var onScroll = function () { hdr.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  // Mobile menu
  var btn = document.getElementById('menuBtn'), menu = document.getElementById('mobileMenu');
  if (btn && menu) {
    btn.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? '✕' : '☰';
    });
  }

  // Fade sections in as they scroll into view
  var els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: .1, rootMargin: '0px 0px -30px 0px' });
    els.forEach(function (el) { io.observe(el); });
  } else { els.forEach(function (el) { el.classList.add('in'); }); }

  // Project filter (projects page). Also honours projects.html#academic etc.
  var tabs = document.querySelectorAll('.tab'), projs = document.querySelectorAll('.proj');
  function filter(f) {
    tabs.forEach(function (x) { x.setAttribute('aria-selected', String(x.dataset.filter === f)); });
    projs.forEach(function (p) {
      p.hidden = !(f === 'all' || (' ' + p.dataset.type + ' ').indexOf(' ' + f + ' ') > -1);
      if (!p.hidden) p.classList.add('in');
    });
  }
  if (tabs.length) {
    tabs.forEach(function (t) { t.addEventListener('click', function () { filter(t.dataset.filter); }); });
    // AI projects show first; projects.html#personal, #academic or #all opens another tab.
    var h = location.hash.slice(1);
    filter(['personal', 'academic', 'all'].indexOf(h) > -1 ? h : 'ai');
  }

  // Contact form (Web3Forms) with inline messages
  var form = document.getElementById('contactForm'), msg = document.getElementById('formMsg');
  if (form && msg) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      msg.className = 'form-msg'; msg.textContent = '';
      var bad = [];
      ['firstName', 'email', 'message'].forEach(function (n) {
        var el = form.elements[n], v = el.value.trim();
        var ok = v && (n !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
        el.classList.toggle('invalid', !ok);
        if (!ok) bad.push(el);
      });
      if (bad.length) { msg.className = 'form-msg err'; msg.textContent = 'Please add your first name, a valid email and a message.'; bad[0].focus(); return; }
      var sbtn = form.querySelector('button[type=submit]'), orig = sbtn.textContent;
      sbtn.disabled = true; sbtn.textContent = 'Sending…';
      try {
        var res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
        var data = await res.json().catch(function () { return null; });
        if (res.ok && data && data.success) { form.reset(); msg.className = 'form-msg ok'; msg.textContent = '✓ Thanks! Your message is on its way.'; }
        else { msg.className = 'form-msg err'; msg.textContent = (data && data.message) || 'Sorry, the message could not be sent. Please try again.'; }
      } catch (err) { msg.className = 'form-msg err'; msg.textContent = 'Network error. Please try again.'; }
      finally { sbtn.disabled = false; sbtn.textContent = orig; }
    });
  }

  // Visitor count (api/visit.php, report at api/stats.php). A view is sent only after 5 seconds
  // in view plus a real movement, tap, scroll or key press, so bots and bounces are left out.
  (function () {
    var visitor, source = '', tag = '';
    function newId() {
      return Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }
    try {
      if (navigator.webdriver || localStorage.getItem('lv_owner')) return;   // automation, or the site owner
      visitor = localStorage.getItem('lv_visitor');
      if (!visitor) { visitor = newId(); localStorage.setItem('lv_visitor', visitor); }
      // Remember how this visit started while they move between pages.
      var q = new URLSearchParams(location.search);
      tag = q.get('ref') || q.get('utm_source') || sessionStorage.getItem('lv_tag') || '';
      if (document.referrer) {
        var host = new URL(document.referrer).hostname;
        if (host !== location.hostname) source = host;
      }
      source = source || sessionStorage.getItem('lv_source') || '';
      sessionStorage.setItem('lv_tag', tag); sessionStorage.setItem('lv_source', source);
    } catch (e) { return; }   // storage blocked: don't guess

    var page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
    var id = newId(), seconds = 0, active = false, sent = 0;
    function send() {
      if (!active || seconds < 5 || seconds === sent) return;
      sent = seconds;
      navigator.sendBeacon('/api/visit.php', JSON.stringify({ id: id, visitor: visitor, page: page, seconds: seconds, source: source, tag: tag }));
    }
    ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(function (t) {
      window.addEventListener(t, function (e) { if (e.isTrusted) active = true; }, { passive: true });
    });
    setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      seconds++;
      if (!sent) send();
    }, 1000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send(); });
    window.addEventListener('pagehide', send);
  })();
})();
