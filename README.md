# lvudum.com

Portfolio of Lakshminarayana Vudum, with an AI assistant that answers visitors' questions.

- `index.html`, `projects.html`, `experience.html`, `education.html`, `contact.html`: the pages (plain HTML, no build step)
- `assets/site.css`, `assets/site.js`: shared styles and page behaviour
- `assets/chat.js`: chat widget. Uses the AI when `api/chat.php` works, otherwise built-in quick answers
- `api/chat.php`: calls the Claude API; key in `api/config.php` (not in Git), rate-limited
- `api/profile.php`: the facts the assistant may use. **Edit this when your experience changes.**
- `api/visit.php`, `api/stats.php`, `api/stats-db.php`: visitor count and its private report (see below)

## Visitors

Open https://lvudum.com/api/stats.php and sign in with `stats_password` from `public_html/api/config.php`.
Signing in also stops that browser's own visits from being counted, so do it once on each of your devices.
Use links such as `https://lvudum.com/?ref=acme` in applications to see which one was opened.
Visits are kept for 13 months in `lvudum-stats/` in the cPanel home folder, outside public_html.

## Deploy on cPanel (first time)

1. cPanel > **Git Version Control** > Create. Clone URL `https://github.com/Vudum/lvudum.git`,
   Repository Path `repositories/lvudum` (not public_html, which already has your other apps).
2. Open the repo > **Pull or Deploy** > **Deploy HEAD Commit**. `.cpanel.yml` copies the five pages, `assets/`
   and `api/` into `public_html`, leaving aiscrum, vpark, nirnaya, pm-pipeline and lab untouched.
3. Turn on the AI (optional; without it the chat uses quick answers):
   cPanel > File Manager > `public_html/api/` > copy `config.sample.php` to `config.php`,
   then paste your Anthropic API key (from platform.claude.com > API keys).
   Tip: set a monthly spend limit in the Claude Console too.

## Update later

Commit and push from your Mac, then in cPanel > Git Version Control > **Update from Remote** and **Deploy HEAD Commit**.

## Test on your Mac

```
php -S localhost:8000
```
Open http://localhost:8000. Without `api/config.php` the chat runs in quick-answers mode.
