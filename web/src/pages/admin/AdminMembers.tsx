import { useEffect, useState } from 'react'
import { invokeFunction } from '../../lib/api'
import { supabase } from '../../lib/supabase'
import type { Profile } from '../../lib/types'

export function AdminMembers() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [error, setError] = useState('')

  async function load() {
    const { data, error: queryError } = await supabase.from('profiles').select('*').order('created_at', {
      ascending: false,
    })
    if (queryError) setError(queryError.message)
    setProfiles((data as Profile[]) ?? [])
  }

  useEffect(() => {
    load()
  }, [])

  async function setRole(userId: string, role: Profile['role']) {
    try {
      await invokeFunction('admin-set-role', { userId, role })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update role')
    }
  }

  return (
    <div className="card">
      {error ? <p className="error">{error}</p> : null}
      <ul className="list">
        {profiles.map((profile) => (
          <li key={profile.id}>
            <span>
              {profile.email} · {profile.role}
            </span>
            <span className="row-actions">
              {profile.role === 'super_admin' ? (
                <button type="button" className="ghost" onClick={() => setRole(profile.id, 'member')}>
                  Make member
                </button>
              ) : (
                <button type="button" className="ghost" onClick={() => setRole(profile.id, 'super_admin')}>
                  Make super admin
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
