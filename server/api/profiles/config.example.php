<?php
// Copy to config.php (gitignored, #969) and fill in the real values. Push the
// live copy with:
//   python server/deploy.py upload server/api/profiles/config.php /public_html/api/profiles
// Database credentials — this file should NOT be publicly accessible
define('DB_HOST', 'localhost');
define('DB_NAME', 'CHANGE_ME');
define('DB_USER', 'CHANGE_ME');
define('DB_PASS', 'CHANGE_ME');

// Rate limiting
define('RATE_LIMIT_UPLOADS', 10);    // max uploads per window
define('RATE_LIMIT_WINDOW', 3600);   // window in seconds (1 hour)

// Max profile size — #606 raised from 8192 to 32768 bytes (4×) so full
// OFL-style moving-head profiles with complete WheelSlot / WheelShake /
// ShutterStrobe capability annotations fit. The schema column is TEXT
// (65 KB) so this constant is the single enforcement point; bump both
// handle_upload and handle_update check against it (index.php:156,201).
define('MAX_PROFILE_SIZE', 32768);   // 32KB max JSON
