import React, { useState, useEffect, useRef } from 'react'
import { View, Share } from 'react-native'
import {
  DoorOpen,
  Plus,
  Mail,
  Building2,
  Share2,
  History,
  Trash2,
  UsersRound,
  ClipboardList,
  ShieldCheck,
  LockKeyhole,
  LogOut,
  Check,
  CalendarSync,
} from 'lucide-react-native'
import { roleNames, hoursText, days } from '../../src/lib/roles.js'
import { parseUsd, usd } from '../../src/lib/revenue.js'
import {
  Page,
  Line,
  Avatar,
  Title,
  ErrorText,
  Loading,
  T,
  Picker,
  Notice,
  DateField,
  Button,
  IconButton,
  Tap,
  Field,
  Fold,
  Facts,
  Toggle,
  Segment,
  Empty,
} from './ui'
import { options, confirm, col, row, grow, noticeAlert } from './controls'
import { useRead, useDraft, useRefresh, useNav, useSave, useSpace } from './data'
import { useTheme, type Mode } from './palette'
import { QA, hosted, origin } from './auth'
import { PhoneField } from './Patients'
import { join, when } from './logic'
import type { Props, Row } from './types'
const roles = roleNames as Record<string, string>
const terms = (a: Row) =>
  a.terms === 'fixed' ? usd(a.rate) + ' per month' : a.rate / 100 + '% of receipts'
