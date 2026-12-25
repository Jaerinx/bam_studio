# BAM Studio

Day-pass access for a TTLock door. Members sign in, pay with VietQR, and view that day’s code. A `super_admin` can edit pricing and memberships, and can create, change, or delete lock codes remotely.

The member site is a static Vite app for GitHub Pages. Supabase holds auth, tables, and Edge Functions.

## What you need

- A **new** Supabase project for BAM Studio. Do not apply this schema to an existing product database.
- A TTLock lock with WiFi or a gateway if you want remote custom codes.
- A Vietnamese bank account and a payment webhook provider such as SePay, Casso, or PayOS.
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
5. In Authentication → URL configuration, set the Site URL to the Pages URL and add:
   - `http://localhost:5173`
   - `http://127.0.0.1:5173`
   - `https://<user>.github.io/<repo>/`

The first Google sign-in creates the `profiles` row from the Google email.

## GitHub Pages secrets

The Pages workflow reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_FUNCTIONS_URL` from GitHub Actions secrets. Those three values are public in the built site. TTLock credentials, the webhook secret, and the service role key stay in Supabase.

## Daily code

`rotate-daily-code` runs on a schedule or from the admin console. It asks TTLock for a period passcode for the Vietnam calendar day and stores it in `daily_codes`. Members never read that table directly. `get-today-code` checks login and an active pass first.

Point the payment provider webhook at:

`https://<project-ref>.supabase.co/functions/v1/payment-webhook`

Send header `x-webhook-secret: <PAYMENT_WEBHOOK_SECRET>`. The transfer content must include the order code, which starts with `BAM`.
