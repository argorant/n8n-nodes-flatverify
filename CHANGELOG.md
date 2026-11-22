# Changelog

## 1.0.0 (2026-11-22)

First public version.

- Email > Verify: one address, answered at once.
- List > Verify: all input items as one list (up to 200,000 addresses), waits for the results and returns one item per address, or returns the job at once.
- List > Get Job and List > Get Results for lists sent before.
- Account > Get: plan and speed per minute.
- Only Statuses option to keep, for example, only valid addresses.
- Usable as an AI agent tool.
- Busy answers (429 with Retry-After, 503) are retried automatically; errors say what to do.
- Five workflow templates in `templates/`.
