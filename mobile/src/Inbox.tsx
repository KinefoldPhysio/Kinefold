import React, { useState, useMemo, useEffect } from 'react'
import { View, Linking } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import { SwipeTabPager } from './SwipeTabPager'
import {
  MessageCircle,
  Phone,
  Send,
  CalendarClock,
  Check,
  Headset,
  MessagesSquare,
  UserRound,
  Plus,
} from 'lucide-react-native'
import {
  Page,
  Button,
  T,
  Line,
  Title,
  Finder,
  Picker,
  Field,
  ErrorText,
  Loading,
  IconButton,
  Toggle,
  Fold,
  Empty,
  Notice,
  DateField,
  Avatar,
} from './ui'
import { confirm, row, grow, col, noticeAlert } from './controls'
import { usePeople, useNav, useRead, useSave, useGuard, useRefresh, useSpace } from './data'
import { duration, ampm } from '../../src/lib/schedule.js'
import { useTheme } from './palette'
import { join, when, matches, shortDate } from './logic'
import { Slots } from './Schedule'
import type { Row, Props, Booking } from './types'
const requestName = (r: Row) => (r.kind === 'cancel' ? 'Cancellation' : 'Reschedule')

export function Inbox({ route }: { route?: Props<'Inbox'>['route'] }) {
  const nav = useNav(),
    c = useTheme(),
    { practice, zone, rights } = useSpace()
  const box = useRead('/inbox', 12000),
    records = usePeople(),
    refresh = useRefresh(box, records)
  const [filter, select] = useState('all'),
    [query, set] = useState(''),
    [newChat, pick] = useState(false)
  const threads = useMemo(() => {
    const found = new Map<string, Row>()
    for (const r of box.data?.pending ?? [])
      found.set(r.patient_id, {
        label: requestName(r) + ' requested',
        detail: when(r.previous_start, zone),
        important: true,
      })
    for (const f of box.data?.failures ?? [])
      if (!found.has(f.patient_id))
        found.set(f.patient_id, { label: 'Check delivery', detail: f.state, important: true })
    for (const t of box.data?.threads ?? [])
      if (!found.has(t.patient_id))
        found.set(t.patient_id, {
          label: t.needs_reply
            ? 'Reply needed'
            : t.takeover
              ? 'Staff handling'
              : t.body || 'Appointment contact',
          important: t.needs_reply,
        })
    return Array.from(found).filter(([id]) => {
      const p = records.people.get(id)
      return p && matches(p, query)
    })
  }, [box.data, records.people, zone, query])
  const info = box.data?.connected
    ? box.data.automated && practice.reminders
      ? 'WhatsApp reminders ' + practice.reminder_hours + 'h before visits'
      : 'WhatsApp connected'
    : 'Calls and appointment changes'
  return (
    <Page
      root={!route}
      title="Messages"
      subtitle={box.data ? info : ''}
      refresh={refresh}
      right={
        <IconButton icon={Plus} label="Find a patient" primary onPress={() => pick((v) => !v)} />
      }
    >
      {newChat && (
        <Picker
          label="Patient"
          placeholder="Find patient by name or phone"
          items={Array.from(records.people.values())
            .filter((p) => !p.archived)
            .map((p) => [p.id, p.name, p.phone])}
          searchable
          onChange={(id) => {
            pick(false)
            nav.push('Conversation', { id })
          }}
        />
      )}
      <Finder value={query} onChange={set} placeholder="Search conversations" />
      <SwipeTabPager
        label="Messages filter"
        items={[
          ['all', 'All messages'],
          ['open', 'Needs attention'],
        ]}
        value={filter}
        onChange={select}
        renderBelowTabBar={
          box.error || records.error ? (
            <ErrorText error={box.error || records.error} retry={refresh.onRefresh} />
          ) : undefined
        }
        renderPage={(pageKey) => {
          const list = threads.filter(([, t]) => pageKey === 'all' || t.important)
          if (!box.data || !records.data) return !(box.error || records.error) ? <Loading /> : null
          return list.length ? (
            <View>
              {list.map(([id, t]) => {
                const p = records.people.get(id)!
                return (
                  <Line
                    key={id}
                    title={p.name}
                    sub={join(t.label, t.detail)}
                    leading={<Avatar name={p.name} />}
                    trailing={t.important ? <MessageCircle size={20} color={c.brand} /> : undefined}
                    onPress={() => nav.push('Conversation', { id })}
                  />
                )
              })}
            </View>
          ) : (
            <Empty
              icon={MessagesSquare}
              title={
                query ? 'No matches' : pageKey === 'open' ? 'All caught up' : 'No messages yet'
              }
              detail={
                query
                  ? 'Try a different name or phone number.'
                  : 'Use the plus button to record a phone call or review a patient’s messages.'
              }
            />
          )
        }}
      />
      {rights.admin && box.data && !box.data.connected && (
        <Line
          icon={Headset}
          title="WhatsApp is off"
          sub="Review your clinic’s sending number"
          onPress={() => nav.push('Clinic')}
        />
      )}
    </Page>
  )
}
function Review({ r, a }: { r: Row; a?: Booking }) {
  const { zone, today, rights, member } = useSpace(),
    { save, error, busy } = useSave()
  const [day, date] = useState(r.selected?.day || today),
    [time, pick] = useState(r.selected?.time || ''),
    [agreed, agree] = useState(false)
  const move = r.kind === 'reschedule',
    known = !!time && r.selected?.day === day && r.selected?.time === time
  function decide(approve: boolean) {
    const target = move ? shortDate(day) + ' at ' + ampm(time) : 'the cancellation'
    confirm(
      approve ? 'Approve this request?' : 'Decline this request?',
      approve
        ? 'Confirm ' + target + '. A WhatsApp reply may be queued.'
        : 'Keep the current appointment. A WhatsApp reply may be queued.',
      approve ? 'Approve' : 'Decline',
      () =>
        void save(
          '/requests/' + r.id + '/decision',
          {
            approve,
            version: r.version,
            ...(approve && move ? { selected: { day, time }, agreed } : {}),
          },
          'POST',
          (result) =>
            noticeAlert(
              result.queued ? 'Reply queued' : 'Follow up by phone',
              result.queued
                ? 'Check the conversation for delivery status.'
                : 'No reply was sent automatically.',
            ),
        ),
      true,
    )
  }
  return (
    <Notice>
      <T weight={2}>{requestName(r)} requested</T>
      <T muted>{when(r.previous_start, zone)}</T>
      {(rights.desk || a?.practitioner === member.id) && a ? (
        <>
          {move && (
            <>
              {r.selected && (
                <T>
                  Requested {shortDate(r.selected.day)} at {ampm(r.selected.time)}
                </T>
              )}
              <DateField
                label="New date"
                min={today}
                value={day}
                onChange={(d) => {
                  date(d)
                  pick('')
                  agree(false)
                }}
              />
              <Slots
                form={{ ...a, day, time, duration: duration(a) }}
                id={a.id}
                pick={(v) => {
                  pick(v)
                  agree(false)
                }}
              />
              {!known && (
                <Toggle value={agreed} onChange={agree} label="Patient agreed to this time" />
              )}
            </>
          )}
          <ErrorText error={error} />
          <View style={row}>
            <View style={grow}>
              <Button
                small
                kind="soft"
                disabled={busy}
                title="Decline"
                onPress={() => decide(false)}
              />
            </View>
            <View style={grow}>
              <Button
                small
                disabled={move && (!time || (!known && !agreed))}
                busy={busy}
                title="Approve"
                onPress={() => decide(true)}
              />
            </View>
          </View>
        </>
      ) : (
        <T>Reception or the appointment’s practitioner can review this request.</T>
      )}
    </Notice>
  )
}
export function Conversation({
  route: {
    params: { id },
  },
}: Props<'Conversation'>) {
  const nav = useNav(),
    { zone, team, rights, member } = useSpace(),
    c = useTheme(),
    records = usePeople(),
    person = records.people.get(id)
  const q = useRead('/inbox/' + id, 5000),
    refresh = useRefresh(q, records),
    { save, busy, error } = useSave(),
    [text, write] = useState('')
  const [count, show] = useState(12),
    focused = useIsFocused()
  useGuard(!!text.trim(), busy)
  const refreshThread = q.refetch
  useEffect(() => {
    if (!focused) return
    const timer = setInterval(() => void refreshThread(), 30000)
    return () => clearInterval(timer)
  }, [refreshThread, focused])
  const data = q.data,
    chat = data?.chat,
    pending: Row[] = data?.requests.filter((r: Row) => r.state === 'pending') ?? []
  const allowed = data?.connected && data.eligible && chat?.recent
  function act(action: string) {
    const post = () =>
      void save(
        '/inbox/' + id,
        { action, ...(action === 'reply' ? { text: text.trim() } : {}) },
        'POST',
        () => {
          if (action === 'reply') write('')
        },
      )
    if (action === 'reply')
      return confirm(
        'Queue WhatsApp reply?',
        'Send an administrative message to ' +
          person?.name +
          '. This pauses automatic replies until you resume them.',
        'Queue reply',
        post,
      )
    if (action === 'call')
      return confirm(
        'Record a phone follow-up?',
        'Use this after you have contacted the patient.',
        'Record call',
        post,
      )
    post()
  }
  function request(a: Booking, kind: string) {
    confirm(
      'Record ' + requestName({ kind }).toLowerCase() + ' request?',
      'The appointment stays on the calendar until staff review the request.',
      'Record',
      () => void save('/appointments/' + a.id + '/request', { version: a.version, kind }),
    )
  }
  const issue = records.error || q.error
  return (
    <Page
      title={person?.name || 'Conversation'}
      subtitle={person?.phone || 'Phone follow-up'}
      refresh={refresh}
      right={
        person?.phone ? (
          <IconButton
            label="Call patient"
            icon={Phone}
            onPress={() => {
              const tel = person.phone.replace(/[^0-9+]/g, '')
              if (tel)
                void Linking.openURL('tel:' + tel).catch(() => noticeAlert('Could not open phone'))
            }}
          />
        ) : undefined
      }
    >
      <ErrorText error={issue} retry={refresh.onRefresh} />
      {data && person ? (
        <>
          <Line
            title="Patient profile"
            icon={UserRound}
            onPress={() => nav.push('Patient', { id })}
          />
          {pending.map((r) => (
            <Review
              key={r.id + r.version}
              r={r}
              a={data.appointments.find((a: Booking) => a.id === r.appointment_id)}
            />
          ))}
          <Fold title="Phone follow-up" icon={CalendarClock} initial={!data.messages.length}>
            <Button
              title="Record completed call"
              disabled={busy}
              kind="soft"
              onPress={() => act('call')}
              icon={Phone}
            />
            {data.appointments
              .filter(
                (a: Booking) =>
                  !pending.some((r) => r.appointment_id === a.id) &&
                  (rights.desk || a.practitioner === member.id),
              )
              .map((a: Booking) => (
                <View style={col} key={a.id}>
                  <Line
                    title={when(a.starts_at, zone)}
                    sub={a.service}
                    onPress={() => nav.push('Appointment', { id: a.id })}
                  />
                  <View style={row}>
                    <Button
                      small
                      kind="soft"
                      title="Reschedule request"
                      disabled={busy}
                      onPress={() => request(a, 'reschedule')}
                    />
                    <Button
                      small
                      kind="text"
                      title="Cancellation"
                      disabled={busy}
                      onPress={() => request(a, 'cancel')}
                    />
                  </View>
                </View>
              ))}
          </Fold>
          <Title small>Activity</Title>
          {data.messages.length > count && (
            <Button
              kind="text"
              small
              title="Show earlier messages"
              onPress={() => show((v) => v + 20)}
            />
          )}
          {!data.messages.length && <T muted>Calls and appointment messages appear here.</T>}
          {data.messages.slice(-count).map((m: Row) => {
            const incoming = m.direction === 'in',
              author = incoming
                ? person.name
                : m.actor
                  ? team.find((t) => t.id === m.actor)?.name || 'Staff'
                  : 'Assistant'
            return (
              <View
                key={m.id}
                style={{
                  alignSelf: incoming ? 'flex-start' : 'flex-end',
                  backgroundColor: incoming ? c.wash : c.mint,
                  borderRadius: 17,
                  padding: 13,
                  gap: 5,
                  maxWidth: '91%',
                }}
              >
                <T size={13} weight={2}>
                  {author}
                </T>
                <T>{m.content || m.body}</T>
                <T muted size={12}>
                  {join(when(m.created_at, zone), m.state)}
                </T>
              </View>
            )
          })}
          <ErrorText error={error} />
          {chat?.needs_reply && (
            <Button
              kind="soft"
              icon={Check}
              title="Mark handled"
              disabled={busy}
              onPress={() => act('handled')}
            />
          )}
          {data.connected && (
            <Line
              icon={Headset}
              sub={chat?.takeover ? 'Automatic replies paused' : 'Automatic replies enabled'}
              title={chat?.takeover ? 'Resume assistant' : 'Take over conversation'}
              disabled={busy}
              onPress={() => act(chat?.takeover ? 'resume' : 'takeover')}
            />
          )}
          {allowed ? (
            <>
              <Field
                label="WhatsApp reply"
                placeholder="Appointment details only"
                multi
                maxLength={1200}
                value={text}
                onChangeText={write}
              />
              <Button
                title="Send reply"
                icon={Send}
                disabled={!text.trim()}
                busy={busy}
                onPress={() => act('reply')}
              />
            </>
          ) : (
            <T muted>
              {!data.connected
                ? 'WhatsApp is off. Calls and scheduling still work.'
                : !data.eligible
                  ? 'Check contact consent and the patient’s international phone number.'
                  : 'A message from this patient in the last 24 hours is required for a WhatsApp reply.'}
            </T>
          )}
          {data.requests.length > pending.length && (
            <Fold title="Past requests">
              {data.requests
                .filter((r: Row) => r.state !== 'pending')
                .map((r: Row) => (
                  <Line
                    key={r.id}
                    title={requestName(r) + ', ' + r.state}
                    sub={when(r.previous_start, zone)}
                  />
                ))}
            </Fold>
          )}
        </>
      ) : (
        !issue && <Loading />
      )}
    </Page>
  )
}
