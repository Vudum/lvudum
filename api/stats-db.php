<?php
/**
 * Visitor statistics: storage and helpers shared by visit.php and stats.php.
 * Data lives in one SQLite file OUTSIDE public_html. Raw IP addresses are never stored.
 */

declare(strict_types=1);

const STATS_KEEP_DAYS = 395;   // older visits are deleted

function stats_config(): array {
    $f = __DIR__ . '/config.php';
    $c = is_file($f) ? require $f : [];
    return is_array($c) ? $c : [];
}

/** True only under "php -S" on your Mac, never on the live server. */
function stats_is_local(): bool {
    return PHP_SAPI === 'cli-server';
}

function stats_db(): PDO {
    $dir = (string)(stats_config()['stats_dir'] ?? '');
    if ($dir === '') {
        $dir = stats_is_local() ? sys_get_temp_dir() . '/lvudum-stats' : dirname(__DIR__, 2) . '/lvudum-stats';
    }
    if (!is_dir($dir)) { @mkdir($dir, 0700, true); }
    $db = new PDO("sqlite:$dir/visits.sqlite", null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)');
    $db->exec('CREATE TABLE IF NOT EXISTS views (
        id TEXT PRIMARY KEY, visitor TEXT, ts INTEGER, page TEXT, seconds INTEGER,
        source TEXT, tag TEXT, device TEXT, net TEXT)');
    $db->exec('CREATE INDEX IF NOT EXISTS views_ts ON views (ts)');
    $db->exec('CREATE TABLE IF NOT EXISTS nets (
        net TEXT PRIMARY KEY, ts INTEGER, cc TEXT, country TEXT, region TEXT, city TEXT, org TEXT)');
    $db->exec('CREATE TABLE IF NOT EXISTS logins (net TEXT, ts INTEGER)');
    $q = $db->prepare("INSERT OR IGNORE INTO meta VALUES ('secret', ?)");
    $q->execute([bin2hex(random_bytes(32))]);
    return $db;
}

/** One-way keyed code for an IP address, so the address itself is never saved. */
function stats_net(PDO $db, string $ip): string {
    $secret = (string)$db->query("SELECT v FROM meta WHERE k = 'secret'")->fetchColumn();
    return hash_hmac('sha256', $ip, $secret);
}

/**
 * What kind of network a visit came from, judged by its owner's name (a best guess):
 *   hosting = server companies, almost always bots, so not counted
 *   cloud   = Google, Amazon, Microsoft...: their staff, a company VPN, or a bot
 *   home    = home or mobile internet
 *   company = anything else: an employer, university or other organisation
 */
function stats_kind(string $org): string {
    if ($org === '') { return 'unknown'; }
    if (preg_match('/digital ?ocean|ovh|hetzner|linode|akamai connected|vultr|choopa|constant company|contabo|leaseweb|scaleway|online s\.?a\.?s|m247|datacamp|hostinger|godaddy|namecheap|ionos|hostwinds|colocrossing|quadranet|psychz|kamatera|upcloud|alibaba|aliyun|tencent|huawei cloud|censys|shodan|palo alto networks|driftnet|\bhosting\b|\bvps\b|dedicated server|data ?cent(er|re)/i', $org)) {
        return 'hosting';
    }
    if (preg_match('/amazon|google|microsoft|oracle|cloudflare|zscaler|netskope|fastly|\bcloud\b/i', $org)) {
        return 'cloud';
    }
    if (preg_match('/comcast|charter|spectrum|at&t|\batt\b|verizon|t-mobile|sprint|\bcox\b|centurylink|lumen|frontier|optimum|altice|cablevision|mediacom|windstream|suddenlink|astound|grande comm|google fiber|starlink|space ?x|hughes|viasat|xfinity|rogers|\bbell\b|telus|shaw|videotron|vodafone|orange|telefonica|o2|\bbt\b|british telecom|virgin media|sky uk|talktalk|deutsche telekom|telekom|swisscom|telia|elisa|\bdna\b|telenor|kpn|ziggo|proximus|jio|airtel|bharti|bsnl|\bact\b|atria|hathway|tata (tele|play|comm)|reliance|singtel|starhub|optus|telstra|tele(com|kom|fon|phone|net|communic)|communications|mobile|wireless|cellular|broadband|cable|fib(er|re)|internet|\bisp\b|\bnet(work)?s?\b|dsl/i', $org)) {
        return 'home';
    }
    return 'company';
}
