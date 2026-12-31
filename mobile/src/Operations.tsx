import React, { useState } from 'react'
import { View } from 'react-native'
import { randomUUID } from 'expo-crypto'
import { Package, Plus, Repeat2, Archive, ReceiptText, History, Trash2 } from 'lucide-react-native'
import { SwipeTabPager } from './SwipeTabPager'
import {
  categories,
  cadences,
  shiftMonth,
  stockStatus,
  nextBalance,
  reasons,
} from '../../src/lib/operations.js'
import { methodLabels } from '../../src/lib/visits.js'
import { usd, parseUsd } from '../../src/lib/revenue.js'
import {
  Page,
  Button,
  T,
  Notice,
  Empty,
  Field,
  Picker,
  Chips,
  Fold,
  Line,
  Fade,
  Facts,
  Segment,
  Loading,
  IconButton,
  Finder,
  DateField,
  ErrorText,
} from './ui'
import { options, confirm, row, grow, noticeAlert } from './controls'
import { monthName } from './logic'
import { Month } from './Finance'
import { useDraft, useRead, useRefresh, useSpace, useSave } from './data'
import { join, shortDate } from './logic'
import { useTheme } from './palette'
import type { Props, Row } from './types'
const category = categories as Record<string, string>,
  reason = reasons as Record<string, string>,
  cadence = cadences as Record<string, string>
const whole = (v: string) => (/^\d+$/.test(String(v)) ? Number(v) : NaN)
const fee = (v: string) => parseUsd(v.replace(',', '.'))
const asPrice = (cents: number) => (cents / 100).toFixed(2)
const sum = (list: Row[]) => list.reduce((amt, x) => amt + x.amount_cents, 0)

