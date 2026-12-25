export function Setup() {
  return (
    <section className="card narrow">
      <p className="eyebrow">BAM Studio</p>
      <h1>Connect Supabase to continue</h1>
      <p>
        Copy <code>web/.env.example</code> to <code>web/.env.local</code> and add the project URL,
        publishable key, and functions URL. GitHub Actions secrets supply the same public values
        when the site is built for Pages.
      </p>
    </section>
  )
}
