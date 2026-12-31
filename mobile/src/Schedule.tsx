import { boundedDate } from '../../src/lib/date-selection.js'
import { Reveal } from './Reveal'
import { SwipeTabPager } from './SwipeTabPager'
import React, { useState, useMemo, useRef, useEffect } from 'react'
import { View, ScrollView, Linking, StyleSheet, useWindowDimensions } from 'react-native'
import {
  CalendarPlus,
  UserPlus,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  Clock3,
  UserRound,
  Check,
  CheckCheck,
  FilePenLine,
  Phone,
  MessageSquare,
  Plus,
  CalendarClock,
  SlidersHorizontal,
} from 'lucide-react-native'
import { dateKey, formatDate, weekDates } from '../../src/lib/dates.js'
import {
  ampm,
  timeOf,
  duration,
  calendarDates,
  movePeriod,
  statusLabels,
  inactive,
} from '../../src/lib/schedule.js'
import { clinicianList } from '../../src/lib/roles.js'
import { useSpace, useRead, useSave, useNav, useDraft, usePeople, useRefresh } from './data'
import { useTheme, buzz } from './palette'
import { join, shortDate, when, tone, isClinician, appointmentDraft, bookingBody } from './logic'
import {
  Page,
  Button,
  IconButton,
  T,
  Title,
  Tap,
  Line,
  Picker,
  Segment,
  Notice,
  Empty,
  ErrorText,
  Loading,
  Field,
  DateField,
  Fade,
  Toggle,
  Fold,
  Facts,
  Avatar,
  Hairline,
} from './ui'
import { confirm, grow, row, col, options, noticeAlert } from './controls'
import type { Row, Booking, DayData, CalendarData, Patient, Props } from './types'
import { GoogleLink, ExternalEvents } from './Google'

