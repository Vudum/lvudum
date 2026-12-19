<?php
/** Private visitor report. Password: 'stats_password' in config.php. */

declare(strict_types=1);
require __DIR__ . '/stats-db.php';
ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

$local    = stats_is_local();
$password = (string)(stats_config()['stats_password'] ?? '');
$error    = '';
$db       = null;
try {
    $db = stats_db();
} catch (Throwable $e) {
    error_log('lvudum stats: ' . $e->getMessage());
    $error = 'Visits cannot be saved on this server. In cPanel > Select PHP Version > Extensions, turn on pdo_sqlite.';
}

session_name('lvstats');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Strict', 'secure' => !$local, 'path' => '/api/']);
session_start();
// Tied to the password, so changing it signs everyone out.
$key = hash('sha256', 'lvstats' . $password);
$in  = $local || ($password !== '' && hash_equals($key, (string)($_SESSION['key'] ?? '')));

if (!$in && $db && $password !== '' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $net = stats_net($db, (string)($_SERVER['REMOTE_ADDR'] ?? ''));
    $db->exec('DELETE FROM logins WHERE ts < ' . (time() - 3600));
    $q = $db->prepare('SELECT COUNT(*) FROM logins WHERE net = ?');
    $q->execute([$net]);
    if ((int)$q->fetchColumn() >= 8) {
        $error = 'Too many tries. Please wait an hour.';
    } elseif (is_string($_POST['password'] ?? null) && hash_equals($password, $_POST['password'])) {
        session_regenerate_id(true);
        $_SESSION['key'] = $key;
        header('Location: stats.php');
        exit;
    } else {
        $db->prepare('INSERT INTO logins VALUES (?,?)')->execute([$net, time()]);
        $error = 'That password is not right.';
    }
}

function flag(string $cc): string {
    if (!preg_match('/^[A-Z]{2}$/', $cc)) { return '🌐'; }
    return mb_chr(0x1F1E6 + ord($cc[0]) - 65) . mb_chr(0x1F1E6 + ord($cc[1]) - 65);
}
function source_name(string $host): string {
    if ($host === '') { return 'Direct or unknown'; }
    foreach (['linkedin' => 'LinkedIn', 'lnkd.in' => 'LinkedIn', 'google' => 'Google', 'bing.' => 'Bing',
              'github' => 'GitHub', 'indeed' => 'Indeed', 'greenhouse' => 'Greenhouse', 'lever.co' => 'Lever',
              'workday' => 'Workday'] as $k => $name) {
        if (str_contains($host, $k)) { return $name; }
    }
    return $host;
}
function duration(int $s): string { return $s < 60 ? "{$s}s" : intdiv($s, 60) . 'm ' . ($s % 60) . 's'; }

$days = (int)($_GET['days'] ?? 30);
if (!in_array($days, [7, 30, 90, 365], true)) { $days = 30; }

