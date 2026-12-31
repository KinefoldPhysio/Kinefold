import React, { useDeferredValue, useState } from 'react'
import { View, FlatList } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import {
  Plus,
  ClipboardList,
  Trash2,
  History,
  CalendarPlus,
  FilePenLine,
  MapPin,
  Dumbbell,
  Wallet,
} from 'lucide-react-native'
import { useNav, useSpace, usePeople, useDraft, useRefresh, useRead, useSave } from './data'
import { SwipeTabPager } from './SwipeTabPager'
import {
  Page,
  Button,
  IconButton,
  T,
  Title,
  Line,
  Picker,
  Notice,
  Empty,
  ErrorText,
  Loading,
  Field,
  Finder,
  Fade,
  Toggle,
  Fold,
  Facts,
  Avatar,
  DateField,
} from './ui'
import { confirm, grow, row, col, options, noticeAlert } from './controls'
import { useTheme } from './palette'
import { join, shortDate, when, isClinician, matches } from './logic'
import { dateKey } from '../../src/lib/dates.js'
import { previousVisit } from '../../src/lib/practice.js'
import { observationText, observationsForSave, units } from '../../src/lib/recovery.js'
import { paymentLabel, usd } from '../../src/lib/revenue.js'
import {
  noteFields,
  statusTitle,
  initialPayment,
  pricePayload,
  methodLabels,
  quickFillFields,
} from '../../src/lib/visits.js'
import { linkedArea } from './linked-area'
import { BodyEditor, MapReview, Pain } from './Body'
import { Background } from './Patients'
import { Browse, DoseEditor, ProgramEditor, ProgramContent } from './Exercises'
import type {
  Props,
  Row,
  Patient,
  Visit,
  Records,
  Booking,
  Exercise,
  Observations,
  Pin,
} from './types'