const status = statusLabels as Record<string, string>
const dayHeading = (day: string) => formatDate(day, { weekday: 'long', month: 'short' })
function AgendaItem({
  item,
  person,
  next = false,
  calendar = false,
}: {
  item: Booking
  person?: Patient
  next?: boolean
  calendar?: boolean
}) {
  const c = useTheme(),
    nav = useNav(),
    { zone, team } = useSpace()
  const { bg, fg } = tone(item.status, c.dark)
  const label = person?.name || item.service
  const hour = ampm(timeOf(item.starts_at, zone))
  const therapist = team.find((t) => t.id === item.practitioner)?.name
  const small = useWindowDimensions().width < 370
  return (
    <Tap
      label={join(hour, label, status[item.status])}
      onPress={() => nav.push('Appointment', { id: item.id })}
      style={[
        row,
        { alignItems: 'flex-start', gap: small ? 9 : 14, paddingVertical: calendar ? 4 : 7 },
      ]}
    >
      <View style={{ width: small ? 63 : 72, paddingTop: calendar ? 12 : 8, gap: 3 }}>
        <T weight={2} size={small ? 14 : 15} style={{ fontVariant: ['tabular-nums'] }}>
          {hour}
        </T>
        <T muted size={13}>
          {duration(item)} min
        </T>
      </View>
      <View
        style={[
          grow,
          {
            gap: 4,
            backgroundColor: calendar ? bg : next ? c.mint : c.paper,
            borderRadius: calendar || next ? 15 : 0,
            padding: calendar || next ? 13 : 0,
            paddingVertical: calendar || next ? 12 : 9,
            borderBottomColor: c.rule,
            borderBottomWidth: calendar || next ? 0 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        {next && (
          <T size={13} color={c.brand} weight={2}>
            Up next
          </T>
        )}
        <View style={[row, { gap: 4 }]}>
          <T
            size={17}
            color={calendar ? fg : c.ink}
            weight={2}
            style={[grow, inactive(item) && { textDecorationLine: 'line-through' }]}
          >
            {label}
          </T>
          <ChevronRight size={17} color={calendar ? fg : c.muted} />
        </View>
        <T size={14} color={calendar ? fg : c.muted}>
          {join(person && item.service, therapist)}
        </T>
        <T size={13} weight={1} color={calendar ? fg : c.muted}>
          {status[item.status]}
        </T>
      </View>
    </Tap>
  )
}
export function Day() {
  const { team, member, today, rights, zone } = useSpace(),
    nav = useNav(),
    c = useTheme()
  const q = useRead<DayData>('/day', 15000),
    roster = usePeople(),
    refresh = useRefresh(q, roster)
  const [filter, set] = useState(rights.clinical ? 'mine' : 'all')
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const refreshDay = q.refetch,
    loadedDate = q.data?.today
  useEffect(() => {
    if (loadedDate && loadedDate !== today) void refreshDay()
  }, [today, loadedDate, refreshDay])
  const onDuty = (a: Row) => filter === 'all' || a.practitioner === member.id
  const data = q.data,
    people = roster.people
  const schedule = data?.appointments.filter(onDuty) || []
  const active = schedule.filter((a) => a.patient_id && !inactive(a))
  const coming = active.filter((a) => Date.parse(a.ends_at) > now && a.status !== 'completed')
  const open = (a: Row) => nav.push('Appointment', { id: a.id })
  const name = (a: Row) => people.get(a.patient_id)?.name || a.service || 'Patient'
  const tasks: Array<[string, Row[], (a: Row) => void, (a: Row) => string]> = data
    ? [
        [
          'Appointment changes',
          data.changes.filter(onDuty),
          (a) => nav.push('Conversation', { id: a.patient_id }),
          (a) => (a.kind === 'cancel' ? 'Cancellation request' : 'Reschedule request'),
        ],
        [
          'Replies needed',
          data.replies,
          (a) => nav.push('Conversation', { id: a.patient_id }),
          () => 'Open conversation',
        ],
        [
          'Missing notes',
          data.missing,
          (a) => nav.push('Note', { patient: a.patient_id, appointment: a.id }),
          (a) => when(a.starts_at, zone),
        ],
        [
          'Unfinished notes',
          data.drafts,
          (a) => nav.push('Note', { patient: a.patient_id, id: a.id }),
          (a) => shortDate(a.session_date),
        ],
        [
          'Follow-ups due',
          data.due,
          (a) => nav.push('Patient', { id: a.patient_id }),
          (a) => shortDate(a.follow_up),
        ],
        ['Update attendance', data.overdue.filter(onDuty), open, (a) => when(a.starts_at, zone)],
        ['Confirm visits', data.pending.filter(onDuty), open, (a) => when(a.starts_at, zone)],
        [
          'Inventory',
          data.stock,
          (a) => nav.push('Stock', { item: a }),
          (a) => a.quantity + ' ' + a.unit,
        ],
        ['Expenses due', data.bills, () => nav.push('Expenses'), (a) => shortDate(a.next_due)],
        [
          'Rent for review',
          data.rent,
          (a) => nav.push('Rent', { id: a.id }),
          (a) => shortDate(a.month),
        ],
      ]
    : []
  const pending = tasks.filter(([, items]) => items.length)
  return (
    <Page
      root
      title="My Day"
      subtitle={dayHeading(today)}
      refresh={refresh}
      right={
        <View style={[row, { gap: 8 }]}>
          {member.job !== 'junior' && (
            <IconButton
              icon={UserPlus}
              label="New patient"
              onPress={() => nav.push('Intake', {})}
            />
          )}
          <IconButton
            icon={CalendarPlus}
            primary
            label="New appointment"
            onPress={() => nav.push('Appointment', {})}
          />
        </View>
      }
    >
      {rights.desk && rights.clinical && clinicianList(team).length > 1 ? (
        <SwipeTabPager
          label="My Day schedule filter"
          value={filter}
          items={[
            ['mine', 'My schedule'],
            ['all', 'Clinic schedule'],
          ]}
          onChange={set}
          gap={16}
          renderPage={(pageKey) => {
            const pageSchedule =
              data?.appointments.filter((a) => pageKey === 'all' || a.practitioner === member.id) ||
              []
            const pageActive = pageSchedule.filter((a) => a.patient_id && !inactive(a))
            const pageComing = pageActive.filter(
              (a) => Date.parse(a.ends_at) > now && a.status !== 'completed',
            )
            return (
              <View>
                <Title
                  right={
                    data ? (
                      <T size={14} muted>
                        {pageComing.length} of {pageActive.length} left
                      </T>
                    ) : undefined
                  }
                >
                  Today’s schedule
                </Title>
                <ErrorText error={q.error || roster.error} retry={refresh.onRefresh} />
                {data && roster.data ? (
                  <View>
                    {pageSchedule.map((a) => (
                      <AgendaItem
                        key={a.id}
                        item={a}
                        person={people.get(a.patient_id || '')}
                        next={a === pageComing[0]}
                      />
                    ))}
                    {!pageSchedule.length && (
                      <Empty
                        title="Your day is open"
                        icon={CalendarDays}
                        detail="Appointments and blocked time will appear here."
                      >
                        <Button
                          title="Add appointment"
                          kind="text"
                          icon={Plus}
                          onPress={() => nav.push('Appointment', {})}
                        />
                      </Empty>
                    )}
                  </View>
                ) : (
                  !q.error && !roster.error && <View style={{ height: 156 }} />
                )}
              </View>
            )
          }}
        />
      ) : (
        <View>
          <Title
            right={
              data ? (
                <T size={14} muted>
                  {coming.length} of {active.length} left
                </T>
              ) : undefined
            }
          >
            Today’s schedule
          </Title>
          <ErrorText error={q.error || roster.error} retry={refresh.onRefresh} />
          {data && roster.data ? (
            <View>
              {schedule.map((a) => (
                <AgendaItem
                  key={a.id}
                  item={a}
                  person={people.get(a.patient_id || '')}
                  next={a === coming[0]}
                />
              ))}
              {!schedule.length && (
                <Empty
                  title="Your day is open"
                  icon={CalendarDays}
                  detail="Appointments and blocked time will appear here."
                >
                  <Button
                    title="Add appointment"
                    kind="text"
                    icon={Plus}
                    onPress={() => nav.push('Appointment', {})}
                  />
                </Empty>
              )}
            </View>
          ) : (
            !q.error && !roster.error && <View style={{ height: 156 }} />
          )}
        </View>
      )}
      {rights.clinical && <ExternalEvents from={today} to={today} people={people} />}
      {data && (
        <View>
          <Title>Needs attention</Title>
          {!pending.length ? (
            <View style={[row, { paddingVertical: 18 }]}>
              <CheckCheck color={c.brand} size={20} />
              <T muted>All caught up for now.</T>
            </View>
          ) : (
            pending.map(([label, items, go, caption], index) => (
              <Fold
                key={label}
                initial={index === 0 && items.length <= 4}
                title={label}
                detail={String(items.length)}
              >
                {items.map((a, i) => (
                  <Line
                    key={(a.id || a.patient_id) + i}
                    title={a.name || a.title || name(a)}
                    sub={caption(a)}
                    onPress={() => go(a)}
                  />
                ))}
              </Fold>
            ))
          )}
        </View>
      )}
    </Page>
  )
}
function Grid({
  day,
  set,
  view,
  items,
}: {
  day: string
  set: (s: string) => void
  view: string
  items: Booking[]
}) {
  const c = useTheme(),
    { zone, today } = useSpace()
  const days = view === 'month' ? calendarDates(day, view) : weekDates(day)
  const counts = new Map<string, Booking[]>()
  for (const a of items) {
    const key = dateKey(a.starts_at, zone)
    if (!counts.has(key)) counts.set(key, [])
    counts.get(key)!.push(a)
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((name, i) => (
        <T
          key={i}
          muted
          weight={1}
          size={13}
          style={{ width: '14.2857%', textAlign: 'center', marginBottom: 6 }}
        >
          {name}
        </T>
      ))}
      {days.map((d) => {
        const chosen = d === day,
          list = counts.get(d) || []
        return (
          <View key={d} style={{ width: '14.2857%' }}>
            <Tap
              label={dayHeading(d) + ', ' + list.length + ' appointments'}
              selected={chosen}
              onPress={() => {
                buzz()
                set(d)
              }}
              style={{ alignItems: 'center', height: 52, gap: 4 }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: chosen ? c.solid : d === today ? c.mint : 'transparent',
                  borderRadius: 19,
                }}
              >
                <T
                  weight={chosen || today === d ? 2 : 1}
                  color={
                    chosen
                      ? 'white'
                      : today === d
                        ? c.brand
                        : d.slice(0, 7) === day.slice(0, 7)
                          ? c.ink
                          : c.muted
                  }
                  size={16}
                >
                  {Number(d.slice(8))}
                </T>
              </View>
              <View style={[row, { gap: 2 }]}>
                {list.slice(0, 3).map((a) => (
                  <View
                    key={a.id}
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: tone(a.status, c.dark).fg,
                    }}
                  />
                ))}
              </View>
            </Tap>
          </View>
        )
      })}
    </View>
  )
}
export function Calendar() {
  const { today, team, zone, rights } = useSpace(),
    nav = useNav(),
    c = useTheme()
  const [day, setDay] = useState(today),
    [mode, change] = useState('day'),
    [provider, filter] = useState(''),
    [show, optionsOpen] = useState(false)
  const range = mode === 'month' ? calendarDates(day, mode) : weekDates(day)
  const select=(key:string)=>setDay(boundedDate(key))
  const from = boundedDate(range[0]),
    to = boundedDate(range.at(-1)!)
  const q = useRead<CalendarData>('/calendar?from=' + from + '&to=' + to),
    roster = usePeople()
  const refresh = useRefresh(q, roster)
  const list = useMemo(
    () => q.data?.appointments.filter((a) => !provider || a.practitioner === provider) || [],
    [q.data, provider],
  )
  const staff = clinicianList(team) as typeof team
  return (
    <Page
      root
      title="Calendar"
      subtitle={zone}
      refresh={refresh}
      right={
        <View style={[row, { gap: 6 }]}>
          <IconButton label="Today" icon={CalendarDays} onPress={() => select(today)} />
          <IconButton
            primary
            icon={Plus}
            label="New appointment"
            onPress={() => nav.push('Appointment', { day })}
          />
        </View>
      }
    >
      <SwipeTabPager
        label="Calendar view"
        value={mode}
        onChange={change}
        items={options({ day: 'Day', week: 'Week', month: 'Month' })}
        gap={14}
        renderPage={(pageMode) => {
          const pageDays = pageMode === 'week' ? weekDates(day) : [day]
          return (
            <View style={{ gap: 14 }}>
              <View>
                <View style={[row, { gap: 0 }]}>
                  <IconButton
                    label="Previous period"
                    icon={ChevronLeft}
                    plain
                    disabled={boundedDate(movePeriod(day,pageMode,-1))===day}
                    onPress={() => select(movePeriod(day, pageMode, -1))}
                  />
                  <View style={grow}>
                    <DateField
                      label="Go to date"
                      display={formatDate(day, { day: undefined, year: 'numeric' })}
                      value={day}
                      onChange={select}
                    />
                  </View>
                  <IconButton
                    label="Next period"
                    icon={ChevronRight}
                    plain
                    disabled={boundedDate(movePeriod(day,pageMode,1))===day}
                    onPress={() => select(movePeriod(day, pageMode, 1))}
                  />
                  {rights.desk && staff.length > 1 && (
                    <IconButton
                      label="Filter practitioner"
                      icon={SlidersHorizontal}
                      plain={!provider}
                      onPress={() => optionsOpen(!show)}
                    />
                  )}
                </View>
                <Reveal open={show}>
                  <Picker
                    label="Practitioner"
                    items={[
                      ['', 'All practitioners'],
                      ...staff.map((t) => [t.id, t.name] as [string, string]),
                    ]}
                    value={provider}
                    onChange={filter}
                  />
                </Reveal>
              </View>
              <Grid day={day} view={pageMode} set={select} items={list} />
              <Hairline />
              <ErrorText error={q.error || roster.error} retry={refresh.onRefresh} />
              <View>
                {pageDays.map((d) => {
                  const items = list.filter((a) => dateKey(a.starts_at, zone) === d)
                  return (
                    <View key={d} style={{ minHeight: pageMode === 'week' ? 60 : 125 }}>
                      <View style={[row, { marginBottom: 6 }]}>
                        <T size={18} weight={2} style={grow} color={d === today ? c.brand : c.ink}>
                          {dayHeading(d)}
                        </T>
                        <IconButton
                          label={'Book ' + dayHeading(d)}
                          icon={CalendarPlus}
                          plain
                          onPress={() => nav.push('Appointment', { day: d })}
                        />
                      </View>
                      {items.map((a) => (
                        <AgendaItem
                          key={a.id}
                          item={a}
                          person={roster.people.get(a.patient_id || '')}
                          calendar
                        />
                      ))}
                      {q.data &&
                        !items.length &&
                        (pageMode === 'week' ? (
                          <T muted size={14}>
                            No appointments
                          </T>
                        ) : (
                          <Empty
                            title="No appointments"
                            detail="Choose a time to book a visit or block your calendar."
                            icon={Clock3}
                          >
                            <Button
                              title="New appointment"
                              kind="text"
                              icon={Plus}
                              onPress={() => nav.push('Appointment', { day: d })}
                            />
                          </Empty>
                        ))}
                    </View>
                  )
                })}
              </View>
              {rights.clinical && (
                <ExternalEvents
                  from={pageMode === 'week' ? from : day}
                  to={pageMode === 'week' ? to : day}
                  people={roster.people}
                />
              )}
            </View>
          )
        }}
      />
    </Page>
  )
}

