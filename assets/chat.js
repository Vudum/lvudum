/* Portfolio chat assistant.
 * Talks to /api/chat.php (Claude). If that endpoint is missing, not configured,
 * or over its limits, it answers from the built-in notes below instead, so the
 * chat always works (including when the page is opened from a plain file server).
 */
(function () {
  'use strict';

  var API = 'api/chat.php';
  var MAX_TURNS = 12;               // messages sent to the server per request
  var STORE = 'lv-chat-v1';

  var NAME = 'Lakshminarayana';
  var GREETING = "Hi! I'm " + NAME + "'s AI assistant. Ask me about experience, projects, skills, or what kind of role would be a good fit.";
  var SUGGESTIONS = [
    'What does ' + NAME + ' do today?',
    'Tell me about the AI projects',
    'What GNSS experience is there?',
    'Is ' + NAME + ' open to new roles?',
    'Which certifications?'
  ];

  // ---------- Offline answers (used when the AI endpoint is unavailable) ----------
  var KB = [
    { k: ['today', 'current', 'now', 'apple', 'osi', 'job', 'lead', 'connectivity'],
      a: NAME + " is a Lead Connectivity Engineer at OSI Engineering, working for Apple in Austin, Texas (since February 2026, after joining in April 2025 as a GNSS Engineer). The role covers leading GNSS fitness and drive testing on iOS, leading day-to-day execution and a team of OSI engineers, high-level GNSS data analysis, and automating test data validation with Python and AI (Claude)." },
    { k: ['gnss', 'gps', 'location', 'u-blox', 'ublox', 'spirent', 'novatel', 'firmware'],
      a: "GNSS is a core strength. At u-blox in Finland (2023–2024), " + NAME + " was Release Manager, Scrum Master and Test Lead for GNSS firmware, building Spirent simulator scenarios and analysing GNSS logs. Today the work continues at Apple, testing iOS location performance." },
    { k: ['ai', 'agent', 'tool', 'claude', 'llm', 'chatbot', 'rag', 'mcp', 'scrum simu', 'aiscrum'],
      a: "Highlights:\n• Scrum Simu: practise Scrum by voice with a team of Claude AI agents, with the board run as an MCP server (lvudum.com/aiscrum/)\n• A RAG chatbot that answers questions from your PDFs, Word files or web pages (github.com/Vudum/Openai_RAG_Chatbot)\n• NutriPix: calorie estimates from food photos\n• This assistant you're chatting with" },
    { k: ['project', 'built', 'build', 'portfolio', 'side', 'personal', 'vpark', 'parking', 'pipeline', 'full stack', 'agentic'],
      a: "Personal projects, most of them live:\n• Scrum Simu: an AI Scrum team you talk to (lvudum.com/aiscrum/)\n• Mission → Product: type a mission, watch a product pipeline unfold (lvudum.com/pm-pipeline/)\n• VPark: parking management with WhatsApp tickets for a real business (lvudum.com/vpark/)\n• A RAG document chatbot (on GitHub)" },
    { k: ['intel', 'triage', 'selenium', 'automation', 'python'],
      a: "At Intel, " + NAME + " automated triage and ran quality programs using Python and Selenium. That hands-on scripting continues today in personal projects (Python, PHP, JavaScript)." },
    { k: ['health', 'medical', 'ge', 'kavo', 'kerr', 'dental', 'regulat'],
      a: "At GE Healthcare and KaVo Kerr, " + NAME + " led testing across hardware and software for medical and dental products, in regulated environments covering device, mobile and cloud components." },
    { k: ['cert', 'pmp', 'psm', 'pspo', 'istqb', 'aws'],
      a: "Certifications: PMP, Professional Scrum Master (PSM), Professional Scrum Product Owner I (PSPO I), ISTQB Foundation, and AWS Certified Cloud Practitioner." },
    { k: ['educat', 'degree', 'study', 'university', 'master', 'gpa', 'portland', 'psu'],
      a: "Education:\n• M.S., Engineering & Technology Management, Portland State University (2025, GPA 4.0)\n• Graduate Certificate in Product Management, Portland State (2025)\n• M.Eng., Information Technology, Metropolia UAS, Finland (2020)\n• B.Tech., Electronics, Instrumentation & Control Engineering, Sri Venkateswara University (2006)" },
    { k: ['role', 'hire', 'hiring', 'open', 'available', 'opportunit', 'fit', 'looking'],
      a: NAME + " is open to Product, Program and Quality leadership roles, especially where hardware, firmware or regulated software meets a product that has to ship reliably. The best next step is the Contact page (lvudum.com/contact.html) or LinkedIn." },
    { k: ['product', 'pm', 'strategy', 'market'],
      a: "On the product side: a Graduate Certificate in Product Management plus coursework projects in user research, market sizing (TAM/SAM/SOM), value proposition and business model canvases, and go-to-market, applied in projects like NutriPix, PhotonIQ and the Mission → Product pipeline." },
    { k: ['scrum', 'agile', 'program', 'release', 'manage'],
      a: NAME + " has run teams as Scrum Master and Release Manager (u-blox), managed quality programs (Intel), and holds PMP, PSM and PSPO certifications: comfortable with Scrum, Kanban, risk, metrics and stakeholder communication." },
    { k: ['skill', 'tool', 'stack', 'tech', 'language'],
      a: "Skills: QA strategy and test leadership, release and program management, Scrum/Kanban, product discovery and strategy. Technical: Python, Selenium, PHP, JavaScript, data analysis, GNSS tooling (Spirent, NovAtel), and AI agents with the Claude API and MCP." },
    { k: ['hobby', 'hobbies', 'free time', 'fun', 'badminton', 'travel'],
      a: "Outside work: badminton and travelling." },
    { k: ['contact', 'email', 'reach', 'linkedin', 'talk', 'call'],
      a: "The easiest way is the Contact page (lvudum.com/contact.html), or LinkedIn: linkedin.com/in/lakshminarayana-vudum-75709288" },
    { k: ['experience', 'background', 'career', 'years', 'who', 'about', 'summary'],
      a: NAME + " has 8 years in leadership roles, running projects, programs and quality programs at GE Healthcare, KaVo Kerr, Intel and u-blox, and now works on GNSS for Apple. Today " + NAME + " also builds AI-powered tools and drives them end to end, from idea to launch." }
  ];

  function offlineAnswer(q) {
    var s = q.toLowerCase(), best = null, score = 0;
    KB.forEach(function (e) {
      var n = 0;
      e.k.forEach(function (w) { if (s.indexOf(w) !== -1) n++; });
      if (n > score) { score = n; best = e; }
    });
    if (best) return best.a;
    return "I don't have a good answer for that one. Try asking about experience, projects, skills or certifications, or send " + NAME + " a note on the Contact page (lvudum.com/contact.html).";
  }

  // ---------- DOM ----------
  // The widget's HTML is added here so every page gets the same chat.
  if (!document.getElementById('chat')) {
    document.body.insertAdjacentHTML('beforeend',
      '<button class="chat-fab" id="chatFab" data-open-chat aria-controls="chat"><span>✦</span><span class="label">Ask my AI</span></button>' +
      '<div class="chat" id="chat" role="dialog" aria-label="Chat about ' + NAME + '" hidden>' +
        '<div class="chat-head"><img src="assets/lv.jpg" alt="" />' +
          '<div><b>Ask about ' + NAME + '</b><span id="chatStatus">● AI assistant</span></div>' +
          '<button class="chat-x" id="chatClose" aria-label="Close chat">✕</button></div>' +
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
    statusEl.style.color = '#fbbf24';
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

  function open(e) {
    if (e) e.preventDefault();
    chat.hidden = false;
    fab.style.display = 'none';
    setTimeout(function () { input.focus(); }, 60);
  }
  function close() {
    chat.hidden = true;
    fab.style.display = '';
    fab.focus();
  }

  document.querySelectorAll('[data-open-chat]').forEach(function (el) { el.addEventListener('click', open); });
  document.getElementById('chatClose').addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !chat.hidden) close(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });

  // Opening the page from disk (file://) has no PHP: go straight to quick answers.
  if (location.protocol === 'file:') setOffline();
  renderAll();
})();
