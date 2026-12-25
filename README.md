# BAM Studio

Day-pass access for a TTLock door. Members sign in, pay with SePay, and view that day’s code. A `super_admin` can edit pricing and memberships, and can create, change, or delete lock codes remotely.

The member site is a static Vite app for GitHub Pages. Supabase holds auth, tables, and Edge Functions.

## What you need

- A **new** Supabase project for BAM Studio. Do not apply this schema to an existing product database.
- A TTLock lock. Daily codes use the cloud passcode API and do not need a gateway.
- A SePay Payment Gateway merchant account. Sandbox is enough to test checkout.
- A GitHub repository with Pages enabled from GitHub Actions.

## Local setup

1. Copy `web/.env.example` to `web/.env.local` and fill in the public Supabase values.
2. Copy `supabase/.env.example` to `supabase/.env` for local function secrets.
3. Apply `supabase/migrations/20261225120000_init.sql` on the new Supabase project.
4. Deploy the Edge Functions and set the secrets listed in `docs/secrets.md`.
5. Enable Google auth, then sign in with Google and promote that account:

```sql
update public.profiles
set role = 'super_admin'
where email = 'you@example.com';
```

6. Run the site:

```bash
cd web
npm install
npm run dev
```

## Google sign-in

Members create an account with Google. Email and password signup is turned off.

1. In Google Cloud, create an OAuth client of type Web application.
2. Add authorized JavaScript origins: `http://localhost:5173`, `http://127.0.0.1:5173`, and your GitHub Pages origin.
3. Add the authorized redirect URI shown in Supabase: `https://<project-ref>.supabase.co/auth/v1/callback`.
4. In Supabase, open Authentication → Providers → Google, paste the client ID and secret, and enable the provider.
5. In Authentication → URL configuration, set the Site URL to `https://jaerinx.github.io/bam_studio` and add:
   - `http://localhost:5173/**`
   - `http://127.0.0.1:5173/**`
   - `https://jaerinx.github.io/bam_studio/**`
   Auth uses the Site URL as the fallback when the app URL is missing from this list. The project default is `http://localhost:3000`.

The first Google sign-in creates the `profiles` row from the Google email.

## GitHub Pages secrets

The Pages workflow reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_FUNCTIONS_URL` from GitHub Actions secrets. Those three values are public in the built site. TTLock credentials, the webhook secret, and the service role key stay in Supabase.

## Daily code

`rotate-daily-code` runs on a schedule or from the admin console. It asks TTLock for a period passcode for the Vietnam calendar day and stores it in `daily_codes`. That cloud passcode works without a gateway or a live connection to the lock. Members never read that table directly. `get-today-code` checks login and an active pass first. Custom codes still need a gateway, so leave `TTLOCK_USE_GATEWAY` unset until that hardware is in place.

## SePay payments

Checkout uses SePay Payment Gateway. The merchant secret stays in Supabase Edge Function secrets. The browser only receives a signed form and posts it to SePay.

1. Create a SePay account at [my.sepay.vn](https://my.sepay.vn) and activate Payment Gateway. Start with Sandbox.
2. Copy the Sandbox merchant ID and merchant Secret Key.
3. Set these Edge Function secrets:
   - `SEPAY_ENV=sandbox`
   - `SEPAY_MERCHANT_ID`
   - `SEPAY_MERCHANT_SECRET`
   - `SEPAY_IPN_SECRET` — a secret you choose
   - `APP_PUBLIC_URL=https://jaerinx.github.io/bam_studio`
4. In SePay, open Payment Gateway → Configuration → IPN:
   - URL: `https://uukpjnbcelakrhdnhwsb.supabase.co/functions/v1/payment-webhook`
   - Auth type: Secret Key
   - Secret Key: the same value as `SEPAY_IPN_SECRET`
5. After Sandbox payments succeed, switch `SEPAY_ENV` to `production` and replace the merchant ID and merchant Secret Key with the live pair.

The invoice number is the order code, which starts with `BAM`. SePay confirms payment by calling the IPN URL with `X-Secret-Key`.

If Payment Gateway secrets are missing, checkout falls back to the in-app VietQR flow and the older SePay bank webhook.