export function Slots({ form, id, pick }: { form: Row; id?: string; pick: (v: string) => void }) {
  const { today, zone } = useSpace(),
    c = useTheme()
  const { day, practitioner, room_id, patient_id, time } = form
  const length = Number(form.duration)
  const valid =
    day >= today && !!practitioner && Number.isInteger(length) && length >= 5 && length <= 480
  const params = new URLSearchParams({ from: day, practitioner, duration: String(length) })
  if (id) params.set('except', id)
  if (room_id) params.set('room_id', room_id)
  if (patient_id) params.set('patient_id', patient_id)
  const q = useRead<{ time: string }[]>(valid ? '/slots?' + params.toString() : null, 10000)
  const strip = useRef<React.ComponentRef<typeof ScrollView>>(null)
  useEffect(() => {
    const i = q.data?.findIndex((x) => x.time === time) ?? -1
    strip.current?.scrollTo({ x: Math.max(0, i * 100 - 100), animated: false })
  }, [q.data, time])
  return (
    <View style={{ gap: 7 }}>
      <T weight={1} size={15}>
        Available times
      </T>
      <View style={{ minHeight: 48, justifyContent: 'center' }}>
        {!valid ? (
          <T muted size={14}>
            Choose a future date and a valid duration.
          </T>
        ) : q.error ? (
          <Button
            small
            kind="soft"
            title="Retry available times"
            onPress={() => void q.refetch()}
          />
        ) : q.data?.length ? (
          <ScrollView
            ref={strip}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 8 }}
          >
            {q.data.map((s) => (
              <Tap
                key={s.time}
                selected={time === s.time}
                onPress={() => {
                  buzz()
                  pick(s.time)
                }}
                style={{
                  backgroundColor: s.time === time ? c.solid : c.wash,
                  width: 92,
                  minHeight: 46,
                  borderRadius: 15,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T weight={1} size={15} color={s.time === time ? 'white' : c.ink}>
                  {ampm(s.time)}
                </T>
              </Tap>
            ))}
          </ScrollView>
        ) : (
          <T size={14} muted>
            {q.data ? 'No remaining openings. Try a different date.' : zone}
          </T>
        )}
      </View>
    </View>
  )
}
function Editor({
  item,
  params,
  people,
  rooms,
}: {
  item?: Booking
  params: Props<'Appointment'>['route']['params']
  people: Patient[]
  rooms: Row[]
}) {
  const { member, rights, team, zone, today } = useSpace(),
    nav = useNav()
  const staff = (clinicianList(team) as typeof team).filter(
    (t) => rights.desk || t.id === member.id,
  )
  const draft = useDraft<Row>(() =>
    appointmentDraft(
      item,
      people.find((p) => p.id === params.patient),
      member,
      team,
      zone,
      params.day || today,
      params.time,
    ),
  )
  const { form: f, update, done, error, save, busy, warn, field } = draft
  const person = people.find((p) => p.id === f.patient_id)
  const assigned = people.find((p) => p.id === params.patient)
  const previousPatient = useRef(params.patient)
  useEffect(() => {
    if (!item && assigned && assigned.id !== previousPatient.current) {
      previousPatient.current = assigned.id
      update({ patient_id: assigned.id, practitioner: assigned.practitioner })
    }
  }, [assigned, item, update])
  const blocked = item ? !item.patient_id : f.status === 'blocked'
  const allowed = staff.filter((t) => !person || [person.practitioner, person.cover].includes(t.id))
  function submit() {
    try {
      if (!allowed.some((t) => t.id === f.practitioner))
        throw Error('Choose a practitioner assigned to this patient.')
      const body = bookingBody(f, item)
      void save('/appointments' + (item ? '/' + item.id : ''), body, item ? 'PATCH' : 'POST', () =>
        done(),
      )
    } catch (e: any) {
      warn(e.message)
    }
  }
  const pick = (id: string) => {
    const patient = people.find((p) => p.id === id)!
    update({
      patient_id: id,
      practitioner: [patient.practitioner, patient.cover].includes(f.practitioner)
        ? f.practitioner
        : patient.practitioner,
    })
  }
  const title = item ? (blocked ? 'Edit blocked time' : 'Edit appointment') : 'New appointment'
  return (
    <Page
      title={title}
      subtitle={zone}
      footer={
        <>
          <ErrorText error={error} />
          <Button
            busy={busy}
            onPress={submit}
            title={
              item
                ? 'Save changes'
                : blocked
                  ? 'Block time'
                  : Number(f.repeat) > 1
                    ? 'Schedule series'
                    : 'Schedule visit'
            }
            icon={Check}
          />
        </>
      }
    >
      {!item ? (
        <SwipeTabPager
          label="Booking type"
          items={options({ visit: 'Patient visit', blocked: 'Block time' })}
          value={blocked ? 'blocked' : 'visit'}
          gap={16}
          onChange={(v) =>
            update({
              status: v === 'blocked' ? v : 'pending',
              patient_id: null,
              service: v === 'blocked' ? 'Unavailable' : 'Physiotherapy',
            })
          }
          renderPage={(pageKey) => {
            const pageBlocked = pageKey === 'blocked'
            return (
              <View style={{ gap: 16 }}>
                {!pageBlocked && (
                  <View style={{ gap: 8 }}>
                    <Picker
                      label="Patient"
                      searchable
                      items={people
                        .filter((p) => !p.archived && (rights.desk || isClinician(p, member)))
                        .map((p) => [p.id, p.name, p.phone])}
                      value={f.patient_id}
                      onChange={pick}
                      placeholder="Find a patient"
                    />
                    {member.job !== 'junior' && !person && (
                      <Button
                        kind="text"
                        small
                        icon={UserPlus}
                        title="Register new patient"
                        onPress={() => nav.push('Intake', { booking: true })}
                      />
                    )}
                  </View>
                )}
                {staff.length > 1 && (
                  <Picker
                    label="Physiotherapist"
                    items={allowed.map((t) => [t.id, t.name])}
                    value={f.practitioner}
                    onChange={(practitioner) => update({ practitioner })}
                  />
                )}
                <Field
                  label={pageBlocked ? 'Label' : 'Service'}
                  maxLength={90}
                  {...field('service')}
                />
                <View style={row}>
                  <View style={{ flex: 1.25 }}>
                    <DateField label="Date" value={f.day} onChange={(day) => update({ day })} />
                  </View>
                  <View style={grow}>
                    <DateField
                      time
                      label="Start time"
                      value={f.time}
                      onChange={(time) => update({ time })}
                    />
                  </View>
                </View>
                <View style={[row, { alignItems: 'flex-end', gap: 8 }]}>
                  <View style={grow}>
                    <Field
                      label="Minutes"
                      keyboardType="number-pad"
                      {...field('duration')}
                      maxLength={3}
                    />
                  </View>
                  <View style={{ flex: 1.8 }}>
                    <Segment
                      items={['30', '45', '60'].map((n) => [n, n])}
                      value={String(f.duration)}
                      onChange={(v) => update({ duration: Number(v) })}
                    />
                  </View>
                </View>
                {rooms.length > 0 && (
                  <Picker
                    label="Room"
                    value={f.room_id || ''}
                    onChange={(id) => update({ room_id: id || null })}
                    items={[
                      ['', 'No room'],
                      ...rooms.map(
                        (r) => [r.id, join(r.name, r.external && r.host)] as [string, string],
                      ),
                    ]}
                  />
                )}
                <Slots form={f} id={undefined} pick={(time) => update({ time })} />
                {!pageBlocked && (
                  <Picker
                    label="Status"
                    items={options(status).filter(
                      ([key]) => key !== 'blocked' && !['no_show', 'cancelled'].includes(key),
                    )}
                    value={f.status}
                    onChange={(status) => update({ status })}
                  />
                )}
                <Toggle
                  label="Repeat weekly"
                  value={f.repeat !== 1}
                  onChange={(on) => update({ repeat: on ? 4 : 1, interval: 1 })}
                />
                {f.repeat !== 1 && (
                  <Fade>
                    <View style={row}>
                      <View style={grow}>
                        <Picker
                          label="Every"
                          items={[1, 2, 3, 4].map((n) => [
                            String(n),
                            n === 1 ? 'Week' : n + ' weeks',
                          ])}
                          value={String(f.interval)}
                          onChange={(v) => update({ interval: Number(v) })}
                        />
                      </View>
                      <View style={grow}>
                        <Field
                          label="Total visits"
                          keyboardType="number-pad"
                          maxLength={2}
                          {...field('repeat')}
                        />
                      </View>
                    </View>
                  </Fade>
                )}
              </View>
            )
          }}
        />
      ) : (
        <>
          {!blocked && (
            <View style={row}>
              <Avatar name={person?.name || ''} />
              <T weight={2} size={20}>
                {person?.name}
              </T>
            </View>
          )}
          {staff.length > 1 && (
            <Picker
              label="Physiotherapist"
              items={allowed.map((t) => [t.id, t.name])}
              value={f.practitioner}
              onChange={(practitioner) => update({ practitioner })}
            />
          )}
          <Field label={blocked ? 'Label' : 'Service'} maxLength={90} {...field('service')} />
          <View style={row}>
            <View style={{ flex: 1.25 }}>
              <DateField label="Date" value={f.day} onChange={(day) => update({ day })} />
            </View>
            <View style={grow}>
              <DateField
                time
                label="Start time"
                value={f.time}
                onChange={(time) => update({ time })}
              />
            </View>
          </View>
          <View style={[row, { alignItems: 'flex-end', gap: 8 }]}>
            <View style={grow}>
              <Field
                label="Minutes"
                keyboardType="number-pad"
                {...field('duration')}
                maxLength={3}
              />
            </View>
            <View style={{ flex: 1.8 }}>
              <Segment
                items={['30', '45', '60'].map((n) => [n, n])}
                value={String(f.duration)}
                onChange={(v) => update({ duration: Number(v) })}
              />
            </View>
          </View>
          {rooms.length > 0 && (
            <Picker
              label="Room"
              value={f.room_id || ''}
              onChange={(id) => update({ room_id: id || null })}
              items={[
                ['', 'No room'],
                ...rooms.map((r) => [r.id, join(r.name, r.external && r.host)] as [string, string]),
              ]}
            />
          )}
          <Slots form={f} id={item.id} pick={(time) => update({ time })} />
          {!blocked && (
            <Picker
              label="Status"
              items={options(status).filter(([key]) => key !== 'blocked')}
              value={f.status}
              onChange={(status) => update({ status })}
            />
          )}
        </>
      )}
    </Page>
  )
}
function Summary({ item, person, rooms }: { item: Booking; person?: Patient; rooms: Row[] }) {
  const { member, zone, team } = useSpace(),
    nav = useNav(),
    c = useTheme()
  const clinical = isClinician(person, member)
  const path = '/appointments/' + item.id
  const preview = useRead(clinical ? path + '/prepare' : null)
  const { busy, save, error } = useSave()
  const p = preview.data?.patient,
    previous = preview.data?.previous,
    v = preview.data?.visit
  const valid = !inactive(item),
    canEdit = valid && !v && item.status !== 'completed'
  const canWrite =
    clinical &&
    valid &&
    item.practitioner === member.id &&
    person &&
    !person.archived &&
    preview.data?.patient_id === person.id
  function change(value: string, future = false) {
    const send = () =>
      void save(path, { status: value, version: item.version, future }, 'PATCH', () => nav.goBack())
    if (['cancelled', 'no_show'].includes(value))
      confirm(
        future
          ? 'Cancel this and future visits?'
          : value === 'cancelled'
            ? 'Cancel this appointment?'
            : 'Mark as no-show?',
        future
          ? 'This also cancels later unstarted visits in this series.'
          : 'The change will appear in the schedule.',
        value === 'no_show' ? 'Mark no-show' : 'Cancel visit',
        send,
        true,
      )
    else send()
  }
  const colors = tone(item.status, c.dark)
  const access =
    canWrite && person ? (
      <Button
        icon={FilePenLine}
        title={v?.status === 'complete' ? 'View visit note' : v ? 'Continue note' : 'Start visit'}
        onPress={() =>
          v?.status === 'complete'
            ? nav.push('Visit', { id: v.id })
            : nav.push('Note', { patient: person.id, id: v?.id, appointment: item.id })
        }
      />
    ) : undefined
  return (
    <Page
      title={person?.name || item.service}
      subtitle={join(person && item.service, team.find((t) => t.id === item.practitioner)?.name)}
      footer={access}
    >
      <View style={{ backgroundColor: colors.bg, padding: 18, gap: 4, borderRadius: 17 }}>
        <T color={colors.fg} weight={1}>
          {dayHeading(dateKey(item.starts_at, zone))}
        </T>
        <T color={colors.fg} weight={2} size={26}>
          {ampm(timeOf(item.starts_at, zone))} to {ampm(timeOf(item.ends_at, zone))}
        </T>
        <T color={colors.fg} size={15}>
          {join(
            status[item.status],
            duration(item) + ' min',
            rooms.find((r) => r.id === item.room_id)?.name,
          )}
        </T>
      </View>
      {person && (
        <View style={row}>
          <View style={grow}>
            <Button
              kind="soft"
              icon={UserRound}
              title="Patient record"
              onPress={() => nav.push('Patient', { id: person.id })}
            />
          </View>
          <IconButton
            label="Messages"
            icon={MessageSquare}
            onPress={() => nav.push('Conversation', { id: person.id })}
          />
          {!!person.phone && (
            <IconButton
              label="Call patient"
              icon={Phone}
              onPress={() =>
                void Linking.openURL('tel:' + person.phone.replace(/[^+0-9]/g, '')).catch(() =>
                  noticeAlert('Calling unavailable'),
                )
              }
            />
          )}
        </View>
      )}
      <ErrorText
        error={error || preview.error}
        retry={preview.error ? preview.refetch : undefined}
      />
      {canEdit && (
        <View style={col}>
          {item.status === 'pending' && (
            <Button
              kind="soft"
              disabled={busy}
              title="Confirm visit"
              onPress={() => change('confirmed')}
            />
          )}
          {['pending', 'confirmed'].includes(item.status) && (
            <Button
              kind="soft"
              disabled={busy}
              title="Check in"
              onPress={() => change('arrived')}
            />
          )}
          <Button
            icon={CalendarClock}
            kind="soft"
            disabled={busy}
            title={person ? 'Reschedule' : 'Change blocked time'}
            onPress={() => nav.push('Appointment', { id: item.id, edit: true })}
          />
        </View>
      )}
      {clinical && preview.data && (
        <>
          <Title>Prepare for this visit</Title>
          {previous?.plan && (
            <Notice>
              <T weight={2} color={c.brand}>
                Next session reminder
              </T>
              <T>{previous.plan}</T>
            </Notice>
          )}
          <Facts
            items={[
              ['Diagnosis', p?.condition],
              ['Symptoms', p?.symptoms],
              ['Assessment', p?.assessment],
              ['Treatment goals', p?.goals],
              ['Last visit', previous && shortDate(previous.session_date)],
              ['Pain score', previous?.pain_score != null ? previous.pain_score + '/10' : ''],
              ['Progress and response', previous?.progress],
              ['Last treatment', previous?.treatment],
              ['Previous findings', previous?.assessment],
            ]}
          />
          {!previous && !p && <T muted>No previous findings.</T>}
          {preview.data.pending > 0 && <T muted>{preview.data.pending} unfinished notes</T>}
        </>
      )}
      {canEdit && (
        <Fold title="Attendance and cancellations">
          {person && (
            <>
              <Button
                title="Mark completed"
                kind="soft"
                onPress={() => change('completed')}
                disabled={busy}
              />
              <Button
                kind="soft"
                title="Mark no-show"
                onPress={() => change('no_show')}
                disabled={busy}
              />
            </>
          )}
          <Button
            kind="danger"
            title={person ? 'Cancel visit' : 'Release time'}
            onPress={() => change('cancelled')}
            disabled={busy}
          />
          {item.series_id && (
            <Button
              kind="danger"
              title="Cancel this and following"
              onPress={() => change('cancelled', true)}
              disabled={busy}
            />
          )}
        </Fold>
      )}
      {clinical && valid && <GoogleLink booking={item} />}
    </Page>
  )
}
export function Appointment({ route }: Props<'Appointment'>) {
  const { id, edit } = route.params
  const q = useRead<Booking>(id ? '/appointments/' + id : null, 0)
  const day = useRead<DayData>('/day')
  const roster = usePeople()
  const error = q.error || roster.error || day.error
  if (!roster.data || !day.data || (id && !q.data))
    return (
      <Page title={id ? 'Appointment' : 'New appointment'}>
        {error ? (
          <ErrorText
            error={error}
            retry={() => {
              if (id) void q.refetch()
              void day.refetch()
              void roster.refetch()
            }}
          />
        ) : (
          <Loading />
        )}
      </Page>
    )
  return q.data && !edit ? (
    <Summary
      item={q.data}
      person={roster.people.get(q.data.patient_id || '')}
      rooms={day.data.rooms}
    />
  ) : (
    <Editor
      item={q.data}
      people={roster.data.patients}
      rooms={day.data.rooms}
      params={route.params}
    />
  )
}
