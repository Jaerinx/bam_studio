import { useEffect, useState, type FormEvent } from 'react'
import { formatWhen, invokeFunction } from '../../lib/api'
import type { DailyCode, LockCode } from '../../lib/types'

export function AdminCodes() {
  const [codes, setCodes] = useState<LockCode[]>([])
  const [daily, setDaily] = useState<DailyCode[]>([])
  const [passcode, setPasscode] = useState('')
  const [name, setName] = useState('')
  const [setAsToday, setSetAsToday] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    const result = await invokeFunction<{ codes: LockCode[]; daily: DailyCode[] }>('admin-list-codes')
    setCodes(result.codes ?? [])
    setDaily(result.daily ?? [])
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : 'Could not load codes'))
  }, [])

  async function createCode(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await invokeFunction('admin-create-code', {
        passcode: passcode || undefined,
        name,
        setAsTodayCode: setAsToday,
      })
      setPasscode('')
      setName('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create code')
    }
  }

  async function changeCode(code: LockCode) {
    const next = window.prompt('New passcode', code.passcode)
    if (!next) return
    try {
      await invokeFunction('admin-change-code', { id: code.id, passcode: next, setAsTodayCode: code.is_today_code })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change code')
    }
  }

  async function deleteCode(code: LockCode) {
    if (!window.confirm(`Delete code ${code.passcode}?`)) return
    try {
      await invokeFunction('admin-delete-code', { id: code.id, confirm: true })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete code')
    }
  }

  return (
    <div className="stack-lg">
      {error ? <p className="error">{error}</p> : null}
      <form className="card stack" onSubmit={createCode}>
        <h2>Create code</h2>
        <label>
          Digits (leave blank to generate a TTLock offline code)
          <input value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        </label>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={setAsToday} onChange={(e) => setSetAsToday(e.target.checked)} />
          Use as today’s member code
        </label>
        <button type="submit">Create code</button>
      </form>
      <div className="card">
        <h2>Daily codes</h2>
        <ul className="list">
          {daily.map((row) => (
            <li key={row.id}>
              {row.service_date} · {row.passcode} · {row.status}
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h2>Lock codes</h2>
        <ul className="list">
          {codes.map((code) => (
            <li key={code.id}>
              <span>
                {code.passcode} · {code.name ?? code.kind} · {code.status}
                {code.valid_to ? ` · until ${formatWhen(code.valid_to)}` : ''}
              </span>
              {code.status === 'active' ? (
                <span className="row-actions">
                  <button type="button" className="ghost" onClick={() => changeCode(code)}>
                    Change
                  </button>
                  <button type="button" className="ghost" onClick={() => deleteCode(code)}>
                    Delete
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
