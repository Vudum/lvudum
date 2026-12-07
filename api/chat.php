<?php
/**
 * Portfolio chat endpoint: forwards a visitor's question to the Claude API,
 * grounded in profile.php. The API key lives in config.php (never in Git,
 * never sent to the browser).
 *
 * Responses (JSON):
 *   200 {"reply": "..."}
 *   429 {"error": "..."}   rate or daily limit reached (shown to the visitor)
 *   4xx/5xx {"error": "..."} anything else; the page then uses its quick answers
 */

declare(strict_types=1);
ini_set('display_errors', '0');   // warnings go to the error log, never into the JSON
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $body): void {
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    out(405, ['error' => 'POST only']);
}

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    out(503, ['error' => 'Chat is not configured']);
}
$config = require $configFile;
$apiKey = trim((string)($config['anthropic_api_key'] ?? ''));
if ($apiKey === '') {
    out(503, ['error' => 'Chat is not configured']);
}
$model       = (string)($config['model'] ?? 'claude-opus-5-5');
$perIpHour   = (int)($config['per_ip_per_hour'] ?? 20);
$dailyMax    = (int)($config['daily_max'] ?? 300);

// Only accept requests from this site (blocks other sites from using the endpoint).
$allowed = (array)($config['allowed_hosts'] ?? ['lvudum.com', 'www.lvudum.com']);
$origin  = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
$host    = $origin !== '' ? (string)parse_url($origin, PHP_URL_HOST) : '';
if ($host !== '' && !in_array($host, $allowed, true)) {
    out(403, ['error' => 'Forbidden']);
}

// ---------- Rate limits (per IP per hour, and per day for the whole site) ----------
$dataDir = (string)($config['data_dir'] ?? (sys_get_temp_dir() . '/lvudum-chat'));
if (!is_dir($dataDir)) { @mkdir($dataDir, 0700, true); }

function bump(string $file, int $limit): bool {
    $fh = @fopen($file, 'c+');
    if (!$fh) { return true; }               // fail open on storage problems
    flock($fh, LOCK_EX);
    $n = (int)stream_get_contents($fh) + 1;
    $ok = $n <= $limit;
    if ($ok) { ftruncate($fh, 0); rewind($fh); fwrite($fh, (string)$n); }
    flock($fh, LOCK_UN); fclose($fh);
    return $ok;
}

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$ipKey = hash('sha256', $ip . date('YmdH'));
if (!bump("$dataDir/ip-$ipKey", $perIpHour)) {
    out(429, ['error' => "You've asked a lot of questions this hour. Please try again later, or use the contact form below to reach Lakshminarayana directly."]);
}
if (!bump("$dataDir/day-" . date('Ymd'), $dailyMax)) {
    out(429, ['error' => "The assistant has reached today's limit. Please use the contact form below; Lakshminarayana will reply personally."]);
}
// Tidy old counter files now and then.
if (random_int(1, 50) === 1) {
    foreach (glob("$dataDir/*") ?: [] as $f) {
        if (filemtime($f) < time() - 2 * 86400) { @unlink($f); }
    }
}

// ---------- Validate the conversation ----------
$in = json_decode((string)file_get_contents('php://input'), true);
$msgs = is_array($in['messages'] ?? null) ? $in['messages'] : [];
$msgs = array_slice($msgs, -12);
$clean = [];
foreach ($msgs as $m) {
    $role = $m['role'] ?? '';
    $text = is_string($m['content'] ?? null) ? trim($m['content']) : '';
    if (!in_array($role, ['user', 'assistant'], true) || $text === '') { continue; }
    $text = mb_substr($text, 0, $role === 'user' ? 500 : 2000);
    // Merge consecutive messages from the same role.
    if ($clean && end($clean)['role'] === $role) {
        $clean[count($clean) - 1]['content'] .= "\n\n" . $text;
    } else {
        $clean[] = ['role' => $role, 'content' => $text];
    }
}
while ($clean && $clean[0]['role'] !== 'user') { array_shift($clean); }
if (!$clean || end($clean)['role'] !== 'user') {
    out(400, ['error' => 'No question']);
}

// ---------- Call Claude ----------
$system = require __DIR__ . '/profile.php';

$body = [
    'model'      => $model,
    'max_tokens' => 1024,
    'system'     => [[
        'type' => 'text',
        'text' => $system,
        'cache_control' => ['type' => 'ephemeral'],   // the profile is the same every time
    ]],
    'messages'      => $clean,
    'output_config' => ['effort' => 'low'],           // short, factual answers
];
$headers = [
    'Content-Type: application/json',
    'x-api-key: ' . $apiKey,
    'anthropic-version: 2026-10-21',
];
// Opus/Sonnet/Fable: if a safety check declines, let the API retry on a fallback model.
if (!str_starts_with($model, 'claude-haiku')) {
    $body['fallbacks'] = 'default';
    $headers[] = 'anthropic-beta: server-side-fallback-2026-07-01';
}

$ch = curl_init('https://api.anthropic.com/v1/messages');
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_HTTPHEADER     => $headers,
    CURLOPT_POSTFIELDS     => json_encode($body, JSON_UNESCAPED_UNICODE),
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT        => 60,
]);
$raw    = curl_exec($ch);
$status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
$cerr   = curl_error($ch);

if ($raw === false) {
    error_log("lvudum chat: curl error: $cerr");
    out(502, ['error' => 'Upstream unavailable']);
}
$res = json_decode((string)$raw, true);
if ($status !== 200 || !is_array($res)) {
    $type = $res['error']['type'] ?? 'unknown';
    $msg  = $res['error']['message'] ?? substr((string)$raw, 0, 300);
    error_log("lvudum chat: API $status $type: $msg");
    out(502, ['error' => 'Upstream error']);
}

if (($res['stop_reason'] ?? '') === 'refusal') {
    out(200, ['reply' => "I can't help with that one. I'm here to answer questions about Lakshminarayana's work, projects and skills."]);
}

$reply = '';
foreach ($res['content'] ?? [] as $block) {
    if (($block['type'] ?? '') === 'text') { $reply .= $block['text']; }
}
$reply = trim($reply);
if ($reply === '') {
    out(502, ['error' => 'Empty reply']);
}
out(200, ['reply' => $reply]);
