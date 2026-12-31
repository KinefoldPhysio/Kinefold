import { dateKey } from '../../src/lib/dates.js'
import React, { useState, useMemo, useEffect } from 'react'
import { View, Animated, Easing } from 'react-native'
import { File, Paths } from 'expo-file-system'
import { SwipeTabPager } from './SwipeTabPager'
import * as Sharing from 'expo-sharing'
import { randomUUID } from 'expo-crypto'
import {
  Printer,
  History,
  ChevronLeft,
  ChevronRight,
  Undo2,
  Share2,
  Wallet,
  ReceiptText,
  Banknote,
} from 'lucide-react-native'
import {
  usd,
  parseUsd,
  balanceDue,
  collected,
  paymentLabel,
  paymentSummary,
} from '../../src/lib/revenue.js'
import { pricePayload, initialPayment, methodLabels } from '../../src/lib/visits.js'
import {
  seriesFor,
  percent,
  hours,
  dateRange,
  reportCsv,
  reportDates,
  reportTitles,
} from '../../src/lib/reporting.js'
import { monthName } from './logic'
import { movePeriod } from '../../src/lib/schedule.js'
import { shiftMonth } from '../../src/lib/operations.js'
import {
  Page,
  Field,
  ErrorText,
  Loading,
  Button,
  T,
  Tap,
  Title,
  Line,
  Empty,
  IconButton,
  DateField,
  Picker,
  Chips,
  Segment,
  Facts,
  Fold,
  Fade,
  Finder,
  Notice,
} from './ui'
import { options, confirm, col, grow, row, noticeAlert } from './controls'
import { useRead, usePeople, useSpace, useRefresh, useDraft, useSave, useNav } from './data'
import { useTheme } from './palette'
import { join, shortDate, matches } from './logic'
import { printSheet } from './printing'
import type { Props, Row } from './types'

function Stat({ name, value }: { name: string; value: string }) {
  const c = useTheme()
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <T muted size={14}>
        {name}
      </T>
      <Fade key={value}>
        <T
          weight={2}
          color={c.ink}
          size={26}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontVariant: ['tabular-nums'], letterSpacing: -0.6 }}
        >
          {value}
        </T>
      </Fade>
    </View>
  )
}
export function Payments({ route, navigation }: Props<'Payments'>) {
  const { patient } = route.params
  const records = usePeople(),
    q = useRead('/payments' + (patient ? '?patient_id=' + patient : '')),
    refresh = useRefresh(q, records)
  const [query, set] = useState(''),
    [filter, select] = useState('all'),
    [limit, show] = useState(60)
  const { charges = [], unpriced = [] } = q.data || {},
    summary = paymentSummary(charges),
    person = patient ? records.people.get(patient) : undefined
  const list = useMemo(
    () =>
      [...charges, ...unpriced]
        .filter((s: Row) => {
          const p = records.people.get(s.patient_id)
          return (
            p &&
            matches(p, query) &&
            (filter === 'all' ||
              (filter === 'due'
                ? balanceDue(s) > 0
                : filter === 'new'
                  ? !s.id
                  : s.payment_received))
          )
        })
        .sort((a, b) => b.service_date.localeCompare(a.service_date)),
    [charges, unpriced, filter, query, records.people],
  )
  const issue = records.error || q.error
  return (
    <Page title="Payments" subtitle={person?.name || 'Patient charges in USD'} refresh={refresh}>
      <ErrorText error={issue} retry={refresh.onRefresh} />
      {q.data && records.data ? (
        <>
          <View style={row}>
            <Stat name="Received" value={usd(summary.received)} />
            <Stat name="Outstanding" value={usd(summary.pendingTotal)} />
          </View>
          {!!summary.unconfirmed && (
            <T muted>
              Payment status is unknown for {summary.unconfirmed} services. Check previous receipts
              first.
            </T>
          )}
          {!patient && <Finder value={query} onChange={set} placeholder="Name or phone" />}
          <Chips
            value={filter}
            onChange={(v) => {
              show(60)
              select(v)
            }}
            items={[
              ['all', 'All'],
              ['due', 'Outstanding'],
              ['new', 'Unpriced'],
              ['paid', 'Paid'],
            ]}
          />
          {!list.length ? (
            <Empty
              icon={Wallet}
              title={query ? 'No matches' : 'No charges in this view'}
              detail="Completed appointments and visits appear here."
            />
          ) : (
            <View>
              {list.slice(0, limit).map((s: Row) => (
                <Line
                  key={s.id || s.appointment_id || s.visit_id}
                  title={person ? s.service : records.people.get(s.patient_id)!.name}
                  sub={join(shortDate(s.service_date), s.id ? paymentLabel(s) : 'Unpriced')}
                  trailing={
                    <T weight={2} size={15}>
                      {s.id ? usd(balanceDue(s) || s.amount_cents) : 'Set price'}
                    </T>
                  }
                  onPress={() => navigation.push('Charge', s.id ? { charge: s } : { slot: s })}
                />
              ))}
            </View>
          )}
          {list.length > limit && (
            <Button title="Show more" kind="soft" onPress={() => show((v) => v + 60)} />
          )}
        </>
      ) : (
        !issue && <Loading />
      )}
    </Page>
  )
}

