# Secrets

GitHub Pages serves static files. Repository secrets stay inside GitHub Actions. Runtime secrets stay in Supabase.

## GitHub Actions secrets

Set these on the GitHub repository under Settings → Secrets and variables → Actions.

| Secret | Where it is used | Public after build? |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Pages build | Yes |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Pages build | Yes |
| `VITE_FUNCTIONS_URL` | Pages build | Yes |
| `SUPABASE_ACCESS_TOKEN` | Supabase deploy workflow | No |
| `SUPABASE_PROJECT_ID` | Supabase deploy workflow | No |
| `SUPABASE_DB_PASSWORD` | `supabase db push` | No |

## Supabase Edge Function secrets

Set these with the Supabase CLI or dashboard. Edge Functions read them at runtime.

| Secret | Purpose |
| --- | --- |
| `TTLOCK_CLIENT_ID` | TTLock app id |
| `TTLOCK_CLIENT_SECRET` | TTLock app secret |
| `TTLOCK_USERNAME` | Lock owner account |
| `TTLOCK_PASSWORD` | Lock owner password |
| `TTLOCK_LOCK_ID` | Target lock |
| `PAYMENT_WEBHOOK_SECRET` | Shared secret for the bank webhook |
| `BANK_CODE` | VietQR bank short code, for example `VCB` |
| `BANK_BIN` | NAPAS BIN, for example `970436` |
| `BANK_ACCOUNT` | Receiving account number |
| `ACCOUNT_NAME` | Receiving account name |
| `CRON_SECRET` | Authorizes scheduled daily rotation |
| `BAM_DEV_SKIP_TTLOCK` | `true` only for local testing without a lock |

`SUPABASE_URL`, the publishable key, and the service role / secret key are provided by the Supabase runtime.
