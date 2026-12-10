/* Portfolio chat assistant.
 * Talks to /api/chat.php (Claude). If that endpoint is missing, not configured,
 * or over its limits, it answers from the built-in notes below instead, so the
 * chat always works (including when the page is opened from a plain file server).
 */
(function () {
  'use strict';

  var API = 'api/chat.php';
  var MAX_TURNS = 12;               // messages sent to the server per request
  var STORE = 'lv-chat-v5';

  var NAME = 'Lakshmi';
  var GREETING = "Hi, I'm Lakshmi 👋 Well, an AI version of me, trained on my CV. Do you have any questions about my experience, certifications, projects, or anything else?";
  var SUGGESTIONS = [
    'What leadership experience do you have?',
    'What do you do today?',
    'Which degrees and certifications do you have?',
    'Tell me about your AI projects',
    'Are you open to new roles?'
  ];

  // ---------- Offline answers (used when the AI endpoint is unavailable). Written as Lakshmi. ----------
  var KB = [
    { k: ['today', 'current', 'now', 'apple', 'osi', 'job', 'lead', 'connectivity'],
      a: "I'm a Lead Connectivity Engineer at OSI Engineering, working for Apple in Austin, Texas (since April 2025):\n• I lead the GNSS validation program on iOS, leading 20 direct and indirect team members and collaborating with Apple's DRIs\n• I built Python + Claude automation for test data validation and setup verification" },
    { k: ['leadership', 'leader', 'leading', 'team', 'manage people', 'independen', 'strength'],
      a: "I have 8 years in leadership roles, mostly running programs:\n• Apple (via OSI): I lead 20 direct and indirect team members in validation\n• u-blox: I led GNSS firmware releases with 25 direct and indirect team members\n• Intel: I led a driver triage and quality program with 50 direct and indirect team members, with metrics and dashboards\nI'm PMP, PSM and PSPO certified." },
    { k: ['gnss', 'gps', 'location', 'u-blox', 'ublox', 'spirent', 'novatel', 'firmware'],
      a: "GNSS is one of my core strengths. At u-blox in Finland (2023–2024) I led GNSS firmware releases with 25 direct and indirect team members, building Spirent simulator scenarios and analysing GNSS logs. Today I continue that work for Apple, leading GNSS fitness and drive testing on iOS." },
    { k: ['ai', 'agent', 'tool', 'claude', 'llm', 'chatbot', 'rag', 'mcp', 'scrum simu', 'aiscrum'],
      a: "Some AI tools I've built:\n• Scrum Simu: practise Scrum by voice with a team of Claude AI agents, with the board run as an MCP server (lvudum.com/aiscrum/)\n• A RAG chatbot that answers questions from your PDFs, Word files or web pages (github.com/Vudum/Openai_RAG_Chatbot)\n• NutriPix: calorie estimates from food photos\n• This assistant you're chatting with" },
    { k: ['project', 'built', 'build', 'portfolio', 'side', 'personal', 'vpark', 'parking', 'pipeline', 'full stack', 'agentic'],
      a: "My personal projects, most of them live:\n• Scrum Simu: an AI Scrum team you talk to (lvudum.com/aiscrum/)\n• VPark: a full-stack parking app running a real business (lvudum.com/vpark/)\n• Mission → Product: type a mission, watch a product pipeline unfold (lvudum.com/pm-pipeline/)\n• A RAG document chatbot (on GitHub)" },
    { k: ['intel', 'triage', 'selenium', 'automation', 'python'],
      a: "At Intel (August 2018 – March 2023) I was Defect Manager, then Quality Program Manager leading a driver triage and quality program with 50 direct and indirect team members, with dashboards and Python/Selenium automation. I still script hands-on today, in Python, PHP and JavaScript." },
    { k: ['health', 'medical', 'ge', 'kavo', 'kerr', 'dental', 'regulat'],
      a: "At GE Healthcare and KaVo Kerr I led testing across hardware and software for medical and dental products, in regulated environments covering device, mobile and cloud components." },
    { k: ['cert', 'pmp', 'psm', 'pspo', 'istqb', 'aws'],
      a: "I hold five certifications: PMP (Project Management Professional), Professional Scrum Master (PSM), Professional Scrum Product Owner I (PSPO I), ISTQB Foundation, and AWS Certified Cloud Practitioner. I also have two master's degrees: an M.S. in Engineering & Technology Management (GPA 4.0) and an M.Eng. in Information Technology." },
    { k: ['educat', 'degree', 'degrees', 'study', 'university', 'master', 'gpa', 'portland', 'psu', 'qualif'],
      a: "I have two master's degrees, plus product management training:\n• M.S., Engineering & Technology Management, Portland State University (2025, GPA 4.0)\n• Graduate Certificate in Product Management, Portland State (2025)\n• M.Eng., Information Technology, Metropolia UAS, Finland (2020)\n• B.Tech., Electronics, Instrumentation & Control Engineering, Sri Venkateswara University (2006)\nCertifications: PMP, PSM, PSPO I, ISTQB Foundation, AWS Cloud Practitioner." },
    { k: ['role', 'hire', 'hiring', 'open', 'available', 'opportunit', 'fit', 'looking'],
      a: "Yes, I'm open to Program, Product and Project management roles, especially on AI products or where hardware and firmware meet a product that has to ship reliably. The best next step is to reach me on the Contact page (lvudum.com/contact.html) or LinkedIn." },
    { k: ['product', 'pm', 'strategy', 'market'],
      a: "On the product side, I have a Graduate Certificate in Product Management and did projects in user research, market sizing (TAM/SAM/SOM), value proposition and business model canvases, and go-to-market, for example NutriPix, PhotonIQ and my Mission → Product pipeline." },
    { k: ['scrum', 'agile', 'program', 'release', 'manage'],
      a: "I've led releases with 25 direct and indirect team members (u-blox) and a triage and quality program with 50 direct and indirect team members (Intel), and I hold PMP, PSM and PSPO certifications. I'm comfortable with Scrum, Kanban, risk, metrics and stakeholder communication." },
    { k: ['skill', 'tool', 'stack', 'tech', 'language'],
      a: "My skills: QA strategy and test leadership, release and program management, Scrum/Kanban, product discovery and strategy. Technically: Python, Selenium, PHP, JavaScript, data analysis, GNSS tooling (Spirent, NovAtel), and AI agents with the Claude API and MCP." },
    { k: ['hobby', 'hobbies', 'free time', 'fun', 'badminton', 'travel'],
      a: "I keep this chat to my professional background. Ask me about my experience, projects or certifications." },
    { k: ['contact', 'email', 'reach', 'linkedin', 'talk', 'call'],
      a: "The easiest way to reach me is the Contact page (lvudum.com/contact.html), or LinkedIn: linkedin.com/in/lakshminarayana-vudum-75709288" },
    { k: ['experience', 'background', 'career', 'years', 'who', 'about', 'summary'],
      a: "I'm a program and product leader with 8 years in leadership roles: releases with 25 direct and indirect team members at u-blox, a quality program with 50 direct and indirect team members at Intel, and now validation with 20 direct and indirect team members for Apple (via OSI). I'm PMP-certified with two master's degrees, and I ship my own AI products end to end." }
  ];

  function offlineAnswer(q) {
    var s = q.toLowerCase(), best = null, score = 0;
    KB.forEach(function (e) {
      var n = 0;
      e.k.forEach(function (w) { if (s.indexOf(w) !== -1) n++; });
      if (n > score) { score = n; best = e; }
    });
    if (best) return best.a;
    return "I don't have a good answer for that one. Ask me about my leadership experience, my current role, my degrees and certifications, or my projects, or send me a note on the Contact page (lvudum.com/contact.html).";
  }

  // ---------- DOM ----------
  // The widget's HTML is added here so every page gets the same chat.
  if (!document.getElementById('chat')) {
    document.body.insertAdjacentHTML('beforeend',
      '<button class="chat-fab" id="chatFab" data-open-chat aria-controls="chat"><span>✦</span><span class="label">Ask about Lakshmi</span></button>' +
      '<div class="chat" id="chat" role="dialog" aria-label="Chat about ' + NAME + '" hidden>' +
        '<div class="chat-head"><img src="assets/lv.jpg" alt="" />' +
          '<div><b>Ask about ' + NAME + '</b><span id="chatStatus">● AI assistant</span></div>' +
          '<button class="chat-x" id="chatMin" aria-label="Minimise chat" title="Minimise">–</button>' +
          '<button class="chat-x" id="chatClose" aria-label="Close chat" title="Close">✕</button></div>' +
        '<div class="msgs" id="msgs" aria-live="polite"></div>' +
        '<div class="suggest" id="suggest"></div>' +
        '<form class="chat-form" id="chatForm">' +
          '<input id="chatInput" type="text" maxlength="500" placeholder="Ask about experience, projects, skills…" autocomplete="off" aria-label="Your question" />' +
          '<button type="submit" id="chatSend" aria-label="Send">↑</button></form>' +
        '<div class="chat-note">AI can make mistakes. For anything important, use the contact page.</div>' +
      '</div>');
  }
  var chat = document.getElementById('chat');
  var fab = document.getElementById('chatFab');
  var msgsEl = document.getElementById('msgs');
  var form = document.getElementById('chatForm');
  var input = document.getElementById('chatInput');
  var send = document.getElementById('chatSend');
  var suggestEl = document.getElementById('suggest');
  var statusEl = document.getElementById('chatStatus');

  var history = [];
  var offline = false;
  var busy = false;

  try { history = JSON.parse(sessionStorage.getItem(STORE) || '[]'); } catch (e) { history = []; }

  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(history.slice(-40))); } catch (e) {} }

  function esc(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function format(text) {
    var h = esc(text);
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/\b((?:https?:\/\/)?(?:lvudum\.com|github\.com|(?:www\.)?linkedin\.com)[^\s<)]*[^\s<).,])/g, function (m) {
      var url = /^https?:/.test(m) ? m : 'https://' + m;
      return '<a href="' + url + '" target="_blank" rel="noopener">' + m + '</a>';
    });
    return h;
  }

  function bubble(role, text) {
    var d = document.createElement('div');
    d.className = 'msg ' + (role === 'user' ? 'me' : 'bot');
    d.innerHTML = format(text);
    msgsEl.appendChild(d);
    msgsEl.scrollTop = msgsEl.scrollHeight;
    return d;
  }

  function renderSuggestions() {
    suggestEl.innerHTML = '';
    var asked = history.filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.content; });
    SUGGESTIONS.filter(function (s) { return asked.indexOf(s) === -1; }).slice(0, 3).forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = s;
      b.addEventListener('click', function () { ask(s); });
      suggestEl.appendChild(b);
    });
  }

  function setOffline() {
    offline = true;
    statusEl.textContent = '● Quick answers mode';
    statusEl.style.color = '#b45309';
  }

  function renderAll() {
    msgsEl.innerHTML = '';
    bubble('assistant', GREETING);
    history.forEach(function (m) { bubble(m.role, m.content); });
    renderSuggestions();
  }

  async function ask(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    busy = true; send.disabled = true; input.value = '';
    history.push({ role: 'user', content: text });
    bubble('user', text);
    suggestEl.innerHTML = '';

    var typing = bubble('assistant', '');
    typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';

    var reply = null;
    if (!offline) {
      try {
        var res = await fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: history.slice(-MAX_TURNS) })
        });
        var data = await res.json().catch(function () { return null; });
        if (res.ok && data && data.reply) {
          reply = data.reply;
        } else if (data && data.error && res.status === 429) {
          reply = data.error;            // rate limit message from the server
        } else {
          setOffline();
        }
      } catch (e) {
        setOffline();
      }
    }
    if (reply === null) {
      await new Promise(function (r) { setTimeout(r, 450); });
      reply = offlineAnswer(text);
    }

    typing.remove();
    history.push({ role: 'assistant', content: reply });
    bubble('assistant', reply);
    save();
    renderSuggestions();
    busy = false; send.disabled = false;
    input.focus();
  }

  // ---------- Open, minimise, close ----------
  var minBtn = document.getElementById('chatMin');

  function setMin(on) {
    chat.classList.toggle('min', on);
    minBtn.textContent = on ? '▲' : '–';
    minBtn.setAttribute('aria-label', on ? 'Expand chat' : 'Minimise chat');
    minBtn.title = on ? 'Expand' : 'Minimise';
    if (!on) setTimeout(function () { input.focus(); msgsEl.scrollTop = msgsEl.scrollHeight; }, 60);
  }
  function open(e) {
    if (e) e.preventDefault();
    chat.hidden = false;
    setMin(false);
    fab.style.display = 'none';
  }
  function close() {
    chat.hidden = true;
    chat.classList.remove('min');
    fab.style.display = '';
    fab.focus();
  }

  document.querySelectorAll('[data-open-chat]').forEach(function (el) { el.addEventListener('click', open); });
  document.getElementById('chatClose').addEventListener('click', close);
  minBtn.addEventListener('click', function () { setMin(!chat.classList.contains('min')); });
  // Clicking the slim bar of a minimised chat opens it again.
  chat.querySelector('.chat-head').addEventListener('click', function (e) {
    if (chat.classList.contains('min') && !e.target.closest('button')) setMin(false);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !chat.hidden) close(); });

  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });

  // Opening the page from disk (file://) has no PHP: go straight to quick answers.
  if (location.protocol === 'file:') setOffline();
  renderAll();
})();