export function Charge({
  route: {
    params: { charge, slot },
  },
  navigation,
}: Props<'Charge'>) {
  const s = (charge || slot)!,
    { today, team, member, practice } = useSpace(),
    records = usePeople()
  const p = records.people.get(s.patient_id),
    provider = team.find((t) => t.id === s.practitioner)
  const due = balanceDue(s),
    receipts: Row[] = s.parts?.length ? s.parts : collected(s) ? [s] : []
  const [edit, correct] = useState(false)
  const {
    form: f,
    update,
    field,
    done,
    save,
    busy,
    error,
    warn,
  } = useDraft<Row>(() => ({
    ...initialPayment(s, today),
    method: s.method || 'cash',
    received: s.payment_received == null && s.id ? 'no' : initialPayment(s, today).received,
    part: s.id ? (due / 100).toFixed(2) : '',
  }))
  const pricing = !s.id || edit,
    partial = !edit && f.received === 'part',
    formOpen = pricing || due > 0
  const path = '/payments/' + s.id,
    version = s.version
  function submit() {
    try {
      const payment = pricing ? pricePayload(f, null) : null
      if (pricing && !payment) throw Error('Enter the service amount.')
      const amount = partial || !pricing ? parseUsd(f.part) : null
      if ((partial || !pricing) && (!amount || amount > (payment?.amount_cents ?? due)))
        throw Error('Enter a positive amount within the outstanding balance.')
      const receipt = { amount_cents: amount, method: f.method, paid_at: f.paid_at }
      const body = edit
        ? { action: 'correct', version, payment }
        : s.id
          ? { action: 'collect', version, receipt }
          : {
              appointment_id: s.appointment_id ?? null,
              visit_id: s.visit_id ?? null,
              payment,
              ...(partial ? { first: receipt } : {}),
            }
      const send = () =>
        void save(s.id ? path : '/payments', body, s.id ? 'PATCH' : 'POST', () => done())
      if (edit)
        confirm(
          'Correct this charge?',
          'The previous amount and status remain in the payment history.',
          'Save correction',
          send,
        )
      else send()
    } catch (e: any) {
      warn(e.message)
    }
  }
  function undo(index: number) {
    confirm(
      'Undo this receipt?',
      'The previous entry stays in payment history.',
      'Undo receipt',
      () => void save(path, { version, action: 'undo', index }, 'PATCH', () => done()),
      true,
    )
  }
  function print() {
    if (!p) return
    void printSheet(practice.name + ' receipt', [
      [p.name, join(s.service, shortDate(s.service_date), provider?.name)],
      ['Total', usd(s.amount_cents)],
      ...receipts.map(
        (r) => [join(r.paid_at || 'Payment', r.method), usd(r.amount_cents)] as [string, string],
      ),
      ['Remaining', usd(due)],
    ])
  }
  return (
    <Page
      title={s.id ? 'Payment details' : 'Set price'}
      subtitle={p?.name}
      right={
        receipts.length && p ? (
          <IconButton icon={Printer} label="Print receipt" onPress={print} />
        ) : undefined
      }
      footer={
        <>
          <ErrorText error={error} />
          {formOpen && (
            <Button
              busy={busy}
              title={edit ? 'Save correction' : s.id ? 'Record receipt' : 'Save charge'}
              onPress={submit}
            />
          )}
        </>
      }
    >
      <T muted>{join(s.service, shortDate(s.service_date), provider?.name)}</T>
      {s.id && (
        <>
          <View style={row}>
            <Stat name="Total" value={usd(s.amount_cents)} />
            <Stat name="Still due" value={usd(due)} />
          </View>
          {s.payment_received == null && s.amount_cents > 0 && (
            <Notice>
              <T>Verify the payment status before recording a receipt.</T>
            </Notice>
          )}
          {receipts.map((r, i) => (
            <Line
              key={i}
              title={usd(r.amount_cents)}
              sub={join(r.method, r.paid_at && shortDate(r.paid_at)) || 'Receipt'}
              trailing={
                s.parts?.length && member.job !== 'secretary' ? (
                  <IconButton
                    label="Undo receipt"
                    disabled={busy}
                    icon={Undo2}
                    onPress={() => undo(i)}
                  />
                ) : undefined
              }
            />
          ))}
          {!s.parts?.length && member.job !== 'secretary' && (
            <Button
              small
              kind="soft"
              disabled={busy}
              title={edit ? 'Cancel correction' : 'Correct amount or status'}
              onPress={() => {
                correct(!edit)
                warn('')
              }}
            />
          )}
        </>
      )}
      {pricing && (
        <>
          <Field
            label="Service amount (USD)"
            placeholder="0.00"
            keyboardType="decimal-pad"
            {...field('amount')}
          />
          {Number(f.amount) !== 0 && (
            <Segment
              value={f.received}
              label="Payment status"
              onChange={(received) => update({ received })}
              items={options({ yes: 'Paid', no: 'Unpaid', ...(!edit ? { part: 'Partial' } : {}) })}
            />
          )}
        </>
      )}
      {formOpen && (partial || !pricing) && (
        <Field
          label="Received (USD)"
          {...field('part')}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />
      )}
      {formOpen && (!pricing || (f.received !== 'no' && Number(f.amount) !== 0)) && (
        <>
          <Picker
            label="Payment method"
            value={f.method}
            items={options(methodLabels)}
            onChange={(method) => update({ method })}
          />
          <DateField
            label="Received on"
            max={today}
            value={f.paid_at}
            onChange={(paid_at) => update({ paid_at })}
          />
        </>
      )}
      {s.id && (
        <Line
          title="Payment history"
          icon={History}
          onPress={() => navigation.push('History', { id: s.id, type: 'payments' })}
        />
      )}
    </Page>
  )
}

