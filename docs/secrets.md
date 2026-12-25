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
| `TTLOCK_USE_GATEWAY` | `true` only after a gateway or WiFi lock can write custom codes remotely |
| `SEPAY_ENV` | `sandbox` while testing, `production` after go-live |
| `SEPAY_MERCHANT_ID` | Payment Gateway merchant ID from SePay |
| `SEPAY_MERCHANT_SECRET` | Merchant Secret Key used only on the server to sign checkout forms |
| `SEPAY_IPN_SECRET` | IPN Secret Key you choose under Payment Gateway → Configuration → IPN |
| `APP_PUBLIC_URL` | Public site URL used for SePay return links, for example `https://jaerinx.github.io/bam_studio` |
| `PAYMENT_WEBHOOK_SECRET` | Optional SePay bank webhook API Key. Store the key only, without the `Apikey ` prefix |
| `BANK_CODE` | VietQR bank short code, used only if Payment Gateway is not configured |
| `BANK_BIN` | NAPAS BIN, used only if Payment Gateway is not configured |
| `BANK_ACCOUNT` | Receiving account number, used only if Payment Gateway is not configured |
| `ACCOUNT_NAME` | Receiving account name, used only if Payment Gateway is not configured |
| `CRON_SECRET` | Authorizes scheduled daily rotation |
| `BAM_DEV_SKIP_TTLOCK` | `true` only for local testing without a lock |

`SUPABASE_URL`, the publishable key, and the service role / secret key are provided by the Supabase runtime.
