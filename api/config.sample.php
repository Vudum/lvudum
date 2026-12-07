<?php
// Copy this file to config.php (same folder) on the server and fill it in.
// config.php is listed in .gitignore, so your key never goes to GitHub.
return [
    // From https://platform.claude.com/ → API keys
    'anthropic_api_key' => '',

    // claude-opus-5-5 gives the best answers (about 1 US cent per question).
    // claude-haiku-5-5 is about 40x cheaper and fine for short factual answers.
    'model' => 'claude-opus-5-5',

    // Limits that keep the bill predictable.
    'per_ip_per_hour' => 20,   // questions one visitor can ask per hour
    'daily_max'       => 300,  // questions per day for the whole site

    // Sites allowed to call this endpoint.
    'allowed_hosts' => ['lvudum.com', 'www.lvudum.com'],
];