export function Month({ month, onChange }: { month: string; onChange: (v: string) => void }) {
  return (
    <View style={row}>
      <IconButton
        plain
        label="Previous month"
        icon={ChevronLeft}
        onPress={() => onChange(shiftMonth(month, -1))}
      />
      <View style={grow}>
        <Fade key={month}>
          <T weight={2} size={18} style={{ textAlign: 'center' }}>
            {monthName(month)}
          </T>
        </Fade>
      </View>
      <IconButton
        plain
        label="Next month"
        icon={ChevronRight}
        onPress={() => onChange(shiftMonth(month, 1))}
      />
    </View>
  )
}
export function Rent({
  route: {
    params: { id },
  },
}: Props<'Rent'>) {
  const { today, agreements, zone } = useSpace(),
    agreement = agreements.find((a) => a.id === id)
  const [month, date] = useState(shiftMonth(today, 0)),
    [paid, day] = useState(today),
    [method, pick] = useState('cash')
  const started = agreement?.started_at ? dateKey(agreement.started_at, zone) : month
  const path = '/agreements/' + id + '/rent',
    q = useRead(path + '?month=' + month),
    refresh = useRefresh(q),
    { error, save, busy } = useSave()
  const { history = [], payer, quote } = q.data || {}
  const active = history.some(
    (v: Row) => v.month === month && ['confirmed', 'pending'].includes(v.state),
  )
  function decide(r: Row, state: string) {
    confirm(
      state === 'confirmed'
        ? 'Confirm receipt?'
        : state === 'declined'
          ? 'Decline payment?'
          : 'Withdraw report?',
      usd(r.amount_cents) + ' for ' + monthName(r.month),
      'Continue',
      () => void save(path + '/' + r.id, { state }, 'PATCH'),
    )
  }
  return (
    <Page title="Rent" subtitle={agreement?.name} refresh={refresh}>
      <ErrorText error={q.error} retry={q.refetch} />
      <ErrorText error={error} />
      {q.data ? (
        <>
          {payer && (
            <>
              <Month month={month} onChange={date} />
              <Stat name="Monthly rent due" value={usd(quote || 0)} />
              {active ? (
                <T muted>A payment is pending or confirmed for this month.</T>
              ) : quote > 0 ? (
                <>
                  <Picker
                    items={options(methodLabels)}
                    label="Method"
                    value={method}
                    onChange={pick}
                  />
                  <DateField
                    label="Paid on"
                    min={month > started ? month : started}
                    max={today}
                    value={paid}
                    onChange={day}
                  />
                  <Button
                    busy={busy}
                    title="Report payment"
                    onPress={() =>
                      confirm(
                        'Submit payment for review?',
                        usd(quote) + ' for ' + monthName(month),
                        'Submit',
                        () =>
                          void save(path, { month, amount_cents: quote, paid_on: paid, method }),
                      )
                    }
                  />
                </>
              ) : null}
            </>
          )}
          <Title>Rent history</Title>
          {!history.length && <Empty title="No rent payments yet" icon={ReceiptText} />}
          {history.map((r: Row) => (
            <View key={r.id}>
              <Line
                title={join(monthName(r.month), usd(r.amount_cents))}
                sub={join(r.state, r.paid_on, r.method)}
              />
              {r.state === 'pending' && (
                <View style={row}>
                  {payer ? (
                    <Button
                      small
                      kind="soft"
                      title="Withdraw"
                      disabled={busy}
                      onPress={() => decide(r, 'withdrawn')}
                    />
                  ) : (
                    <>
                      <Button
                        small
                        title="Confirm receipt"
                        disabled={busy}
                        onPress={() => decide(r, 'confirmed')}
                      />
                      <Button
                        small
                        kind="soft"
                        title="Decline"
                        disabled={busy}
                        onPress={() => decide(r, 'declined')}
                      />
                    </>
                  )}
                </View>
              )}
            </View>
          ))}
        </>
      ) : (
        !q.error && <Loading />
      )}
    </Page>
  )
}

