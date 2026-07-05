import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import type {
  Appointment,
  AuthResponse,
  Requirement,
  UsefulContact,
  User,
} from './types';
import type { FamilyMemberOption, Shift } from './shift-types';
import { SHIFT_COLUMNS } from './shift-types';
import { formatTransportCell, isPhoneLike } from './types';
import './App.css';

function formatWhen(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('he-IL', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function App() {
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [tab, setTab] = useState<'login' | 'register' | 'forgot' | 'reset'>(
    'login',
  );
  const [resetCode, setResetCode] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'' | 'male' | 'female'>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [nextAppt, setNextAppt] = useState<Appointment | null>(null);
  const [list, setList] = useState<Appointment[]>([]);
  const [question, setQuestion] = useState('מתי התור הבא?');
  const [answer, setAnswer] = useState<string | null>(null);
  const [contacts, setContacts] = useState<UsefulContact[]>([]);
  const [contactName, setContactName] = useState('');
  const [contactValue, setContactValue] = useState('');
  const [contactNotes, setContactNotes] = useState('');
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberOption[]>([]);

  const loadDashboard = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [userRes, nextRes, allRes, contactsRes, shiftsRes, rosterRes] =
        await Promise.all([
        api<User>('/api/users/me'),
        api<Appointment | null>('/api/appointments/next'),
        api<Appointment[]>('/api/appointments'),
        api<UsefulContact[]>('/api/contacts'),
        api<Shift[]>('/api/shifts'),
        api<FamilyMemberOption[]>('/api/shifts/family-members'),
      ]);
      setMe(userRes);
      setNextAppt(nextRes);
      setList(allRes);
      setContacts(contactsRes);
      setShifts(shiftsRes);
      setFamilyMembers(rosterRes);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'שגיאה בטעינה';
      setError(msg);
      // Only log out when the session is invalid — not when optional data (e.g. no next appt) fails to parse.
      if (/unauthorized|401|התחברות|פג תוקף|jwt/i.test(msg)) {
        setToken(null);
        setTokenState(null);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void loadDashboard();
    }
  }, [token, loadDashboard]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (tab === 'forgot') {
        const res = await api<{ message: string; codeSent?: boolean }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ phoneNumber: phone }),
          },
        );
        setInfo(res.message);
        if (res.codeSent) {
          setTab('reset');
        }
        return;
      }
      if (tab === 'reset') {
        const res = await api<AuthResponse>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            phoneNumber: phone,
            code: resetCode,
            newPassword: password,
          }),
        });
        setToken(res.access_token);
        setTokenState(res.access_token);
        return;
      }
      const path =
        tab === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        tab === 'login'
          ? JSON.stringify({ phoneNumber: phone, password })
          : JSON.stringify({
              name: name || 'משתמש',
              phoneNumber: phone,
              password,
              ...(gender ? { gender } : {}),
            });
      const res = await api<AuthResponse>(path, {
        method: 'POST',
        body,
      });
      setToken(res.access_token);
      setTokenState(res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'התחברות נכשלה');
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    setToken(null);
    setTokenState(null);
    setMe(null);
    setNextAppt(null);
    setList([]);
    setAnswer(null);
    setContacts([]);
    setShifts([]);
    setFamilyMembers([]);
  }

  function dayKeyJerusalem(d: Date): string {
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  }

  function shiftDays(): Date[] {
    const days: Date[] = [];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      days.push(d);
    }
    return days;
  }

  function shiftForDay(day: Date, kind: Shift['shift']): Shift | undefined {
    const dayKey = dayKeyJerusalem(day);
    return shifts.find(
      (s) => dayKeyJerusalem(new Date(s.date)) === dayKey && s.shift === kind,
    );
  }

  async function assignShift(
    day: Date,
    kind: Shift['shift'],
    visitor: { visitorFamilyMemberId?: string; visitorName?: string },
  ) {
    setError(null);
    try {
      const saved = await api<Shift>('/api/shifts', {
        method: 'PUT',
        body: JSON.stringify({
          date: day.toISOString(),
          shift: kind,
          ...visitor,
        }),
      });
      setShifts((prev) => {
        const key = dayKeyJerusalem(day);
        const rest = prev.filter(
          (s) =>
            !(dayKeyJerusalem(new Date(s.date)) === key && s.shift === kind),
        );
        return [...rest, saved].sort(
          (a, b) =>
            new Date(a.date).getTime() - new Date(b.date).getTime() ||
            a.shift.localeCompare(b.shift),
        );
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'עדכון משמרת נכשל');
    }
  }

  async function saveShiftCell(
    day: Date,
    kind: Shift['shift'],
    text: string,
    existing?: Shift,
  ) {
    const trimmed = text.trim();
    if (!trimmed) {
      if (existing) {
        await clearShift(existing);
      }
      return;
    }
    const roster = familyMembers.find((m) => m.name === trimmed);
    if (roster) {
      await assignShift(day, kind, { visitorFamilyMemberId: roster.id });
      return;
    }
    await assignShift(day, kind, { visitorName: trimmed });
  }

  async function clearShift(existing: Shift) {
    setError(null);
    try {
      await api(`/api/shifts/${existing.id}`, { method: 'DELETE' });
      setShifts((prev) => prev.filter((s) => s.id !== existing.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'מחיקת משמרת נכשלה');
    }
  }

  function formatShiftDay(day: Date): string {
    return day.toLocaleDateString('he-IL', {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
    });
  }

  async function addContact(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await api<UsefulContact>('/api/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          value: contactValue,
          notes: contactNotes || undefined,
        }),
      });
      setContacts((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'he')),
      );
      setContactName('');
      setContactValue('');
      setContactNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'שמירת המספר נכשלה');
    } finally {
      setBusy(false);
    }
  }

  async function deleteContact(id: string) {
    setError(null);
    try {
      await api(`/api/contacts/${id}`, { method: 'DELETE' });
      setContacts((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'מחיקת המספר נכשלה');
    }
  }

  async function ask() {
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      const res = await api<{ answer: string }>('/api/query/answer', {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
      setAnswer(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'לא ניתן לקבל תשובה');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="shell">
        <header className="hero">
          <h1>MedFlow AI</h1>
          <p className="muted">ניהול תורים למשפחה — גישה מאובטחת</p>
        </header>

        <div className="card">
          <div className="tabs">
            <button
              type="button"
              className={tab === 'login' ? 'active' : ''}
              onClick={() => {
                setTab('login');
                setError(null);
                setInfo(null);
              }}
            >
              התחברות
            </button>
            <button
              type="button"
              className={tab === 'register' ? 'active' : ''}
              onClick={() => {
                setTab('register');
                setError(null);
                setInfo(null);
              }}
            >
              הרשמה
            </button>
          </div>

          <form className="form" onSubmit={handleAuth}>
            {tab === 'register' && (
              <>
                <label>
                  שם
                  <input
                    value={name}
                    onChange={(ev) => setName(ev.target.value)}
                    placeholder="למשל: שירי"
                    autoComplete="name"
                  />
                </label>
                <label>
                  מין (לניסוח נכון ב-WhatsApp)
                  <select
                    value={gender}
                    onChange={(ev) =>
                      setGender(ev.target.value as '' | 'male' | 'female')
                    }
                  >
                    <option value="">לא צוין</option>
                    <option value="female">נקבה</option>
                    <option value="male">זכר</option>
                  </select>
                  <span className="field-hint">
                    אם המספר כבר ברשימת המשפחה, המין יילקח משם אוטומטית
                  </span>
                </label>
              </>
            )}
            <label>
              טלפון
              <input
                value={phone}
                onChange={(ev) => setPhone(ev.target.value)}
                placeholder="0521234567"
                required
                autoComplete="tel"
                inputMode="tel"
                dir="ltr"
              />
              <span className="field-hint">
                מספר ישראלי בלי מקף — למשל 0521234567 (גם 972… מתקבל)
              </span>
            </label>
            {tab === 'reset' && (
              <label>
                קוד מ-WhatsApp (6 ספרות)
                <input
                  value={resetCode}
                  onChange={(ev) => setResetCode(ev.target.value)}
                  placeholder="123456"
                  required
                  pattern="\d{6}"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </label>
            )}
            {(tab === 'login' ||
              tab === 'register' ||
              tab === 'reset') && (
              <label>
                {tab === 'reset' ? 'סיסמה חדשה' : 'סיסמה'}
                <input
                  type="password"
                  value={password}
                  onChange={(ev) => setPassword(ev.target.value)}
                  required
                  minLength={6}
                  autoComplete={
                    tab === 'login'
                      ? 'current-password'
                      : 'new-password'
                  }
                />
              </label>
            )}
            {tab === 'login' && (
              <button
                type="button"
                className="ghost linkish"
                onClick={() => {
                  setTab('forgot');
                  setError(null);
                  setInfo(null);
                }}
              >
                שכחתי סיסמה
              </button>
            )}
            {info && <p className="muted small">{info}</p>}
            {error && <p className="err">{error}</p>}
            <button type="submit" disabled={busy} className="primary">
              {busy
                ? 'ממתין…'
                : tab === 'login'
                  ? 'כניסה'
                  : tab === 'register'
                    ? 'יצירת חשבון'
                    : tab === 'forgot'
                      ? 'שלח קוד ל-WhatsApp'
                      : 'עדכן סיסמה והתחבר'}
            </button>
            {(tab === 'forgot' || tab === 'reset') && (
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setTab('login');
                  setError(null);
                  setInfo(null);
                }}
              >
                חזרה להתחברות
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="shell wide">
      <header className="topbar">
        <div>
          <h1>MedFlow AI</h1>
          <p className="muted small">
            שלום{me ? `, ${me.name}` : ''}
            {me?.role ? ` · ${me.role}` : ''}
          </p>
        </div>
        <button type="button" className="ghost" onClick={logout}>
          יציאה
        </button>
      </header>

      {error && <p className="err banner">{error}</p>}

      <section className="grid">
        <div className="card">
          <h2>התור הבא</h2>
          {busy && !nextAppt ? (
            <p className="muted">טוען…</p>
          ) : nextAppt ? (
            <div className="highlight">
              <div className="title">{nextAppt.title}</div>
              <div>{formatWhen(nextAppt.dateTime)}</div>
              <div className="muted">{nextAppt.location}</div>
              {formatTransportCell(nextAppt) !== '—' ? (
                <p className="transport">🚗 {formatTransportCell(nextAppt)}</p>
              ) : null}
              {nextAppt.notes ? (
                <p className="notes">{nextAppt.notes}</p>
              ) : null}
              {nextAppt.requirements && nextAppt.requirements.length > 0 && (
                <ul className="req">
                  {nextAppt.requirements.map((r: Requirement) => (
                    <li key={r.id}>
                      {r.isDone ? '✓ ' : '○ '}
                      {r.description}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="muted">אין תורים עתידיים במערכת.</p>
          )}
        </div>

        <div className="card">
          <h2>שאלה למערכת (AI)</h2>
          <p className="muted small">
            התשובה מבוססת רק על הנתונים השמורים (תורים דומים לשאילתה).
          </p>
          <textarea
            rows={3}
            value={question}
            onChange={(ev) => setQuestion(ev.target.value)}
          />
          <button
            type="button"
            className="primary"
            disabled={busy || !question.trim()}
            onClick={() => void ask()}
          >
            {busy ? 'חושב…' : 'שאל'}
          </button>
          {answer && <p className="answer">{answer}</p>}
        </div>
      </section>

      <section className="card flat">
        <h2>משמרות (7 ימים)</h2>
        <p className="muted small">
          תיאום ביקורים בבית או בבית חולים — גם ב-WhatsApp עם משמרת / משמרות.
          בחרו מהרשימה או הקלידו שם (Enter / יציאה מהשדה לשמירה).
        </p>
        <datalist id="shift-roster">
          {familyMembers.map((m) => (
            <option key={m.id} value={m.name} />
          ))}
        </datalist>
        <div className="table-wrap">
          <table className="shift-grid">
            <thead>
              <tr>
                <th>יום</th>
                {SHIFT_COLUMNS.map((col) => (
                  <th key={col.kind}>{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shiftDays().map((day) => (
                <tr key={day.toISOString()}>
                  <td>{formatShiftDay(day)}</td>
                  {SHIFT_COLUMNS.map((col) => {
                    const row = shiftForDay(day, col.kind);
                    return (
                      <td key={col.kind}>
                        <input
                          className="shift-cell"
                          list="shift-roster"
                          defaultValue={row?.visitorName ?? ''}
                          key={`${day.toISOString()}-${col.kind}-${row?.id ?? 'empty'}-${row?.visitorName ?? ''}`}
                          placeholder="—"
                          onBlur={(ev) => {
                            void saveShiftCell(
                              day,
                              col.kind,
                              ev.target.value,
                              row,
                            );
                          }}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter') {
                              ev.currentTarget.blur();
                            }
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card flat">
        <h2>כל התורים</h2>
        {list.length === 0 ? (
          <p className="muted">אין תורים להצגה.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>כותרת</th>
                  <th>מועד</th>
                  <th>מיקום</th>
                  <th>הסעה</th>
                  <th>הערות</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td>{a.title}</td>
                    <td>{formatWhen(a.dateTime)}</td>
                    <td>{a.location}</td>
                    <td className="ellipsis">{formatTransportCell(a)}</td>
                    <td className="ellipsis">{a.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card flat">
        <h2>מספרים שימושיים</h2>
        <p className="muted small">
          טלפונים של מרפאות ורופאים, ת"ז, מספרי מנוי — זמינים גם לבוט
          ב-WhatsApp (אפשר לשאול "מה המספר של…").
        </p>
        {contacts.length === 0 ? (
          <p className="muted">אין מספרים שמורים עדיין.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>שם</th>
                  <th>מספר</th>
                  <th>הערות</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td dir="ltr">
                      {isPhoneLike(c.value) ? (
                        <a href={`tel:${c.value.replace(/[^\d+*]/g, '')}`}>
                          {c.value}
                        </a>
                      ) : (
                        c.value
                      )}
                    </td>
                    <td className="ellipsis">{c.notes || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => void deleteContact(c.id)}
                      >
                        מחיקה
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <form className="form row" onSubmit={addContact}>
          <input
            value={contactName}
            onChange={(ev) => setContactName(ev.target.value)}
            placeholder="שם (למשל: מרפאה אונקולוגית)"
            required
          />
          <input
            value={contactValue}
            onChange={(ev) => setContactValue(ev.target.value)}
            placeholder='מספר (טלפון, ת"ז…)'
            required
            dir="ltr"
          />
          <input
            value={contactNotes}
            onChange={(ev) => setContactNotes(ev.target.value)}
            placeholder="הערות (לא חובה)"
          />
          <button
            type="submit"
            className="primary"
            disabled={busy || !contactName.trim() || !contactValue.trim()}
          >
            הוספה
          </button>
        </form>
      </section>
    </div>
  );
}