const descriptions: Record<string, string> = {
  admin:
    'Manages the clinic, staff, schedules and finances. Clinical notes are limited to assigned patients.',
  secretary: 'Manages contacts, scheduling, messages and payments. Clinical notes remain private.',
  junior: 'Documents assigned patients. Exercise prescriptions require explicit permission.',
  senior: 'Treats assigned patients, records payments and prescribes exercises.',
  independent:
    'Keeps a separate practice. Only the rental agreement and shared resources connect these clinics.',
}
const colors = ['#216f76', '#2a68a1', '#7751ab', '#8c496c', '#486aa2', '#7e5866', '#216950']
function WorkingHours({ hours, change }: { hours: Row; change: (v: Row) => void }) {
  function update(d: number, a?: string, b?: string) {
    const copy = { ...hours }
    if (a && b) copy[d] = [a, b]
    else delete copy[d]
    change(copy)
  }
  return (
    <View style={{ gap: 8 }}>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
        const [a, b] = hours[d] || []
        return (
          <View key={d} style={{ gap: 5 }}>
            <Toggle
              label={days[d]}
              value={!!a}
              onChange={(on) => (on ? update(d, '09:00', '17:00') : update(d))}
            />
            {!!a && (
              <View style={row}>
                <View style={grow}>
                  <DateField time label="From" value={a} onChange={(v) => update(d, v, b)} />
                </View>
                <View style={grow}>
                  <DateField time label="To" value={b} onChange={(v) => update(d, a, v)} />
                </View>
              </View>
            )}
            {a && b <= a && <ErrorText error="Closing time must be after opening time." />}
          </View>
        )
      })}
    </View>
  )
}
function Activity() {
  const q = useRead<Row[]>('/activity'),
    { team, zone } = useSpace()
  return (
    <Fold title="Recent clinic activity" icon={History}>
      <ErrorText error={q.error} retry={q.refetch} />
      {q.data ? (
        q.data.length ? (
          q.data.map((v, i) => (
            <Line
              key={i}
              title={join(v.entity.replaceAll('_', ' '), v.action.toLowerCase())}
              sub={join(
                team.find((m) => m.id === v.actor)?.name || 'System',
                when(v.happened_at, zone),
              )}
            />
          ))
        ) : (
          <T muted>No activity yet.</T>
        )
      ) : (
        !q.error && <Loading />
      )}
    </Fold>
  )
}
export function Preferences() {
  const { member, practice, email, signOut, rights } = useSpace(),
    nav = useNav(),
    c = useTheme()
  return (
    <Page title="Settings" subtitle={practice.name}>
      <Line
        leading={<Avatar name={member.name} />}
        title={member.name}
        sub={join(roles[member.job], email)}
      />
      <View style={{ gap: 8 }}>
        <Title small>Appearance</Title>
        <Segment
          value={c.mode}
          onChange={(v) => c.change(v as Mode)}
          items={[
            ['system', 'Device'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ]}
        />
      </View>
      <View>
        <Line
          title="Security"
          sub="Screen lock and account verification"
          icon={ShieldCheck}
          onPress={() => nav.push('Security')}
        />
        {rights.clinical && (
          <Line title="Google Calendar" icon={CalendarSync} onPress={() => nav.push('Google')} />
        )}
      </View>
      {rights.admin ? (
        <View>
          <Title small>Clinic administration</Title>
          <Line
            title="Clinic details"
            sub="Hours, contact details and WhatsApp"
            icon={Building2}
            onPress={() => nav.push('Clinic')}
          />
          <Line
            title="Treatment rooms"
            sub="Rooms available when booking"
            icon={DoorOpen}
            onPress={() => nav.push('Rooms')}
          />
          <Line title="Team and invitations" icon={UsersRound} onPress={() => nav.push('Team')} />
          <Line
            title="Assessment templates"
            icon={ClipboardList}
            onPress={() => nav.push('Assessments')}
          />
          <Activity />
        </View>
      ) : (
        <Facts
          items={[
            ['Contact phone', practice.phone],
            ['Address', practice.address],
            ['Time zone', practice.zone],
            ['Hours', hoursText(practice.hours)],
          ]}
        />
      )}
      <Line
        title="Sign out"
        icon={LogOut}
        danger
        onPress={() =>
          confirm('Sign out?', 'Close this session on your phone.', 'Sign out', signOut, true)
        }
      />
      {QA && (
        <T muted size={13}>
          Local QA environment
        </T>
      )}
    </Page>
  )
}

export function Team({ navigation }: Props<'Team'>) {
  const { member, practice, team, agreements, outgoing, invitations, zone } = useSpace(),
    { busy, save, error } = useSave()
  const founder = practice.founder === member.id
  function remove(path: string, title: string, detail: string) {
    confirm(title, detail, 'Continue', () => void save(path, undefined, 'DELETE'), true)
  }
  function share(i: Row) {
    const message =
      'Join ' +
      practice.name +
      ' as ' +
      roles[i.job] +
      '. Sign in or create your Kinefold account with the email address I invited. Accept the invitation by ' +
      when(i.expires_at, zone) +
      ' (' +
      zone +
      ').' +
      (QA ? '' : ' ' + origin)
    void Share.share({ message }).catch(() => noticeAlert('Could not open sharing'))
  }
  return (
    <Page
      title="Team"
      subtitle={practice.name}
      right={
        <IconButton
          primary
          label="Invite teammate"
          icon={Plus}
          onPress={() => navigation.push('Staff', {})}
        />
      }
    >
      <ErrorText error={error} />
      <View>
        <Title small>Members</Title>
        {team.map((m) => (
          <Line
            key={m.id}
            leading={<Avatar name={m.name} />}
            title={m.name}
            sub={join(
              roles[m.job],
              m.id === practice.founder ? 'Owner' : null,
              m.id === member.id ? 'You' : null,
              m.suspended ? 'Suspended' : null,
            )}
            onPress={
              m.id === member.id || m.id === practice.founder
                ? undefined
                : () => navigation.push('Staff', { id: m.id })
            }
          />
        ))}
      </View>
      <Button
        kind="soft"
        title="Invite teammate"
        icon={Mail}
        onPress={() => navigation.push('Staff', {})}
      />
      {!!outgoing.length && (
        <View style={col}>
          <Title small>Waiting for acceptance</Title>
          <T muted size={15}>
            Share the instructions privately. Your teammate signs in with the invited email and
            chooses their own password.
          </T>
          {outgoing.map((i) => (
            <View key={i.id}>
              <Line
                title={i.name}
                sub={join(
                  i.email,
                  roles[i.job],
                  i.terms && terms(i),
                  'Expires ' + when(i.expires_at, zone),
                )}
              />
              <View style={[row, { flexWrap: 'wrap' }]}>
                <Button
                  kind="soft"
                  title="Share invite"
                  icon={Share2}
                  small
                  onPress={() => share(i)}
                />
                <Button
                  kind="text"
                  small
                  disabled={busy}
                  title="Withdraw"
                  onPress={() =>
                    remove(
                      '/invitations/' + i.id,
                      'Withdraw this invitation?',
                      i.name + ' will no longer be able to accept it.',
                    )
                  }
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {founder && !!invitations.length && (
        <View>
          <Title small>Incoming agreements</Title>
          {invitations.map((i) => (
            <View key={i.id}>
              <Line title={i.clinic} sub={terms(i)} />
              <View style={row}>
                {[true, false].map((accept) => (
                  <Button
                    key={String(accept)}
                    small
                    title={accept ? 'Accept' : 'Decline'}
                    kind={accept ? 'soft' : 'text'}
                    disabled={busy}
                    onPress={() =>
                      confirm(
                        accept ? 'Accept agreement?' : 'Decline agreement?',
                        join(i.clinic, terms(i)),
                        'Continue',
                        () => void save('/invitations/' + i.id + '/respond', { accept }),
                      )
                    }
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
      {!!agreements.length && (
        <View>
          <Title small>Rental agreements</Title>
          {agreements.map((a) => (
            <View key={a.id}>
              <Line
                title={a.practitioner === member.id ? a.clinic : a.name}
                sub={terms(a)}
                onPress={() => navigation.push('Rent', { id: a.id })}
              />
              {a.practitioner !== member.id && (
                <Button
                  title="End agreement"
                  disabled={busy}
                  small
                  kind="text"
                  onPress={() =>
                    remove(
                      '/agreements/' + a.id,
                      'End this agreement?',
                      'Check pending payments first. Shared room access will end.',
                    )
                  }
                />
              )}
            </View>
          ))}
        </View>
      )}
    </Page>
  )
}
export function Staff({
  route: {
    params: { id },
  },
}: Props<'Staff'>) {
  const { team, practice, member } = useSpace(),
    m = team.find((v) => v.id === id)
  if (id && (!m || m.id === member.id || m.id === practice.founder))
    return (
      <Page title="Team">
        <Notice>
          <T>These permissions cannot be changed.</T>
        </Notice>
      </Page>
    )
  return <StaffForm m={m} />
}
function StaffForm({ m }: { m?: Row }) {
  const { practice } = useSpace()
  const {
    form: f,
    field,
    update,
    busy,
    error,
    warn,
    save,
    done,
  } = useDraft<Row>(() => ({ job: 'senior', name: '', email: '', terms: 'fixed', rate: '', ...m }))
  const external = f.job === 'independent'
  function submit() {
    try {
      if (!f.name.trim()) throw Error('Enter a team member’s name.')
      if (!m && !/^\S+@\S+\.\S+$/.test(f.email.trim())) throw Error('Enter a valid email address.')
      const body: Row = { job: f.job, name: f.name.trim() }
      if (m)
        Object.assign(body, {
          revision: f.revision,
          color: f.color,
          prescribe: f.job === 'junior' && !!f.prescribe,
          suspended: f.suspended,
          availability: f.job === 'secretary' ? null : f.availability,
        })
      else body.email = f.email.trim().toLowerCase()
      if (external) {
        const rate = parseUsd(f.rate.replace(',', '.'))
        if (rate == null || (f.terms === 'percentage' && rate > 10000))
          throw Error('Check the monthly amount or percentage.')
        Object.assign(body, { terms: f.terms, rate })
      }
      const submitChange = () =>
        void save(m ? '/members/' + m.id : '/invitations', body, m ? 'PUT' : 'POST', () => done())
      if (
        m &&
        (m.job !== f.job ||
          m.suspended !== f.suspended ||
          (!!f.prescribe && m.prescribe !== f.prescribe))
      )
        confirm(
          'Change team access?',
          f.name +
            ' will have ' +
            (f.suspended ? 'no clinic access.' : roles[f.job] + ' permissions.'),
          'Save access',
          submitChange,
        )
      else submitChange()
    } catch (e: any) {
      warn(e.message)
    }
  }
  return (
    <Page
      title={m ? 'Team member' : 'Invite teammate'}
      subtitle={practice.name}
      footer={
        <>
          <ErrorText error={error} />
          <Button
            busy={busy}
            title={m ? 'Save team member' : 'Create invitation'}
            onPress={submit}
          />
        </>
      }
    >
      <Field label="Full name" {...field('name')} autoCapitalize="words" maxLength={90} />
      {!m && (
        <Field
          label="Work email"
          keyboardType="email-address"
          {...field('email')}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={254}
        />
      )}
      <Picker
        label="Role"
        items={options(roles).filter(([k]) => !m || k !== 'independent')}
        value={f.job}
        onChange={(job) => update({ job })}
      />
      <T muted size={15}>
        {descriptions[f.job]}
      </T>
      {external && (
        <>
          <Picker
            label="Rent"
            value={f.terms}
            items={[
              ['fixed', 'Fixed monthly amount'],
              ['percentage', 'Percentage of receipts'],
            ]}
            onChange={(terms) => update({ terms, rate: '' })}
          />
          <Field
            label={f.terms === 'fixed' ? 'Monthly rent (USD)' : 'Percentage'}
            keyboardType="decimal-pad"
            {...field('rate')}
          />
        </>
      )}
      {!m ? (
        <Notice>
          <T>After saving, share the invitation from Team. Only the invited email can accept it.</T>
        </Notice>
      ) : (
        <>
          {f.job === 'junior' && (
            <Toggle
              label="Allow exercise prescriptions"
              value={f.prescribe}
              onChange={(prescribe) => update({ prescribe })}
            />
          )}
          {f.job !== 'secretary' && (
            <>
              <T weight={1}>Calendar color</T>
              <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
                {[...new Set([m.color, ...colors])].map((color, i) => (
                  <Tap
                    key={color}
                    label={'Color ' + (i + 1)}
                    selected={color === f.color}
                    style={{
                      borderRadius: 23,
                      width: 44,
                      height: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: color,
                    }}
                    onPress={() => update({ color })}
                  >
                    {color === f.color && <Check color="#fff" size={22} />}
                  </Tap>
                ))}
              </View>
              <Toggle
                label="Use clinic hours"
                detail={hoursText(practice.hours)}
                value={!f.availability}
                onChange={(v) => update({ availability: v ? null : practice.hours })}
              />
              {!!f.availability && (
                <WorkingHours
                  hours={f.availability}
                  change={(availability) => update({ availability })}
                />
              )}
            </>
          )}
          <Toggle
            label="Suspend account"
            detail="Stops access and new bookings. Existing records stay with the clinic."
            value={f.suspended}
            onChange={(suspended) => update({ suspended })}
          />
        </>
      )}
    </Page>
  )
}

function zoneChoices(zone: string) {
  const defaults = [
    zone,
    'UTC',
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    'Asia/Beirut',
    'Asia/Dubai',
    'Asia/Riyadh',
    'Europe/Paris',
    'Europe/London',
    'America/New_York',
    'America/Los_Angeles',
  ]
  try {
    return [...new Set([...defaults, ...Intl.supportedValuesOf('timeZone')])]
  } catch {
    return [...new Set(defaults)]
  }
}
export function Clinic() {
  const { practice: p } = useSpace(),
    q = useRead('/integrations')
  const {
    form: f,
    update,
    field,
    error,
    warn,
    busy,
    done,
    save,
  } = useDraft<Row>(() => ({ ...p, selected: '' }))
  const wa = q.data?.whatsapp
  function submit() {
    const { name, zone, revision, address, faq, phone, partnership, reminders, hours, selected } = f
    const reminder_hours = Number(f.reminder_hours)
    if (!name.trim()) return warn('Name the clinic.')
    if (!Number.isInteger(reminder_hours) || reminder_hours < 1 || reminder_hours > 168)
      return warn('Give between 1 and 168 hours of notice.')
    if (Object.values(hours).some((v: any) => v[0] >= v[1]))
      return warn('Check the opening and closing times.')
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone })
    } catch {
      return warn('Choose a valid time zone.')
    }
    const send = () =>
      void save(
        '/practice',
        {
          name,
          zone,
          revision,
          address,
          phone,
          faq,
          partnership,
          reminders,
          hours,
          reminder_hours,
          ...(selected ? { whatsapp_sender: selected } : {}),
        },
        'PUT',
        () => done(),
      )
    if (zone !== p.zone || !Object.keys(hours).length || (selected && selected !== wa?.number))
      confirm(
        'Update clinic settings?',
        'Check your time zone, availability and sender. These settings apply to the whole team.',
        'Save',
        send,
      )
    else send()
  }
  const choices = React.useMemo(() => zoneChoices(p.zone), [p.zone])
  return (
    <Page
      title="Clinic details"
      footer={
        <>
          <ErrorText error={error} />
          <Button title="Save clinic" busy={busy} onPress={submit} />
        </>
      }
    >
      <Field label="Clinic name" maxLength={90} {...field('name')} />
      <PhoneField value={f.phone} onChange={(phone) => update({ phone })} />
      <Field label="Address" maxLength={300} multi {...field('address')} />
      <Picker
        label="Time zone"
        searchable
        items={choices.map((z) => [z, z.replaceAll('_', ' ')])}
        value={f.zone}
        onChange={(zone) => update({ zone })}
      />
      {choices.length < 20 && (
        <Field
          label="Custom time zone"
          autoCorrect={false}
          autoCapitalize="none"
          {...field('zone')}
        />
      )}
      <Fold title="Opening hours" detail={Object.keys(f.hours).length + ' days'}>
        <WorkingHours hours={f.hours} change={(hours) => update({ hours })} />
      </Fold>
      <Title small>WhatsApp</Title>
      <ErrorText error={q.error} retry={q.refetch} />
      {wa ? (
        wa.connected || wa.options.length > 0 ? (
          <>
            <Picker
              label="Business sender"
              items={wa.options.map((v: Row) => [
                v.number,
                v.number,
                v.automated ? 'Reminders available' : 'Replies only',
              ])}
              placeholder="Choose an approved sender"
              value={f.selected || wa.number}
              onChange={(selected) => update({ selected })}
            />
            <T muted size={14}>
              Only approved business numbers connected to this clinic can send messages.
            </T>
          </>
        ) : (
          <Notice>
            <T>
              No WhatsApp number is connected. Phone follow-up remains available. Register a
              business sender through the clinic’s messaging provider first.
            </T>
          </Notice>
        )
      ) : (
        !q.error && <Loading />
      )}
      <Toggle
        label="Appointment reminders"
        detail={
          wa?.options.some((v: Row) => v.number === (f.selected || wa.number) && v.automated)
            ? 'For patients with contact permission.'
            : 'Delivery requires a verified sender and a reminder template.'
        }
        value={f.reminders}
        onChange={(reminders) => update({ reminders })}
      />
      {f.reminders && (
        <Field
          label="Hours before the appointment"
          keyboardType="number-pad"
          {...field('reminder_hours')}
        />
      )}
      <Field
        label="Answers to common questions"
        multi
        placeholder="Parking, directions and general clinic information"
        maxLength={1200}
        {...field('faq')}
      />
      <Field label="Partnership information" multi maxLength={1000} {...field('partnership')} />
      <T size={14} muted>
        Keep patient and clinical information out of automated responses.
      </T>
    </Page>
  )
}
function RoomForm({ room, close }: { room: Row; close: () => void }) {
  const [name, set] = useState(room.name || ''),
    [active, enable] = useState(room.active ?? true),
    [shared, share] = useState(room.shared ?? false)
  const { busy, save, error } = useSave()
  return (
    <View style={col}>
      <Field
        label="Room name"
        placeholder="Room name or number"
        value={name}
        onChangeText={set}
        maxLength={80}
      />
      <Toggle label="Available for bookings" value={active} onChange={enable} />
      <Toggle label="Share with linked practitioners" value={shared} onChange={share} />
      <ErrorText error={error} />
      <View style={row}>
        <Button title="Cancel" kind="text" disabled={busy} onPress={close} />
        <View style={grow}>
          <Button
            title="Save room"
            disabled={!name.trim()}
            busy={busy}
            onPress={() =>
              void save(
                '/rooms' + (room.id ? '/' + room.id : ''),
                { name, active, shared },
                room.id ? 'PUT' : 'POST',
                close,
              )
            }
          />
        </View>
      </View>
    </View>
  )
}
export function Rooms() {
  const q = useRead<Row[]>('/rooms'),
    refresh = useRefresh(q),
    [room, edit] = useState<Row | null>(null)
  return (
    <Page
      title="Treatment rooms"
      refresh={refresh}
      right={
        !room ? (
          <IconButton label="Add room" primary icon={Plus} onPress={() => edit({})} />
        ) : undefined
      }
    >
      <T muted>
        Choose a room when scheduling to avoid overlapping bookings. You can leave it blank if your
        clinic doesn’t assign rooms.
      </T>
      <ErrorText error={q.error} retry={q.refetch} />
      {room ? (
        <RoomForm room={room} close={() => edit(null)} />
      ) : q.data?.length ? (
        <View>
          {q.data.map((r) => (
            <Line
              key={r.id}
              title={r.name}
              icon={DoorOpen}
              sub={
                !r.active
                  ? 'Closed for bookings'
                  : r.shared
                    ? 'Shared with linked practitioners'
                    : 'Clinic only'
              }
              onPress={() => edit(r)}
            />
          ))}
        </View>
      ) : q.data ? (
        <Empty title="No rooms yet" icon={DoorOpen}>
          <Button title="Add room" kind="soft" onPress={() => edit({})} />
        </Empty>
      ) : (
        !q.error && <Loading />
      )}
    </Page>
  )
}

export function Security() {
  const { lock, toggleLock, email } = useSpace(),
    [error, warn] = useState('')
  return (
    <Page title="Security" subtitle={email}>
      <Toggle
        label="Lock on background"
        value={lock}
        detail="Require device authentication whenever you return to Kinefold."
        onChange={() =>
          void toggleLock().catch(() =>
            warn('Could not update the lock. Check your device settings.'),
          )
        }
      />
      <ErrorText error={error} />
      <T size={14} muted>
        After 15 minutes away, sign in again. Unsaved changes may be lost.
      </T>
      {hosted ? (
        <Verification auth={hosted} />
      ) : (
        <Notice>
          <T>Account verification is unavailable on the local test server.</T>
        </Notice>
      )}
    </Page>
  )
}
function Verification({ auth }: { auth: NonNullable<typeof hosted> }) {
  const [factors, list] = useState<Row[] | null>(null),
    [setup, start] = useState<Row | null>(null),
    [remove, choose] = useState<Row | null>(null),
    [code, enter] = useState('')
  const [error, warn] = useState(''),
    [busy, spin] = useState(false),
    working = useRef(false),
    draft = useRef('')
  async function act(fn: () => Promise<void>) {
    if (working.current) return
    working.current = true
    spin(true)
    warn('')
    try {
      await fn()
    } catch {
      warn('Verification could not be completed. Check your connection and code.')
    } finally {
      spin(false)
      working.current = false
    }
  }
  const reload = React.useCallback(async () => {
    const { data, error } = await auth.mfa.listFactors()
    if (error) throw error
    list(data.totp)
  }, [auth])
  const discard = React.useCallback(async () => {
    const id = draft.current
    if (!id) return
    draft.current = ''
    try {
      const { data } = await auth.mfa.listFactors()
      if (data?.all.some((f) => f.id === id && f.status === 'unverified'))
        await auth.mfa.unenroll({ factorId: id })
    } catch {
      /* Only verified factors grant access. */
    }
  }, [auth])
  useEffect(() => {
    void Promise.resolve()
      .then(reload)
      .catch(() => warn('Could not check authenticator settings.'))
    return () => {
      void discard()
    }
  }, [reload, discard])
  async function begin() {
    const { data, error } = await auth.mfa.enroll({
      factorType: 'totp',
      issuer: 'Kinefold',
      friendlyName: 'Kinefold ' + Date.now(),
    })
    if (error) throw error
    draft.current = data.id
    start(data)
  }
  async function verify() {
    const id = setup?.id || remove?.id
    const result = await auth.mfa.challengeAndVerify({ factorId: id, code })
    if (result.error) throw result.error
    if (remove) {
      const { error } = await auth.mfa.unenroll({ factorId: id })
      if (error) throw error
      await auth.refreshSession()
    }
    draft.current = ''
    start(null)
    choose(null)
    enter('')
    await reload()
  }
  return (
    <View style={col}>
      <Title small>Two-step verification</Title>
      <ErrorText error={error} retry={!factors ? () => void act(reload) : undefined} />
      {setup || remove ? (
        <>
          {setup ? (
            <>
              <T>
                In an authenticator app, add a time-based key for Kinefold. Keep this setup key
                private.
              </T>
              <Notice>
                <T selectable weight={2}>
                  {setup.totp.secret}
                </T>
              </Notice>
            </>
          ) : (
            <T>
              Confirm your identity to remove this authenticator. If this is your only factor, the
              next sign-in will require just your password.
            </T>
          )}
          <Field
            label="Six-digit authenticator code"
            value={code}
            onChangeText={(v) => enter(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={6}
          />
          <Button
            title={remove ? 'Verify and remove' : 'Enable verification'}
            disabled={code.length !== 6}
            busy={busy}
            onPress={() => void act(verify)}
          />
          <Button
            kind="text"
            disabled={busy}
            title="Cancel"
            onPress={() => {
              void discard()
              start(null)
              choose(null)
              enter('')
              warn('')
            }}
          />
        </>
      ) : factors ? (
        factors.length ? (
          <>
            {factors.map((f, i) => (
              <Line
                key={f.id}
                title={f.friendly_name || 'Authenticator ' + (i + 1)}
                icon={ShieldCheck}
                sub="Verified"
                trailing={
                  <IconButton
                    icon={Trash2}
                    label="Remove authenticator"
                    disabled={busy}
                    onPress={() => choose(f)}
                  />
                }
              />
            ))}
          </>
        ) : (
          <>
            <T muted>Use an authenticator code in addition to your password when signing in.</T>
            <Button
              title="Set up authenticator"
              kind="soft"
              icon={LockKeyhole}
              busy={busy}
              onPress={() => void act(begin)}
            />
          </>
        )
      ) : (
        !error && <Loading />
      )}
    </View>
  )
}