function Chart({ r, section }: { r: Row; section: string }) {
  const c = useTheme(),
    [selected, select] = useState<{ index: number; section: string; rows: Row[] } | null>(null)
  const index =
    selected && selected.rows === r.daily && selected.section === section ? selected.index : null
  const { points, unit } = useMemo(() => seriesFor(r.daily), [r.daily])
  const [progress] = useState(() => new Animated.Value(0))
  const [key, label] =
    section === 'activity'
      ? ['visits', 'Appointments']
      : section === 'clinical'
        ? ['documented', 'Completed notes']
        : ['receipts', 'Patient receipts']
  const max = Math.max(1, ...points.map((p: Row) => p[key]))
  useEffect(() => {
    progress.setValue(c.reduced ? 1 : 0)
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: c.reduced ? 0 : 410,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    anim.start()
    return () => anim.stop()
  }, [progress, c.reduced, r.daily, key])
  const p = points[index ?? -1]
  const content = (v: number) => (section === 'finance' ? usd(v) : String(v))
  return (
    <View style={{ gap: 9 }}>
      <T weight={2}>
        {label} by {unit}
      </T>
      <View
        style={[
          row,
          {
            alignItems: 'flex-end',
            gap: points.length > 9 ? 2 : 5,
            height: 125,
            borderBottomWidth: 1,
            borderColor: c.rule,
          },
        ]}
      >
        {points.map((o: Row, i: number) => {
          const h = (118 * o[key]) / max
          return (
            <Tap
              key={o.start}
              label={dateRange(o) + ', ' + content(o[key])}
              onPress={() => select(index === i ? null : { index: i, section, rows: r.daily })}
              style={{
                flex: 1,
                justifyContent: 'flex-end',
                alignItems: 'center',
                height: '100%',
                overflow: 'hidden',
              }}
            >
              <Animated.View
                style={{
                  width: '92%',
                  maxWidth: 50,
                  height: Math.max(2, h),
                  borderTopLeftRadius: 6,
                  borderTopRightRadius: 6,
                  backgroundColor: h ? (index === null || index === i ? c.brand : c.rule) : c.rule,
                  transform: [
                    {
                      translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [h, 0] }),
                    },
                  ],
                }}
              />
            </Tap>
          )
        })}
      </View>
      <View style={[row, { justifyContent: 'space-between' }]}>
        <T muted size={13}>
          {shortDate(r.start)}
        </T>
        {r.end !== r.start && (
          <T muted size={13}>
            {shortDate(r.end)}
          </T>
        )}
      </View>
      <T muted size={14}>
        {p ? dateRange(p) + ', ' + content(p[key]) : 'Tap a column to see its total.'}
      </T>
    </View>
  )
}
type Metric = [string, string, ('money' | 'percent' | 'hours')?]
function Details({ r, section }: { r: Row; section: string }) {
  const nav = useNav(),
    { rights } = useSpace(),
    d = r[section],
    prev = r.previous[section],
    c = useTheme()
  const columns: Metric[] =
    section === 'activity'
      ? [
          ['Appointments', 'visits'],
          ['Completed', 'done'],
          ['Cancelled', 'cancelled'],
          ['No shows', 'noShow'],
          ['Open', 'open'],
          ['Overdue', 'overdue'],
          ['Completion', 'completion', 'percent'],
          ['Patients seen', 'patients'],
          ['New patients', 'initial'],
          ['Returning', 'returning'],
          ['Booked', 'used', 'hours'],
          ['Available', 'capacity', 'hours'],
          ['Utilization', 'utilization', 'percent'],
        ]
      : section === 'clinical'
        ? [
            ['Signed notes', 'signed'],
            ['Missing notes', 'missing'],
            ['Drafts', 'drafts'],
            ['Other drafts', 'standaloneDrafts'],
            ['Coverage', 'coverage', 'percent'],
            ['Visits', 'sessions'],
            ['Patients', 'patients'],
            ['Visits per patient', 'frequency'],
          ]
        : [
            ['Receipts', 'receipts', 'money'],
            ['Amount due', 'due', 'money'],
            ['Service charges', 'billed', 'money'],
            ['Unpriced', 'unpriced'],
            ['Rent received', 'rental', 'money'],
            ['Paid expenses', 'expenses', 'money'],
            ['Net cash', 'net', 'money'],
            ['Budget', 'budget', 'money'],
          ]
  function value(obj: Row, [, key, format]: Metric) {
    const n = obj[key]
    if (n == null || (key === 'capacity' && obj.invalid)) return 'N/A'
    return format === 'percent'
      ? percent(n)
      : format === 'money'
        ? usd(n)
        : format === 'hours'
          ? hours(n)
          : String(n)
  }
  return (
    <View style={col}>
      <T muted size={14}>
        {dateRange(r)}
        {r.partial ? ', to date' : ''}
      </T>
      <View style={row}>
        {columns.slice(0, 2).map((o) => (
          <Stat key={o[1]} name={o[0]} value={value(d, o)} />
        ))}
      </View>
      <Chart r={r} section={section} />
      <Title small>Compared with {dateRange(r.previous)}</Title>
      <View>
        <View style={row}>
          <T style={{ flex: 1.5 }} size={13} muted>
            Metric
          </T>
          <T size={13} style={[grow, { textAlign: 'right' }]} muted>
            Previous
          </T>
          <T size={13} style={[grow, { textAlign: 'right' }]} muted>
            Selected
          </T>
        </View>
        {columns
          .filter((o) => o[1] in d)
          .map((o) => (
            <View
              key={o[1]}
              style={[
                row,
                { borderColor: c.rule, borderBottomWidth: 0.5, paddingVertical: 12, gap: 7 },
              ]}
            >
              <T style={{ flex: 1.5 }} size={15}>
                {o[0]}
              </T>
              <T style={[grow, { textAlign: 'right' }]} size={14} muted>
                {value(prev, o)}
              </T>
              <View style={grow}>
                <Fade key={value(d, o)}>
                  <T style={{ textAlign: 'right' }} weight={2} size={15}>
                    {value(d, o)}
                  </T>
                </Fade>
              </View>
            </View>
          ))}
      </View>
      {section === 'activity' && (
        <>
          <T muted size={14}>
            Utilization uses current hours. Completion counts resolved appointments only.
          </T>
          <Facts items={[['Prior patients returning', percent(d.retention)]]} />
          {d.staff.length > 1 && (
            <Fold title="Practitioners">
              {d.staff.map((s: Row) => (
                <Line
                  key={s.id}
                  title={s.name}
                  sub={
                    s.done +
                    ' of ' +
                    s.visits +
                    ' completed, ' +
                    percent(s.utilization) +
                    ' utilization'
                  }
                />
              ))}
            </Fold>
          )}
        </>
      )}
      {section === 'clinical' && (
        <>
          <T muted>Follow-ups due today or earlier across the accessible caseload</T>
          <T weight={2}>{d.followup}</T>
          {d.practitioners.length > 1 && (
            <Fold title="Documentation by practitioner">
              {d.practitioners.map((s: Row) => (
                <Line
                  key={s.id}
                  title={s.name}
                  sub={s.signed + ' signed, ' + s.drafts + ' drafts, ' + s.missing + ' missing'}
                />
              ))}
            </Fold>
          )}
        </>
      )}
      {section === 'finance' && (
        <>
          {[
            ['By service', d.services],
            ['By method', d.methods],
            ['By practitioner', d.clinicians],
            ['Expense categories', d.byCategory],
          ].map(([title, rows]) =>
            rows?.length ? (
              <Fold key={title} title={title}>
                {rows.map((s: Row, i: number) => (
                  <Line key={i} title={s.name} trailing={<T>{usd(s.total)}</T>} />
                ))}
              </Fold>
            ) : null,
          )}
          {rights.payments && (
            <Line
              title="Open all payments"
              icon={Banknote}
              onPress={() => nav.push('Payments', {})}
            />
          )}
          {rights.admin && (
            <Line title="Expenses" icon={ReceiptText} onPress={() => nav.push('Expenses')} />
          )}
        </>
      )}
    </View>
  )
}
async function shareReport(r: Row, section: string) {
  let file: File | undefined
  try {
    if (!(await Sharing.isAvailableAsync())) throw Error()
    const data = reportCsv(r, section)
    file = new File(
      Paths.cache,
      'kinefold-' + section + '-' + r.start + '-' + randomUUID().slice(0, 8) + '.csv',
    )
    file.create()
    file.write(data)
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      UTI: 'public.comma-separated-values-text',
      dialogTitle: 'Share daily totals',
    })
  } catch {
    noticeAlert('Unable to share report', 'Check that a sharing app is installed.')
  } finally {
    try {
      if (file?.exists) file.delete()
    } catch {
      /* OS clears its private cache */
    }
  }
}
export function Reports() {
  const { today, team, rights } = useSpace()
  const [period, select] = useState('month'),
    [anchor, move] = useState(today),
    [start, from] = useState(today),
    [end, to] = useState(today),
    [user, scope] = useState(''),
    [section, view] = useState('activity')
  const filters: Record<string, string> = {
    period,
    ...(period === 'custom' ? { from: start, to: end } : { anchor }),
    ...(user ? { practitioner: user } : {}),
  }
  const range: Row = reportDates(filters as any, today)
  const q = useRead<Row>(
      range.error ? null : '/reports?' + new URLSearchParams(filters),
      30000,
      true,
    ),
    r = q.data
  const refresh = useRefresh(q)
  const sections = options(reportTitles).filter(
    ([k]) =>
      k === 'activity' ||
      (k === 'clinical' && rights.clinical) ||
      (k === 'finance' && rights.admin),
  )
  const changing = q.isPlaceholderData || (!!r && rights.desk && r.practitioner !== (user || null))
  function change(next: string) {
    if (next === 'custom' && !range.error) {
      from(range.start)
      to(range.end)
    } else move(today)
    select(next)
  }
  function share() {
    if (!r || changing || range.error || q.error) return
    confirm(
      'Share daily totals?',
      'This CSV contains clinic totals for ' +
        dateRange(r) +
        '. Share only with an authorized recipient.',
      'Continue',
      () => void shareReport(r, section),
    )
  }
  return (
    <Page
      title="Reports"
      right={
        <IconButton
          icon={Share2}
          label="Share totals"
          disabled={!r || !!range.error || !!q.error || changing}
          onPress={share}
        />
      }
      refresh={range.error ? undefined : refresh}
    >
      <SwipeTabPager
        label="Report period"
        value={period}
        gap={14}
        items={[
          ['day', 'Day'],
          ['week', 'Week'],
          ['month', 'Month'],
          ['custom', 'Custom'],
        ]}
        onChange={change}
        renderPage={(pagePeriod) => (
          <View style={{ gap: 14 }}>
            {pagePeriod === 'custom' ? (
              <View style={row}>
                <View style={grow}>
                  <DateField label="From" max={today} value={start} onChange={from} />
                </View>
                <View style={grow}>
                  <DateField label="Through" min={start} max={today} value={end} onChange={to} />
                </View>
              </View>
            ) : (
              <View style={row}>
                <IconButton
                  plain
                  label="Previous period"
                  icon={ChevronLeft}
                  onPress={() => move(movePeriod(range.start, pagePeriod, -1))}
                />
                <Tap
                  label="Return to current period"
                  onPress={() => move(today)}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 }}
                >
                  <T weight={2}>
                    {pagePeriod === 'month' ? monthName(range.start) : dateRange(range)}
                  </T>
                </Tap>
                <IconButton
                  plain
                  label="Next period"
                  disabled={range.end >= today}
                  icon={ChevronRight}
                  onPress={() => move(movePeriod(range.start, pagePeriod, 1))}
                />
              </View>
            )}
            {rights.desk && team.filter((m) => m.job !== 'secretary').length > 1 && (
              <Picker
                label="Practitioner"
                compact
                value={user}
                items={[
                  ['', 'Whole clinic'],
                  ...team
                    .filter((m) => m.job !== 'secretary')
                    .map((m) => [m.id, m.name] as [string, string]),
                ]}
                onChange={scope}
              />
            )}
            {sections.length > 1 && <Chips value={section} items={sections} onChange={view} />}
            <ErrorText error={range.error || q.error} retry={range.error ? undefined : q.refetch} />
            {!range.error &&
              !q.error &&
              (r?.[section] ? (
                <View
                  pointerEvents={changing ? 'none' : 'auto'}
                  aria-busy={changing}
                  style={{ opacity: changing ? 0.61 : 1 }}
                >
                  <Details r={r} section={section} />
                </View>
              ) : (
                <Loading />
              ))}
          </View>
        )}
      />
    </Page>
  )
}
