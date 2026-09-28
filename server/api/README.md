# server/api

- `profiles/` — community DMX profile API (ours). `profiles/config.php` holds the
  database credentials and is **gitignored** (#969): copy `config.example.php`,
  fill it in, and push it with `python server/deploy.py upload`.
- `/api/analytics/` on electricrv.ca is **not** maintained here any more (#969).
  The site operator owns the shared page-view counter; pages only load
  `<script defer src="https://electricrv.ca/api/analytics/a.js"></script>`.
  Do not re-add or redeploy an analytics endpoint from this repo.