export function Visits() {
  const { member, zone } = useSpace(),
    nav = useNav(),
    c = useTheme(),
    insets = useSafeAreaInsets()
  const [tab, filter] = useState('all'),
    [search, type] = useState(''),
    [choose, open] = useState(false)
  const term = useDeferredValue(search)
  const q = usePeople('/records?view=visits'),
    docs = useRead<Row[]>('/documentation'),
    refresh = useRefresh(q, docs)
  const missing = (docs.data || [])
    .filter((r) => !r.visit_id)
    .map((a) => ({ ...a, status: 'missing', session_date: dateKey(a.starts_at, zone) }))
  const rows: Row[] = [...missing, ...(q.data?.sessions || [])]
  const visitTabs = options({
    all: 'All notes',
    missing: 'Missing',
    draft: 'Drafts',
    complete: 'Done',
  })
  const rowsFor = (key: string) =>
    rows
      .filter(
        (v) =>
          (key === 'all' || v.status === key) &&
          (!term || (q.people.has(v.patient_id) && matches(q.people.get(v.patient_id)!, term))),
      )
      .sort((a, b) => b.session_date.localeCompare(a.session_date))
  return (
    <Page
      root
      title="Visits"
      subtitle={
        q.data && docs.data
          ? join(
              missing.length + ' missing',
              q.data.sessions.filter((s) => s.status === 'draft').length + ' drafts',
            )
          : undefined
      }
      scroll={false}
      right={<IconButton icon={Plus} primary label="Record visit" onPress={() => open(!choose)} />}
    >
      <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }}>
        {choose && (
          <Fade>
            <Picker
              label="Record visit for"
              placeholder="Choose a patient"
              items={(q.data?.patients || [])
                .filter((p) => !p.archived && isClinician(p, member))
                .map((p) => [p.id, p.name, p.phone])}
              onChange={(patient) => {
                open(false)
                nav.push('Note', { patient })
              }}
              searchable
            />
          </Fade>
        )}
        <Finder placeholder="Search patients" value={search} onChange={type} />
      </View>
      <SwipeTabPager
        fill
        headerPaddingHorizontal={20}
        gap={10}
        label="Visit notes filter"
        value={tab}
        onChange={filter}
        items={visitTabs}
        renderBelowTabBar={
          q.error || docs.error ? (
            <ErrorText error={q.error || docs.error} retry={refresh.onRefresh} />
          ) : undefined
        }
        renderPage={(pageKey) => (
          <FlatList
            {...refresh}
            style={{ flex: 1 }}
            data={rowsFor(pageKey)}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 20,
              paddingBottom: insets.bottom + 110,
            }}
            ListEmptyComponent={
              q.isPending || docs.isPending ? (
                <Loading />
              ) : (
                <Empty
                  icon={ClipboardList}
                  title={
                    pageKey === 'missing'
                      ? 'No missing notes'
                      : pageKey === 'draft'
                        ? 'No drafts'
                        : term
                          ? 'No matching visits'
                          : 'No visits yet'
                  }
                />
              )
            }
            renderItem={({ item: v }) => {
              const p = q.people.get(v.patient_id),
                isMissing = v.status === 'missing'
              return (
                <Line
                  leading={<Avatar name={p?.name || ''} />}
                  title={p?.name || 'Patient'}
                  sub={join(
                    isMissing ? when(v.starts_at, zone) : shortDate(v.session_date),
                    v.pain_score != null ? 'Pain ' + v.pain_score + '/10' : '',
                  )}
                  trailing={
                    <T
                      size={13}
                      weight={1}
                      color={isMissing ? c.danger : v.status === 'draft' ? c.blue : c.muted}
                    >
                      {isMissing ? 'Missing' : v.status === 'draft' ? 'Draft' : 'Complete'}
                    </T>
                  }
                  onPress={() =>
                    isMissing
                      ? nav.push('Note', { patient: v.patient_id, appointment: v.id })
                      : v.status === 'draft' && v.practitioner === member.id
                        ? nav.push('Note', { patient: v.patient_id, id: v.id })
                        : nav.push('Visit', { id: v.id })
                  }
                />
              )
            }}
          />
        )}
      />
    </Page>
  )
}
export function VisitScreen({ route, navigation }: Props<'Visit'>) {
  const { id } = route.params,
    { member, rights, team } = useSpace()
  const q = useRead<Records>('/records?view=visit&visit=' + id, 0)
  const { error, busy, save } = useSave(),
    refresh = useRefresh(q)
  const s = q.data?.sessions.find((v) => v.id === id),
    person = q.data?.patients[0]
  if (!s || !person || q.error)
    return (
      <Page title="Visit">
        {q.error ? (
          <ErrorText error={q.error} retry={q.refetch} />
        ) : q.data ? (
          <Empty title="Visit unavailable" />
        ) : (
          <Loading />
        )}
      </Page>
    )
  const own = member.id === s.practitioner
  const edit = () => navigation.push('Note', { id, patient: person.id })
  return (
    <Page
      title={shortDate(s.session_date)}
      subtitle={join(statusTitle[s.status], team.find((t) => t.id === s.practitioner)?.name)}
      refresh={refresh}
      right={own ? <IconButton label="Edit visit" icon={FilePenLine} onPress={edit} /> : undefined}
    >
      <Line
        title={person.name}
        sub={person.condition}
        leading={<Avatar name={person.name} />}
        onPress={() => navigation.push('Patient', { id: person.id })}
      />
      {s.status === 'draft' && own && <Button title="Continue note" onPress={edit} />}
      <Facts
        items={[
          ['Pain score', s.pain_score != null ? s.pain_score + '/10' : null],
          ...noteFields.map(([k, n]) => [n, s[k]] as [string, unknown]),
          ['Follow-up date', s.follow_up && shortDate(s.follow_up)],
        ]}
      />
      {!!s.observations?.pins.length && (
        <Fold title="Body map" detail={String(s.observations.pins.length)}>
          <MapReview pins={s.observations.pins} />
        </Fold>
      )}
      {s.observations && (
        <Facts items={[['Findings and recovery', observationText(s.observations)]]} />
      )}
      {!!s.program && (
        <Line
          title="Home exercises"
          sub={s.program.items.length === 1 ? '1 exercise' : s.program.items.length + ' exercises'}
          icon={Dumbbell}
          onPress={() => navigation.push('Program', { id })}
        />
      )}
      {rights.payments && s.amount_cents != null && (
        <Line
          title={join(usd(s.amount_cents), paymentLabel(s))}
          icon={Wallet}
          sub={join(
            s.method && methodLabels[s.method as keyof typeof methodLabels],
            s.paid_at && shortDate(s.paid_at),
          )}
          onPress={() => navigation.push('Payments', { patient: person.id })}
        />
      )}
      {!person.archived && (
        <Line
          icon={CalendarPlus}
          title="Schedule follow-up"
          onPress={() =>
            navigation.push('Appointment', { patient: person.id, day: s.follow_up || undefined })
          }
        />
      )}
      <Line
        title="Visit revisions"
        icon={History}
        onPress={() => navigation.push('History', { type: 'visits', id })}
      />
      {own && rights.remove && (
        <Button
          kind="danger"
          title="Delete visit"
          disabled={busy}
          icon={Trash2}
          onPress={() =>
            confirm(
              'Delete visit?',
              'This removes the note, prior revisions and its linked payment. A completed appointment will need a new note.',
              'Delete',
              () =>
                void save('/visits/' + id, { version: s.version }, 'DELETE', () =>
                  navigation.goBack(),
                ),
              true,
            )
          }
        />
      )}
      <ErrorText error={error} />
    </Page>
  )
}
export function Note({ route, navigation }: Props<'Note'>) {
  const { id, patient, appointment } = route.params
  const { member } = useSpace()
  const q = useRead<Records>('/records?view=chart&patient=' + patient)
  const a = useRead<Booking>(appointment ? '/appointments/' + appointment : null, 0)
  const person = q.data?.patients[0],
    record = q.data?.sessions.find((v) =>
      id ? v.id === id : appointment && v.appointment_id === appointment,
    )
  if ((q.error && !q.data) || (a.error && !a.data))
    return (
      <Page title="Visit">
        <ErrorText
          error={q.error || a.error}
          retry={() => {
            void q.refetch()
            if (appointment) void a.refetch()
          }}
        />
      </Page>
    )
  if (!q.data || (appointment && !a.data))
    return (
      <Page title="Visit">
        <Loading />
      </Page>
    )
  if (
    !person ||
    !isClinician(person, member) ||
    (id && !record) ||
    (record && record.practitioner !== member.id) ||
    (a.data && (a.data.patient_id !== person.id || a.data.practitioner !== member.id))
  )
    return (
      <Page title="Visit">
        <Empty title="This visit is unavailable" />
      </Page>
    )
  return (
    <Editor
      patient={person}
      sessions={q.data.sessions}
      record={record}
      appointment={a.data}
      navigation={navigation}
    />
  )
}
const Child = createNativeStackNavigator<{
  Write: undefined
  Body: undefined
  Browse: undefined
  Dose: undefined
}>()
function Editor({
  patient,
  sessions,
  record,
  appointment,
  navigation,
}: {
  patient: Patient
  sessions: Visit[]
  record?: Visit
  appointment?: Booking
  navigation: Props<'Note'>['navigation']
}) {
  const c = useTheme(),
    { rights, zone, today } = useSpace()
  const {
    form: f,
    field,
    update,
    done,
    busy,
    save,
    warn,
    error,
  } = useDraft<Row>(() => ({
    ...Object.fromEntries(noteFields.map(([k]) => [k, ''])),
    pain_score: null,
    follow_up: null,
    observations: null,
    program: null,
    patient_id: patient.id,
    appointment_id: appointment?.id || null,
    session_date: appointment ? dateKey(appointment.starts_at, zone) : today,
    ...record,
    fee: initialPayment(record, today),
    feeChanged: false,
  }))
  const previous = previousVisit(sessions, f)
  const [copy, setCopy] = useState(false),
    [review, setReview] = useState(false)
  const [entry, choose] = useState<Row>({}),
    [index, pick] = useState(-1),
    [group, filter] = useState<ReturnType<typeof linkedArea>>(null)
  const obs: Observations = f.observations || {
    pins: [],
    measures: [],
    adherence: null,
    milestone: '',
  }
  const patch = (fields: Partial<Observations>) => update({ observations: { ...obs, ...fields } })
  const fee = (fields: Row) => update({ feeChanged: true, fee: { ...f.fee, ...fields } })
  const payments = useRead(
    rights.payments && f.appointment_id && record?.status !== 'complete'
      ? '/payments?patient_id=' + patient.id
      : null,
  )
  const billed =
    record?.payment_count > 0 ||
    payments.data?.charges.some((p: Row) => p.appointment_id === f.appointment_id)
  const [section, setSection] = useState('assess')
  const quick = quickFillFields(previous, patient, f)
  function input(key: string, placeholder = '') {
    return (
      <Field
        key={key}
        multi
        maxLength={10000}
        label={noteFields.find(([k]) => k === key)?.[1]}
        placeholder={placeholder}
        {...field(key)}
      />
    )
  }
  function submit(status: 'draft' | 'complete') {
    try {
      if (status === 'complete' && !f.treatment.trim()) {
        setSection('treat')
        throw Error('Add treatment performed or save a draft.')
      }
      if (copy && !review) throw Error('Review the copied fields before saving.')
      if (f.follow_up && f.follow_up < f.session_date) {
        setSection('plan')
        throw Error('Follow-up cannot be before the visit.')
      }
      if (status === 'draft' && f.feeChanged && f.fee.amount !== '') {
        setSection('plan')
        throw Error('Clear the amount or complete the note to record payment.')
      }
      if (f.feeChanged && billed) {
        setSection('plan')
        throw Error('Review this payment in Payments before editing.')
      }
      const observations = observationsForSave(obs)
      if (
        observations?.measures.some((m: Row) =>
          [m.value, m.goal].some(
            (v) => v != null && (!Number.isFinite(v) || Math.abs(v) > 1000000),
          ),
        )
      ) {
        setSection('assess')
        throw Error('Check each measurement and target.')
      }
      if (
        observations?.adherence != null &&
        (!Number.isFinite(observations.adherence) ||
          observations.adherence < 0 ||
          observations.adherence > 100)
      ) {
        setSection('assess')
        throw Error('Use 0 to 100 for adherence.')
      }
      const body = {
        ...Object.fromEntries(noteFields.map(([k]) => [k, f[k] || ''])),
        patient_id: patient.id,
        session_date: f.session_date,
        appointment_id: f.appointment_id,
        follow_up: f.follow_up || null,
        status,
        pain_score: f.pain_score,
        observations,
        ...(rights.prescribe ? { program: f.program || null } : {}),
        ...(f.id ? { version: f.version } : {}),
        ...(rights.payments && f.feeChanged && status === 'complete'
          ? { payment: pricePayload(f.fee, f.charge_version) }
          : {}),
      }
      const send = () =>
        void save(f.id ? '/visits/' + f.id : '/visits', body, f.id ? 'PUT' : 'POST', (result) =>
          done(() => {
            const routes = navigation.getState().routes
            const prior = routes.at(-2)
            if (prior?.name === 'Visit' && (prior.params as { id: string })?.id === result.id)
              navigation.goBack()
            else navigation.replace('Visit', { id: result.id })
          }),
        )
      if (f.status === 'complete' && record?.program)
        confirm(
          'Save a revision?',
          'Any active exercise link for this visit will close. Share a new link after saving.',
          'Save revision',
          send,
        )
      else send()
    } catch (e: any) {
      warn(e.message)
    }
  }
  return (
    <Child.Navigator
      screenOptions={{ headerShown: false, animation: c.reduced ? 'none' : 'default' }}
    >
      <Child.Screen name="Write">
        {({ navigation: child }) => (
          <Page
            title={f.id ? (f.status === 'draft' ? 'Continue note' : 'Edit visit') : 'Record visit'}
            subtitle={patient.name}
            onBack={() => navigation.goBack()}
            footer={
              <>
                {copy && (
                  <Toggle
                    label="I reviewed the copied details for this visit."
                    value={review}
                    onChange={setReview}
                  />
                )}
                <ErrorText error={error} />
                <View style={[row, { gap: 8 }]}>
                  {f.status !== 'complete' && (
                    <View style={grow}>
                      <Button
                        title="Save draft"
                        kind="soft"
                        disabled={busy}
                        onPress={() => submit('draft')}
                      />
                    </View>
                  )}
                  <View style={{ flex: 1.4 }}>
                    <Button
                      title={f.status === 'complete' ? 'Save changes' : 'Complete visit'}
                      busy={busy}
                      onPress={() => submit('complete')}
                    />
                  </View>
                </View>
              </>
            }
          >
            {!!previous?.plan && (
              <Notice>
                <T color={c.brand} weight={2}>
                  Next session reminder
                </T>
                <T>{previous.plan}</T>
              </Notice>
            )}
            <View>
              <Background person={patient} />
              {previous && (
                <Fold title="Last visit" detail={shortDate(previous.session_date)}>
                  <Facts
                    items={[
                      ['Treatment', previous.treatment],
                      ['Response', previous.progress],
                      ['Assessment', previous.assessment],
                      ['Notes', previous.notes],
                    ]}
                  />
                </Fold>
              )}
              {!!quick.length && (
                <Fold title="Quick fill from last visit">
                  <T muted>Tap only the details that apply today. Existing fields stay intact.</T>
                  {quick.map(([key, label, text]) => (
                    <Line
                      key={key}
                      title={label}
                      sub={text}
                      onPress={() => {
                        update({ [key]: text })
                        setCopy(true)
                        setReview(false)
                      }}
                    />
                  ))}
                </Fold>
              )}
            </View>
            <DateField
              label="Visit date"
              disabled={!!f.appointment_id}
              value={f.session_date}
              onChange={(session_date) => update({ session_date })}
            />
            <SwipeTabPager
              label="Visit note section"
              value={section}
              onChange={setSection}
              gap={16}
              items={[
                ['assess', 'Assess'],
                ['treat', 'Treat'],
                ['plan', 'Plan'],
              ]}
              renderPage={(sec) => {
                const extraAssess = [
                  f.msk_ultrasound?.trim(),
                  f.pain_management?.trim(),
                  obs.measures.length ? 'm' : '',
                  obs.adherence !== '' ? 'a' : '',
                  obs.milestone?.trim(),
                ].filter(Boolean).length
                return (
                  <View style={{ gap: 16 }}>
                    {sec === 'assess' && (
                      <>
                        {input('symptoms')}
                        <Pain
                          value={f.pain_score}
                          onChange={(pain_score) => update({ pain_score })}
                        />
                        <Line
                          title="Body map"
                          icon={MapPin}
                          sub={
                            obs.pins.length
                              ? obs.pins.length === 1
                                ? '1 finding'
                                : obs.pins.length + ' findings'
                              : 'Mark a point, circle or area'
                          }
                          onPress={() => child.push('Body')}
                        />
                        {input('assessment')}
                        <Fold
                          title="Imaging, pain plan & measurements"
                          initial={extraAssess > 0}
                          detail={extraAssess ? String(extraAssess) : undefined}
                        >
                          {input('msk_ultrasound')}
                          {input('pain_management')}
                          <Measurements obs={obs} patch={patch} />
                        </Fold>
                      </>
                    )}
                    {sec === 'treat' && (
                      <>
                        {input('treatment', 'What was done today?')}
                        {input('progress', 'Response to treatment and change since the last visit')}
                        {input('notes')}
                        {rights.prescribe ? (
                          <>
                            <Title small>Home exercises</Title>
                            <ProgramEditor
                              program={f.program}
                              previous={previous?.program}
                              change={(program) => update({ program })}
                              browse={() => {
                                filter(null)
                                child.push('Browse')
                              }}
                              edit={(i) => {
                                choose(f.program.items[i])
                                pick(i)
                                child.push('Dose')
                              }}
                            />
                          </>
                        ) : f.program ? (
                          <ProgramContent program={f.program} />
                        ) : null}
                      </>
                    )}
                    {sec === 'plan' && (
                      <>
                        {input('plan')}
                        <DateField
                          label="Follow-up date"
                          min={f.session_date}
                          value={f.follow_up}
                          optional
                          onChange={(follow_up) => update({ follow_up })}
                        />
                        {rights.payments && (
                          <Fold
                            title="Payment"
                            initial={!!f.fee.amount}
                            detail={f.fee.amount ? '$' + f.fee.amount : ''}
                          >
                            {billed ? (
                              <Line
                                title="Review payment"
                                icon={Wallet}
                                onPress={() => navigation.push('Payments', { patient: patient.id })}
                              />
                            ) : (
                              <>
                                <Field
                                  label="Visit price in USD"
                                  keyboardType="decimal-pad"
                                  value={f.fee.amount}
                                  onChangeText={(amount) => fee({ amount })}
                                />
                                {Number(f.fee.amount) > 0 && (
                                  <>
                                    <Toggle
                                      label="Received"
                                      value={f.fee.received === 'yes'}
                                      onChange={(v) =>
                                        fee({ received: v ? 'yes' : 'no', paid_at: today })
                                      }
                                    />
                                    {f.fee.received === 'yes' && (
                                      <>
                                        <Picker
                                          label="Method"
                                          items={[['', 'Unspecified'], ...options(methodLabels)]}
                                          value={f.fee.method}
                                          onChange={(method) => fee({ method })}
                                        />
                                        <DateField
                                          label="Received on"
                                          max={today}
                                          value={f.fee.paid_at}
                                          onChange={(paid_at) => fee({ paid_at })}
                                        />
                                      </>
                                    )}
                                  </>
                                )}
                              </>
                            )}
                          </Fold>
                        )}
                      </>
                    )}
                  </View>
                )
              }}
            />
          </Page>
        )}
      </Child.Screen>
      <Child.Screen name="Body">
        {({ navigation: child }) => (
          <BodyEditor
            initial={obs.pins}
            onDone={(pins) => patch({ pins })}
            onExercises={
              rights.prescribe
                ? (pin: Pin) => {
                    filter(linkedArea(pin))
                    child.push('Browse')
                  }
                : undefined
            }
          />
        )}
      </Child.Screen>
      <Child.Screen name="Browse">
        {({ navigation: child }) => (
          <Browse
            group={group || undefined}
            pick={(e) => {
              if (f.program?.items.length >= 30)
                return noticeAlert('The program already has 30 exercises.')
              choose(e)
              pick(-1)
              child.push('Dose')
            }}
          />
        )}
      </Child.Screen>
      <Child.Screen name="Dose">
        {({ navigation: child }) => (
          <DoseEditor
            source={entry}
            save={(v: Exercise) => {
              const items = [...(f.program?.items || [])]
              if (index < 0) items.push(v)
              else items[index] = v
              update({ program: { items, instructions: f.program?.instructions || '' } })
              if (index >= 0) child.goBack()
              else child.pop(2)
            }}
          />
        )}
      </Child.Screen>
    </Child.Navigator>
  )
}
function Measurements({
  obs,
  patch,
}: {
  obs: Observations
  patch: (v: Partial<Observations>) => void
}) {
  const rows = obs.measures
  function change(i: number, fields: Row) {
    patch({ measures: rows.map((item, j) => (i === j ? { ...item, ...fields } : item)) })
  }
  return (
    <Fold title="Measurements and recovery" detail={rows.length ? String(rows.length) : ''}>
      {rows.map((m, i) => (
        <View key={i} style={col}>
          <Field
            label="Measurement"
            maxLength={80}
            value={m.name}
            onChangeText={(name) => change(i, { name })}
          />
          <View style={row}>
            <View style={grow}>
              <Field
                label="Value"
                keyboardType="numbers-and-punctuation"
                value={String(m.value ?? '')}
                onChangeText={(value) => change(i, { value })}
              />
            </View>
            <View style={grow}>
              <Field
                label="Goal"
                keyboardType="numbers-and-punctuation"
                value={String(m.goal ?? '')}
                onChangeText={(goal) => change(i, { goal })}
              />
            </View>
            <View style={grow}>
              <Picker
                label="Unit"
                items={units.map((u) => [u, u])}
                value={m.unit}
                onChange={(unit) => change(i, { unit })}
              />
            </View>
          </View>
          <Button
            small
            kind="danger"
            title="Remove measurement"
            onPress={() => patch({ measures: rows.filter((_, j) => i !== j) })}
          />
        </View>
      ))}
      <Button
        title="Add measurement"
        icon={Plus}
        kind="soft"
        disabled={rows.length >= 24}
        onPress={() =>
          patch({ measures: [...rows, { name: '', unit: '°', value: '', goal: null }] })
        }
      />
      <Field
        label="Reported exercise adherence (%)"
        value={String(obs.adherence ?? '')}
        onChangeText={(adherence) => patch({ adherence })}
        keyboardType="decimal-pad"
      />
      <Field
        multi
        label="Milestone"
        value={obs.milestone}
        onChangeText={(milestone) => patch({ milestone })}
        maxLength={600}
      />
    </Fold>
  )
}
