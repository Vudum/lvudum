<?php
/**
 * Records one page view. assets/site.js calls this only after a visitor has kept the
 * page in view for 5 seconds AND moved, tapped, scrolled or typed, which most bots never do.
 * Country, city and network name come from ipwho.is (free, 1,000 lookups a day).
 */

declare(strict_types=1);
require __DIR__ . '/stats-db.php';
ini_set('display_errors', '0');
header('Cache-Control: no-store');

function done(int $code): void { http_response_code($code); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { done(405); }

// Only this site's own pages may report a visit.
$origin = (string)parse_url($_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? ''), PHP_URL_HOST);
$self   = (string)parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST);
if ($origin === '' || strcasecmp($origin, $self) !== 0) { done(403); }

$ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
if ($ua === '' || preg_match('/bot\b|bot[\/_-]|crawl|spider|slurp|headless|phantom|selenium|puppeteer|playwright|lighthouse|pagespeed|preview|facebookexternalhit|curl|wget|python|java\/|go-http|okhttp|axios|node-fetch|scrapy|monitor|uptime/i', $ua)) {
    done(204);
}

$in   = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
$str  = fn(string $k): string => is_array($in) && is_string($in[$k] ?? null) ? $in[$k] : '';
$id   = $str('id');
$who  = $str('visitor');
$page = $str('page');
$secs = is_array($in) && is_numeric($in['seconds'] ?? null) ? (int)min((float)$in['seconds'], 3600) : 0;
if (!preg_match('/^[a-f0-9]{32}$/', $id) || !preg_match('/^[a-f0-9]{32}$/', $who) || $secs < 5
    || !in_array($page, ['index', 'projects', 'experience', 'education', 'contact'], true)) {
    done(400);
}
$source = strtolower($str('source'));
if (!preg_match('/^[a-z0-9.-]{1,100}$/', $source)) { $source = ''; }
$tag = trim(substr((string)preg_replace('/[^A-Za-z0-9 _.-]/', '', $str('tag')), 0, 60));
$device = preg_match('/ipad|tablet/i', $ua) ? 'Tablet' : (preg_match('/mobi|iphone|android/i', $ua) ? 'Phone' : 'Computer');

try {
    $db  = stats_db();
    $ip  = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $net = stats_net($db, $ip);
    $now = time();

    // Same page view reporting again: only its reading time changes.
    $q = $db->prepare('UPDATE views SET seconds = MAX(seconds, ?) WHERE id = ? AND visitor = ?');
    $q->execute([$secs, $id, $who]);
    if ($q->rowCount() === 0) {
        $q = $db->prepare('SELECT COUNT(*) FROM views WHERE net = ? AND ts > ?');
        $q->execute([$net, $now - 3600]);
        if ((int)$q->fetchColumn() >= 100) { done(429); }
        $q = $db->prepare('INSERT OR IGNORE INTO views VALUES (?,?,?,?,?,?,?,?,?)');
        $q->execute([$id, $who, $now, $page, $secs, $source, $tag, $device, $net]);
    }

    // Look the network up once, then refresh it monthly.
    $q = $db->prepare('SELECT ts FROM nets WHERE net = ?');
    $q->execute([$net]);
    $seen = (int)$q->fetchColumn();
    if ($seen < $now - 30 * 86400
        && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
        $ch = curl_init('https://ipwho.is/' . rawurlencode($ip));
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 5]);
        $g = json_decode((string)curl_exec($ch), true);
        if (is_array($g) && ($g['success'] ?? false) === true) {
            $q = $db->prepare('REPLACE INTO nets VALUES (?,?,?,?,?,?,?)');
            $q->execute([$net, $now, (string)($g['country_code'] ?? ''), (string)($g['country'] ?? ''),
                (string)($g['region'] ?? ''), (string)($g['city'] ?? ''),
                (string)(($g['connection']['org'] ?? '') ?: ($g['connection']['isp'] ?? ''))]);
        } else {
            error_log('lvudum stats: location lookup failed');
        }
    }

    if (random_int(1, 100) === 1) {
        $old = $now - STATS_KEEP_DAYS * 86400;
        $db->exec("DELETE FROM views WHERE ts < $old");
        $db->exec('DELETE FROM nets WHERE net NOT IN (SELECT net FROM views)');
    }
} catch (Throwable $e) {
    error_log('lvudum stats: ' . $e->getMessage());
    done(503);
}
done(204);