export function Inventory({ navigation }: Props<'Inventory'>) {
  const { today } = useSpace(),
    q = useRead<Row[]>('/stock'),
    refresh = useRefresh(q),
    c = useTheme()
  const [query, search] = useState(''),
    [filter, choose] = useState('active')
  const items = q.data?.filter(
    (p) =>
      (filter === 'archive'
        ? p.archived
        : !p.archived &&
          (filter === 'active' ||
            p.kind === filter ||
            (filter === 'alerts' && stockStatus(p, today).attention))) &&
      join(p.name, p.location, p.lot, p.supplier)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const alerts = q.data?.filter((p) => stockStatus(p, today).attention).length
  return (
    <Page
      title="Inventory"
      subtitle="Supplies and equipment"
      refresh={refresh}
      right={
        <IconButton
          label="New stock item"
          primary
          icon={Plus}
          onPress={() => navigation.push('Stock', {})}
        />
      }
    >
      <Finder placeholder="Item, location, lot or supplier" value={query} onChange={search} />
      <Chips
        items={options({
          active: 'Active',
          alerts: alerts ? 'Review (' + alerts + ')' : 'Review',
          supply: 'Supplies',
          equipment: 'Equipment',
          archive: 'Archived',
        })}
        value={filter}
        onChange={choose}
      />
      <ErrorText error={q.error} retry={q.refetch} />
      {items ? (
        <View>
          {items.map((p) => {
            const state = stockStatus(p, today)
            return (
              <Line
                key={p.id}
                title={p.name}
                sub={join(p.location, p.lot, ...state.alerts)}
                trailing={
                  <T color={state.attention ? c.danger : c.ink} weight={2}>
                    {p.quantity} {p.unit}
                  </T>
                }
                onPress={() => navigation.push('Stock', { item: p })}
              />
            )
          })}
          {!items.length && (
            <Empty
              icon={Package}
              title={
                filter === 'alerts'
                  ? 'Nothing needs review'
                  : query
                    ? 'No matches'
                    : 'No items in this view'
              }
              detail="Keep track of quantities, expiry dates and servicing."
            />
          )}
        </View>
      ) : (
        !q.error && <Loading />
      )}
    </Page>
  )
}
export function Stock({ route }: Props<'Stock'>) {
  const entry = route.params.item,
    q = useRead<Row[]>(entry ? '/stock' : null)
  const item = q.data?.find((p) => p.id === entry?.id)
  if (entry && !item)
    return (
      <Page title="Inventory">
        <ErrorText
          error={q.error || (q.data && 'This item is no longer available.')}
          retry={q.refetch}
        />
        {!q.data && !q.error && <Loading />}
      </Page>
    )
  return <StockForm item={item} />
}
function StockForm({ item: s }: { item?: Row }) {
  const { today, team } = useSpace(),
    c = useTheme(),
    existing = !!s
  const [mode, pick] = useState(!s || s.archived ? 'details' : 'move')
  const {
    form: f,
    field,
    update,
    save,
    error,
    busy,
    warn,
    done,
  } = useDraft<Row>(() => ({
    name: '',
    kind: 'supply',
    unit: 'units',
    quantity: '',
    reorder_at: '0',
    lot: '',
    location: '',
    supplier: '',
    ...s,
    units: '1',
    action: s?.quantity ? 'used' : 'received',
    notes: '',
    recorded_on: today,
    cost: '',
    method: 'cash',
    next_service: '',
    version: s?.version,
  }))
  const history = useRead<Row[]>(s ? '/stock/' + s.id + '/moves' : null)
  const editing = mode === 'details',
    service = f.action === 'maintenance'
  const hasCost = editing ? !s && whole(f.quantity) > 0 : service || f.action === 'received'
  const movement = service ? s?.quantity : nextBalance(s?.quantity, f.action, whole(f.units))
  const actions = Object.entries(reason).filter(
    ([k]) =>
      k !== 'opening' && (k !== 'maintenance' || (s?.kind === 'equipment' && s?.quantity > 0)),
  ) as [string, string][]
  const alert = s && stockStatus(s, today)
  function send(archive?: boolean) {
    try {
      const cost = hasCost && fee(f.cost) ? { amount_cents: fee(f.cost), method: f.method } : null
      const path = '/stock' + (s ? '/' + s.id : '')
      if (!editing) {
        if (movement == null) throw Error('Check the quantity against the available stock.')
        if (!service && movement === s?.quantity) throw Error('The new count is unchanged.')
        return void save(
          path + '/moves',
          {
            version: f.version,
            action: f.action,
            amount: service ? 0 : whole(f.units),
            recorded_on: f.recorded_on,
            cost,
            next_service: service ? f.next_service || null : null,
            notes: f.notes,
          },
          'POST',
          () => done(),
        )
      }
      if (
        !f.name.trim() ||
        !f.unit.trim() ||
        !Number.isInteger(whole(f.reorder_at)) ||
        (!s && !Number.isInteger(whole(f.quantity)))
      )
        throw Error('Enter a name, unit, whole quantity and reorder point.')
      const details = {
        name: f.name,
        lot: f.lot,
        location: f.location,
        supplier: f.supplier,
        reorder_at: whole(f.reorder_at),
        expires_on: f.expires_on || null,
        service_due: f.service_due || null,
      }
      void save(
        path,
        s
          ? { ...details, version: f.version, archived: archive ?? f.archived }
          : {
              ...details,
              unit: f.unit,
              kind: f.kind,
              quantity: whole(f.quantity),
              recorded_on: f.recorded_on,
              cost,
            },
        s ? 'PATCH' : 'POST',
        () => done(),
      )
    } catch (e: any) {
      warn(e.message)
    }
  }
  return (
    <Page
      title={s?.name || 'New inventory item'}
      subtitle={s ? join(s.quantity + ' ' + s.unit, s.location, s.lot) : 'Opening balance'}
      footer={
        <>
          <ErrorText error={error} />
          <Button
            title={editing ? (s ? 'Save details' : 'Add item') : reason[f.action]}
            onPress={() => send()}
            busy={busy}
          />
        </>
      }
    >
      {s && !s.archived ? (
        <SwipeTabPager
          label="Inventory mode"
          items={[
            ['move', 'Update stock'],
            ['details', 'Item details'],
          ]}
          value={mode}
          gap={16}
          onChange={(v) => {
            pick(v)
            warn('')
          }}
          renderBelowTabBar={
            alert?.attention ? (
              <T weight={1} color={c.danger}>
                {join(...alert.alerts)}
              </T>
            ) : undefined
          }
          renderPage={(pageKey) => {
            const pageEditing = pageKey === 'details'
            const pageHasCost = pageEditing ? false : service || f.action === 'received'
            return (
              <View style={{ gap: 16 }}>
                {pageEditing ? (
                  <>
                    <Field
                      label="Item name"
                      maxLength={120}
                      placeholder="Supply or equipment"
                      {...field('name')}
                    />
                    <Field label="Reorder at" keyboardType="number-pad" {...field('reorder_at')} />
                    <Field label="Location" maxLength={80} {...field('location')} />
                    <Field label="Supplier" maxLength={120} {...field('supplier')} />
                    <Field label="Lot or serial number" maxLength={80} {...field('lot')} />
                    <DateField
                      label="Expiry"
                      optional
                      value={f.expires_on}
                      onChange={(expires_on) => update({ expires_on })}
                    />
                    {(f.kind === 'equipment' || !!f.service_due) && (
                      <DateField
                        label="Service due"
                        optional
                        value={f.service_due}
                        onChange={(service_due) => update({ service_due })}
                      />
                    )}
                    {!s.quantity && (
                      <Button
                        icon={Archive}
                        title="Archive item"
                        kind="soft"
                        disabled={busy}
                        onPress={() =>
                          confirm(
                            'Archive item?',
                            'The full movement history is kept.',
                            'Continue',
                            () => send(true),
                          )
                        }
                      />
                    )}
                  </>
                ) : (
                  <>
                    <Picker
                      label="Action"
                      items={actions}
                      value={f.action}
                      onChange={(action) =>
                        update({ action, units: action === 'count' ? '' : '1', cost: '' })
                      }
                    />
                    {service ? (
                      <DateField
                        optional
                        label="Next service"
                        value={f.next_service}
                        onChange={(next_service) => update({ next_service })}
                      />
                    ) : (
                      <>
                        <Field
                          label={f.action === 'count' ? 'New total' : 'Quantity'}
                          keyboardType="number-pad"
                          {...field('units')}
                        />
                        <T weight={1} color={movement == null ? c.danger : c.brand}>
                          {movement == null
                            ? 'Check the quantity'
                            : 'After update, ' + movement + ' ' + s.unit}
                        </T>
                      </>
                    )}
                    <Field label="Notes" multi maxLength={500} {...field('notes')} />
                    <DateField
                      label="Recorded on"
                      max={today}
                      value={f.recorded_on}
                      onChange={(recorded_on) => update({ recorded_on })}
                    />
                    {pageHasCost && (
                      <>
                        <Field
                          label="Paid cost in USD (optional)"
                          keyboardType="decimal-pad"
                          placeholder="0.00"
                          {...field('cost')}
                        />
                        {!!f.cost && (
                          <>
                            <Picker
                              label="Method"
                              items={options(methodLabels)}
                              value={f.method}
                              onChange={(method) => update({ method })}
                            />
                            <T muted size={14}>
                              This also records the cost in Expenses.
                            </T>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}
              </View>
            )
          }}
        />
      ) : (
        <>
          {alert?.attention && (
            <T weight={1} color={c.danger}>
              {join(...alert.alerts)}
            </T>
          )}
          <Field
            label="Item name"
            maxLength={120}
            placeholder="Supply or equipment"
            {...field('name')}
          />
          {!existing && (
            <>
              <Segment
                value={f.kind}
                items={[
                  ['supply', 'Supply'],
                  ['equipment', 'Equipment'],
                ]}
                onChange={(kind) => update({ kind })}
              />
              <View style={row}>
                <View style={grow}>
                  <Field
                    label="Opening quantity"
                    keyboardType="number-pad"
                    placeholder="0"
                    {...field('quantity')}
                  />
                </View>
                <View style={grow}>
                  <Field label="Unit" maxLength={24} {...field('unit')} />
                </View>
              </View>
            </>
          )}
          <Field label="Reorder at" keyboardType="number-pad" {...field('reorder_at')} />
          <Field label="Location" maxLength={80} {...field('location')} />
          <Field label="Supplier" maxLength={120} {...field('supplier')} />
          <Field label="Lot or serial number" maxLength={80} {...field('lot')} />
          <DateField
            label="Expiry"
            optional
            value={f.expires_on}
            onChange={(expires_on) => update({ expires_on })}
          />
          {(f.kind === 'equipment' || !!f.service_due) && (
            <DateField
              label="Service due"
              optional
              value={f.service_due}
              onChange={(service_due) => update({ service_due })}
            />
          )}
          {s && (s.archived || !s.quantity) && (
            <Button
              icon={Archive}
              title={s.archived ? 'Restore item' : 'Archive item'}
              kind="soft"
              disabled={busy}
              onPress={() =>
                confirm(
                  s.archived ? 'Restore item?' : 'Archive item?',
                  'The full movement history is kept.',
                  'Continue',
                  () => send(!s.archived),
                )
              }
            />
          )}
          {!s && (
            <DateField
              label="Recorded on"
              max={today}
              value={f.recorded_on}
              onChange={(recorded_on) => update({ recorded_on })}
            />
          )}
          {hasCost && (
            <>
              <Field
                label="Paid cost in USD (optional)"
                keyboardType="decimal-pad"
                placeholder="0.00"
                {...field('cost')}
              />
              {!!f.cost && (
                <>
                  <Picker
                    label="Method"
                    items={options(methodLabels)}
                    value={f.method}
                    onChange={(method) => update({ method })}
                  />
                  <T muted size={14}>
                    This also records the cost in Expenses.
                  </T>
                </>
              )}
            </>
          )}
        </>
      )}
      {s && (
        <Fold title="Movement history" icon={History}>
          <ErrorText error={history.error} retry={history.refetch} />
          {history.data?.map((m) => (
            <Line
              key={m.id}
              title={join(reason[m.action], m.previous + ' to ' + m.quantity + ' ' + s.unit)}
              sub={join(
                shortDate(m.recorded_on),
                team.find((t) => t.id === m.actor)?.name,
                m.notes,
                m.next_service && 'Next service ' + m.next_service,
                m.amount_cents && usd(m.amount_cents),
                m.voided && 'Voided',
              )}
            />
          ))}
          {!history.error && !history.data && <Loading />}
        </Fold>
      )}
    </Page>
  )
}

function Budget({ month, budget, spent }: { month: string; budget?: Row; spent: number }) {
  const [amount, enter] = useState(budget ? asPrice(budget.amount_cents) : '')
  const [original] = useState(budget?.version ?? null),
    { error, busy, warn, save } = useSave()
  function submit() {
    try {
      const amount_cents = fee(amount)
      if (amount_cents == null) throw Error('Enter a monthly budget.')
      void save('/costs/budget', { month, amount_cents, version: original }, 'PUT', () =>
        noticeAlert('Budget saved'),
      )
    } catch (e: any) {
      warn(e.message)
    }
  }
  return (
    <Fold
      title="Marketing budget"
      detail={
        budget
          ? usd(Math.abs(budget.amount_cents - spent)) +
            (spent > budget.amount_cents ? ' over' : ' left')
          : undefined
      }
    >
      <T muted>
        {usd(spent)} spent on marketing in {monthName(month)}.
      </T>
      <Field
        label="Monthly budget (USD)"
        value={amount}
        onChangeText={enter}
        keyboardType="decimal-pad"
      />
      <ErrorText error={error} />
      <Button kind="soft" title="Save budget" busy={busy} onPress={submit} />
    </Fold>
  )
}
export function Expenses({ navigation }: Props<'Expenses'>) {
  const { today } = useSpace(),
    c = useTheme()
  const [month, move] = useState(shiftMonth(today, 0)),
    [query, search] = useState(''),
    [filter, choose] = useState('all'),
    [mode, pick] = useState('paid')
  const q = useRead<{ expenses: Row[]; schedule: Row[]; budget?: Row }>(
      '/costs?month=' + month,
      30000,
      true,
    ),
    refresh = useRefresh(q)
  const { expenses = [], schedule = [], budget } = q.data || {}
  const paid = expenses.filter((s) => !s.voided),
    spent = sum(paid.filter((s) => s.category === 'marketing')),
    due = schedule.filter((s) => s.next_due <= today)
  const list = expenses.filter(
    (s) =>
      join(s.title, s.vendor, category[s.category])
        .toLowerCase()
        .includes(query.toLowerCase().trim()) &&
      (filter === 'all' ||
        (filter === 'voided' && s.voided) ||
        (filter === s.category && !s.voided)),
  )
  return (
    <Page
      title="Expenses"
      subtitle="Clinic costs in USD"
      refresh={refresh}
      right={
        <IconButton
          primary
          label="Add expense"
          icon={Plus}
          onPress={() => navigation.push('Cost', { recurring: mode === 'schedule' })}
        />
      }
    >
      <SwipeTabPager
        label="Expenses view"
        value={mode}
        onChange={pick}
        gap={14}
        items={[
          ['paid', 'Paid'],
          ['schedule', due.length ? 'Recurring (' + due.length + ')' : 'Recurring'],
        ]}
        renderBelowTabBar={q.error ? <ErrorText error={q.error} retry={q.refetch} /> : undefined}
        renderPage={(pageKey) => (
          <View style={{ gap: 14 }}>
            {pageKey === 'paid' && <Month month={month} onChange={move} />}
            {q.data ? (
              <View
                style={{ gap: 14, opacity: q.isPlaceholderData ? 0.55 : 1 }}
                pointerEvents={q.isPlaceholderData ? 'none' : 'auto'}
                aria-busy={q.isPlaceholderData}
              >
                {pageKey === 'paid' ? (
                  <>
                    <View>
                      <T muted>Total paid</T>
                      <Fade key={sum(paid)}>
                        <T weight={2} size={32}>
                          {usd(sum(paid))}
                        </T>
                      </Fade>
                    </View>
                    <Budget
                      key={(q.isPlaceholderData ? 'previous' : month) + budget?.version}
                      month={month}
                      budget={budget}
                      spent={spent}
                    />
                    <Finder value={query} onChange={search} placeholder="Expense or vendor" />
                    <Picker
                      label="Category"
                      compact
                      value={filter}
                      items={options({ all: 'All categories', ...categories, voided: 'Voided' })}
                      onChange={choose}
                    />
                    {!list.length ? (
                      <Empty
                        icon={ReceiptText}
                        title={query ? 'No matches' : 'No expenses in this view'}
                        detail="Add a paid cost or set up a recurring reminder."
                      />
                    ) : (
                      <View>
                        {list.map((s) => (
                          <Line
                            key={s.id}
                            title={s.title}
                            sub={join(
                              shortDate(s.paid_on),
                              category[s.category],
                              s.voided && 'Voided',
                            )}
                            trailing={
                              <T weight={2} muted={s.voided}>
                                {usd(s.amount_cents)}
                              </T>
                            }
                            onPress={() => navigation.push('Cost', { expense: s })}
                          />
                        ))}
                      </View>
                    )}
                  </>
                ) : !schedule.length ? (
                  <Empty
                    icon={Repeat2}
                    title="No scheduled costs"
                    detail="Set up recurring rent, services or supplies. Each payment requires confirmation."
                  />
                ) : (
                  <View>
                    {schedule.map((s) => (
                      <Line
                        key={s.id}
                        title={s.title}
                        sub={join(cadence[s.cadence], 'Due ' + shortDate(s.next_due))}
                        trailing={
                          <T weight={2} color={s.next_due <= today ? c.danger : c.ink}>
                            {usd(s.amount_cents)}
                          </T>
                        }
                        onPress={() => navigation.push('Cost', { rule: s })}
                      />
                    ))}
                  </View>
                )}
              </View>
            ) : (
              !q.error && <Loading />
            )}
          </View>
        )}
      />
    </Page>
  )
}

export function Cost({
  route: {
    params: { expense, rule, recurring },
  },
}: Props<'Cost'>) {
  const { today } = useSpace(),
    s = expense || rule
  const [mode, pick] = useState(rule ? 'pay' : recurring ? 'recurring' : 'paid')
  const {
    form: f,
    field,
    save,
    update,
    done,
    busy,
    warn,
    error,
  } = useDraft<Row>(() => ({
    title: '',
    vendor: '',
    category: 'other',
    method: 'cash',
    paid_on: today,
    notes: '',
    cadence: 'month',
    first_due: today,
    ...s,
    amount: s ? asPrice(s.amount_cents) : '',
    submission_id: randomUUID(),
  }))
  const scheduled = mode === 'recurring' || mode === 'edit',
    pay = mode === 'pay',
    locked = !!(expense?.voided || expense?.settlement_id)
  const path = (scheduled || rule ? '/cost-schedules' : '/costs') + (s ? '/' + s.id : '')
  function submit() {
    try {
      const amount_cents = fee(f.amount)
      if (!amount_cents) throw Error('Enter a positive amount in USD.')
      if (!f.title.trim()) throw Error('Enter a name for this expense.')
      const details = { title: f.title, vendor: f.vendor, category: f.category, amount_cents }
      const payment = { paid_on: f.paid_on, notes: f.notes, method: f.method }
      const body = pay
        ? { action: 'pay', version: s?.version, amount_cents, ...payment }
        : s
          ? { action: 'edit', version: s.version, ...details, ...(!scheduled ? payment : {}) }
          : scheduled
            ? { ...details, cadence: f.cadence, first_due: f.first_due }
            : { ...details, ...payment, submission_id: f.submission_id }
      void save(path, body, s ? 'PATCH' : 'POST', () => done())
    } catch (e: any) {
      warn(e.message)
    }
  }
  function action(value: string, label: string) {
    confirm(
      label + '?',
      value === 'void'
        ? 'This expense will stay in the history and leave the totals.'
        : value === 'stop'
          ? 'Past expenses remain. No more reminders will be created.'
          : 'Advance to the next due date without recording a payment.',
      label,
      () => void save(path, { action: value, version: s?.version }, 'PATCH', () => done()),
      true,
    )
  }
  return (
    <Page
      title={rule ? 'Scheduled expense' : expense ? 'Expense' : 'Add expense'}
      subtitle={s?.title}
      footer={
        locked ? undefined : (
          <>
            <ErrorText error={error} />
            <Button
              busy={busy}
              onPress={submit}
              title={pay ? 'Record payment' : scheduled ? 'Save schedule' : 'Save expense'}
            />
          </>
        )
      }
    >
      {locked ? (
        <>
          <Notice>
            <T>
              {expense?.voided
                ? 'Voided and excluded from totals.'
                : 'Recorded through a rental agreement.'}
            </T>
          </Notice>
          <Facts
            items={[
              ['Amount', usd(f.amount_cents)],
              ['Vendor', f.vendor],
              ['Category', category[f.category]],
              ['Paid', shortDate(f.paid_on)],
              ['Method', f.method],
              ['Notes', f.notes],
            ]}
          />
        </>
      ) : (
        <>
          {!s ? (
            <SwipeTabPager
              label="Expense type"
              value={mode}
              gap={16}
              items={[
                ['paid', 'Paid expense'],
                ['recurring', 'Recurring'],
              ]}
              onChange={pick}
              renderPage={(pageKey) => {
                const pageScheduled = pageKey === 'recurring'
                return (
                  <View style={{ gap: 16 }}>
                    <Field required label="Expense name" {...field('title')} maxLength={120} />
                    <Picker
                      label="Category"
                      items={options(categories)}
                      value={f.category}
                      onChange={(category) => update({ category })}
                    />
                    <Field label="Vendor" {...field('vendor')} maxLength={120} />
                    <Field
                      label="Amount (USD)"
                      required
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      {...field('amount')}
                    />
                    {pageScheduled ? (
                      <>
                        <Picker
                          label="Repeat"
                          items={options(cadences)}
                          value={f.cadence}
                          onChange={(cadence) => update({ cadence })}
                        />
                        <DateField
                          label="First due"
                          value={f.first_due}
                          onChange={(first_due) => update({ first_due })}
                        />
                        <T muted>
                          We’ll remind you to confirm the amount before it’s counted as paid.
                        </T>
                      </>
                    ) : (
                      <>
                        <DateField
                          label="Paid on"
                          max={today}
                          value={f.paid_on}
                          onChange={(paid_on) => update({ paid_on })}
                        />
                        <Picker
                          label="Method"
                          items={options(methodLabels)}
                          value={f.method}
                          onChange={(method) => update({ method })}
                        />
                        <Field label="Notes" multi maxLength={500} {...field('notes')} />
                      </>
                    )}
                  </View>
                )
              }}
            />
          ) : rule ? (
            <>
              <Facts
                items={[
                  ['Due', shortDate(rule.next_due)],
                  ['Frequency', cadence[rule.cadence]],
                ]}
              />
              <SwipeTabPager
                label="Schedule action"
                value={mode}
                gap={16}
                items={[
                  ['pay', 'Record payment'],
                  ['edit', 'Edit schedule'],
                ]}
                onChange={(v) => {
                  pick(v)
                  update({
                    title: rule.title,
                    category: rule.category,
                    vendor: rule.vendor,
                    amount: asPrice(rule.amount_cents),
                  })
                }}
                renderPage={(pageKey) => {
                  const pagePay = pageKey === 'pay'
                  return (
                    <View style={{ gap: 16 }}>
                      {!pagePay && (
                        <>
                          <Field
                            required
                            label="Expense name"
                            {...field('title')}
                            maxLength={120}
                          />
                          <Picker
                            label="Category"
                            items={options(categories)}
                            value={f.category}
                            onChange={(category) => update({ category })}
                          />
                          <Field label="Vendor" {...field('vendor')} maxLength={120} />
                        </>
                      )}
                      <Field
                        label="Amount (USD)"
                        required
                        keyboardType="decimal-pad"
                        placeholder="0.00"
                        {...field('amount')}
                      />
                      {pagePay && (
                        <>
                          <DateField
                            label="Paid on"
                            max={today}
                            value={f.paid_on}
                            onChange={(paid_on) => update({ paid_on })}
                          />
                          <Picker
                            label="Method"
                            items={options(methodLabels)}
                            value={f.method}
                            onChange={(method) => update({ method })}
                          />
                          <Field label="Notes" multi maxLength={500} {...field('notes')} />
                        </>
                      )}
                    </View>
                  )
                }}
              />
              <Button
                title="Skip this payment"
                kind="soft"
                disabled={busy}
                onPress={() => action('skip', 'Skip payment')}
              />
              <Button
                title="Stop schedule"
                kind="text"
                disabled={busy}
                onPress={() => action('stop', 'Stop schedule')}
              />
            </>
          ) : (
            <>
              <Field
                required
                label="Expense name"
                {...field('title')}
                maxLength={120}
                editable={!expense?.movement_id}
              />
              <Picker
                label="Category"
                items={options(categories)}
                value={f.category}
                disabled={!!expense?.movement_id}
                onChange={(category) => update({ category })}
              />
              <Field label="Vendor" {...field('vendor')} maxLength={120} />
              <Field
                label="Amount (USD)"
                required
                keyboardType="decimal-pad"
                placeholder="0.00"
                {...field('amount')}
              />
              <DateField
                label="Paid on"
                max={today}
                value={f.paid_on}
                onChange={(paid_on) => update({ paid_on })}
              />
              <Picker
                label="Method"
                items={options(methodLabels)}
                value={f.method}
                onChange={(method) => update({ method })}
              />
              <Field label="Notes" multi maxLength={500} {...field('notes')} />
              {expense && (
                <Button
                  title="Void expense"
                  kind="text"
                  icon={Trash2}
                  disabled={busy}
                  onPress={() => action('void', 'Void expense')}
                />
              )}
            </>
          )}
        </>
      )}
    </Page>
  )
}