$people = []; $bots = []; $countries = []; $sources = [];
if ($in && $db) {
    $q = $db->prepare('SELECT v.*, n.cc, n.country, n.region, n.city, n.org FROM views v
                       LEFT JOIN nets n ON n.net = v.net WHERE v.ts > ? ORDER BY v.ts');
    $q->execute([time() - $days * 86400]);
    foreach ($q as $r) {
        $kind = stats_kind((string)$r['org']);
        if ($kind === 'hosting') { $bots[$r['visitor']] = true; continue; }
        $p = $people[$r['visitor']] ?? ['seconds' => 0, 'pages' => [], 'days' => [], 'source' => '', 'tag' => ''];
        $p['last'] = (int)$r['ts'];
        $p['seconds'] += (int)$r['seconds'];
        $p['pages'][$r['page'] === 'index' ? 'Home' : ucfirst($r['page'])] = true;
        $p['days'][(new DateTime('@' . $r['ts']))->setTimezone(new DateTimeZone('America/Chicago'))->format('Y-m-d')] = true;
        if ($p['source'] === '') { $p['source'] = $r['source']; }
        if ($r['tag'] !== '') { $p['tag'] = $r['tag']; }
        $p['device'] = $r['device'];
        // Keep the most telling network seen for this person: an office beats home internet.
        if (!isset($p['kind']) || $kind === 'company' || $p['kind'] !== 'company') {
            foreach (['cc', 'country', 'region', 'city', 'org'] as $k) { $p[$k] = (string)$r[$k]; }
            $p['kind'] = $kind;
        }
        $people[$r['visitor']] = $p;
    }
    foreach ($people as $p) {
        $c = $p['country'] !== '' ? flag($p['cc']) . ' ' . $p['country'] : '🌐 Unknown';
        $countries[$c] = ($countries[$c] ?? 0) + 1;
        $s = $p['tag'] !== '' ? 'Your link: ' . $p['tag'] : source_name($p['source']);
        $sources[$s] = ($sources[$s] ?? 0) + 1;
    }
    arsort($countries); arsort($sources);
    uasort($people, fn($a, $b) => $b['last'] <=> $a['last']);
}
$known     = count(array_diff_key($countries, ['🌐 Unknown' => 1]));
$companies = count(array_filter($people, fn($p) => $p['kind'] === 'company'));
$returning = count(array_filter($people, fn($p) => count($p['days']) > 1));

function bars(array $rows): void {
    if (!$rows) { echo '<p class="mute">Nothing yet.</p>'; return; }
    $max = max($rows);
    foreach (array_slice($rows, 0, 12, true) as $name => $n) {
        echo '<div class="bar"><span>' . h($name) . '</span><b>' . $n . '</b><i style="width:' . round(100 * $n / $max, 1) . '%"></i></div>';
    }
    if (count($rows) > 12) { echo '<p class="mute">and ' . (count($rows) - 12) . ' more</p>'; }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Visitors · lvudum.com</title>
  <link rel="stylesheet" href="../assets/site.css?v=11">
  <style>
    main{padding:40px 0 60px}
    h1{font-size:36px;margin:0} h2{font-size:20px;margin:0 0 14px}
    .mute{color:var(--soft);font-size:14px;margin:6px 0 0}
    .top{display:flex;justify-content:space-between;align-items:end;gap:16px;flex-wrap:wrap;margin-bottom:24px}
    .period{display:flex;gap:4px}
    .period a{padding:7px 12px;border-radius:9px;font-size:14px;color:var(--soft)}
    .period a[aria-current]{background:var(--ink);color:#fff}
    .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px}
    .tiles .card{padding:20px}.tiles b{display:block;font-size:34px;line-height:1.1}.tiles span{font-size:14px;color:var(--soft)}
    .pair{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
    .bar{display:grid;grid-template-columns:1fr auto;font-size:14.5px;margin-bottom:10px}
    .bar span{overflow-wrap:anywhere}
    .bar i{grid-column:1/-1;height:6px;border-radius:0 4px 4px 0;background:var(--a1);margin-top:4px}
    .scroll{overflow-x:auto}
    table{border-collapse:collapse;width:100%;font-size:14px;min-width:860px}
    th,td{text-align:left;padding:11px 12px 11px 0;border-top:1px solid var(--line);vertical-align:top}
    th{border:0;color:var(--soft);font-weight:500}
    td small{display:block;color:var(--soft);font-size:13px}
    .hit{display:inline-block;background:#e3f3f0;color:#0b5f57;border-radius:6px;padding:1px 7px;font-size:12.5px;font-weight:600}
    .login{max-width:400px;margin:60px auto}
    .login input{width:100%;padding:12px;margin:16px 0 12px;border:1px solid var(--line-h);border-radius:10px;font:inherit}
    .err{color:#b3261e;font-size:14.5px}
    @media(max-width:760px){.tiles{grid-template-columns:1fr 1fr}.pair{grid-template-columns:1fr}}
  </style>
</head>
<body>
<main><div class="wrap">
<?php if (!$in): ?>
  <div class="card login">
    <h1>Visitors</h1>
    <?php if ($error): ?><p class="err" role="alert"><?= h($error) ?></p><?php endif ?>
    <?php if ($password === ''): ?>
      <p>Add this line to <code>public_html/api/config.php</code>, with a password of your own, then reload:</p>
      <p><code>'stats_password' =&gt; 'your-password',</code></p>
    <?php else: ?>
      <form method="post">
        <input type="password" name="password" aria-label="Password" placeholder="Password" autocomplete="current-password" required autofocus>
        <button class="btn primary">Sign in</button>
      </form>
    <?php endif ?>
  </div>
<?php else: ?>
  <div class="top">
    <div><h1>Visitors</h1><p class="mute">People who stayed at least 5 seconds and interacted with the page.<?= $local ? ' Local preview: test data from this Mac only.' : ' Your own visits from this browser are not counted.' ?></p></div>
    <nav class="period" aria-label="Period">
      <?php foreach ([7 => '7 days', 30 => '30 days', 90 => '90 days', 365 => '1 year'] as $d => $label): ?>
        <a href="?days=<?= $d ?>"<?= $d === $days ? ' aria-current="true"' : '' ?>><?= $label ?></a>
      <?php endforeach ?>
    </nav>
  </div>
  <?php if ($error): ?><p class="err" role="alert"><?= h($error) ?></p><?php endif ?>
  <div class="tiles">
    <div class="card"><b><?= count($people) ?></b><span>unique visitors</span></div>
    <div class="card"><b><?= $known ?></b><span>countries</span></div>
    <div class="card"><b><?= $companies ?></b><span>from a possible company network</span></div>
    <div class="card"><b><?= $returning ?></b><span>came back another day</span></div>
  </div>
  <div class="pair">
    <div class="card"><h2>Countries</h2><?php bars($countries) ?></div>
    <div class="card"><h2>How they found you</h2><?php bars($sources) ?></div>
  </div>
  <div class="card">
    <h2>Latest visitors</h2>
    <?php if (!$people): ?><p class="mute">No visitors in this period yet.</p><?php else: ?>
    <div class="scroll"><table>
      <thead><tr><th>Last seen (Austin)</th><th>Location</th><th>Network</th><th>Came from</th><th>Pages</th><th>Time</th><th>Days</th></tr></thead>
      <tbody>
      <?php foreach (array_slice($people, 0, 100) as $p): ?>
        <tr>
          <td><?= h((new DateTime('@' . $p['last']))->setTimezone(new DateTimeZone('America/Chicago'))->format('M j, g:i A')) ?><small><?= h($p['device']) ?></small></td>
          <td><?= flag($p['cc']) ?> <?= h($p['country'] ?: 'Unknown') ?><small><?= h(implode(', ', array_filter([$p['city'], $p['region']]))) ?></small></td>
          <td><?= h($p['org'] ?: 'Unknown') ?><small><?= ['company' => '<span class="hit">Possible company</span>', 'cloud' => 'Cloud, VPN or big tech', 'home' => 'Home or mobile internet', 'unknown' => ''][$p['kind']] ?></small></td>
          <td><?= h(source_name($p['source'])) ?><?php if ($p['tag'] !== ''): ?><small><span class="hit">Link: <?= h($p['tag']) ?></span></small><?php endif ?></td>
          <td><?= h(implode(', ', array_keys($p['pages']))) ?></td>
          <td><?= duration($p['seconds']) ?></td>
          <td><?= count($p['days']) ?></td>
        </tr>
      <?php endforeach ?>
      </tbody>
    </table></div>
    <?php endif ?>
    <p class="mute">Left out: <?= count($bots) ?> from server-hosting networks, which are almost always bots. Network labels are a best guess from the network owner's name.</p>
  </div>
  <div class="card" style="margin-top:14px">
    <h2>Know which employer looked</h2>
    <p class="mute">Use a different link in each application, for example <code>https://lvudum.com/?ref=acme</code>. When someone opens it, "acme" appears in the table.</p>
  </div>
  <?php if (!$local): ?><script>try { localStorage.setItem('lv_owner', '1'); } catch (e) {}</script><?php endif ?>
<?php endif ?>
</div></main>
</body>
</html>
