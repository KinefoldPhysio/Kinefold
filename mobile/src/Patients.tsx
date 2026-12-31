import React, { useMemo, useState, useDeferredValue } from 'react'
import { View, FlatList, Linking } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  CalendarPlus,
  Archive,
  Phone,
  MessageSquare,
  UserPlus,
  Pencil,
  FilePenLine,
  UsersRound,
  SlidersHorizontal,
  Check,
  History as HistoryIcon,
  Trash2,
  CalendarDays,
  Wallet,
} from 'lucide-react-native'
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js'
import { clinicianList } from '../../src/lib/roles.js'
import { directoryRows, possibleDuplicates } from '../../src/lib/practice.js'
import { patientProgress } from '../../src/lib/patient-progress.js'
import { profileSummary } from '../../src/lib/patient-summary.js'
import { comparisons, observationText } from '../../src/lib/recovery.js'
import { usd, paymentSummary, paymentLabel } from '../../src/lib/revenue.js'
import { noteFields } from '../../src/lib/visits.js'
import { dose } from '../../src/lib/prescriptions.js'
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
  Finder,
  Fade,
  Toggle,
  Fold,
  Facts,
  Avatar,
} from './ui'
import { confirm, grow, row, col, options, type Options, noticeAlert } from './controls'
import { useNav, useSpace, useChart, useDraft, useRefresh, useRead, useSave } from './data'
import { join, shortDate, when, isClinician, intakeBody } from './logic'
import { Reveal } from './Reveal'
import { SwipeTabPager } from './SwipeTabPager'
import { useTheme } from './palette'
import type { Props, Row, Patient, Visit, Records, Intake, Tab, Question } from './types'
import countries from './regions.json'

const medicalFields = [
  ['condition', 'Diagnosis'],
  ['pain_management', 'Pain management plan'],
  ['underlying_conditions', 'Relevant history'],
  ['medication', 'Medication'],
  ['symptoms', 'Symptoms'],
  ['imaging_findings', 'Imaging findings'],
  ['assessment', 'Clinical assessment'],
  ['history', 'Earlier medical notes'],
  ['goals', 'Treatment goals'],
  ['referred_by', 'Referred by'],
]
const countryList: Options = getCountries()
  .map((code) => [code, countries[code] + '  +' + getCountryCallingCode(code)] as [string, string])
  .sort((a, b) => a[1].localeCompare(b[1]))
export function PhoneField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { zone } = useSpace()
  const c = useTheme()
  const parsed = parsePhoneNumberFromString(value || '')
  const [country, set] = useState<CountryCode | undefined>(
    parsed?.country || (!value?.startsWith('+') && zone === 'Asia/Beirut' ? 'LB' : undefined),
  )
  const [text, type] = useState(parsed?.country ? parsed.formatNational() : value || '')
  function update(t: string, region?: CountryCode) {
    const format = new AsYouType(region)
    const formatted = format.input(t)
    const number = format.getNumber()
    const intl = t.trim().startsWith('+')
    if (intl) set(format.getCountry())
    type(
      intl && number?.country && number.isPossible()
        ? number.formatNational()
        : t.length < text.length
          ? t
          : formatted || t,
    )
    onChange(number?.number || t.trim())
  }
  const prefix =
    country && !text.trim().startsWith('+')
      ? '+' + getCountryCallingCode(country)
      : country || 'Code'
  return (
    <Field
      label="Phone number"
      value={text}
      prefix={
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Picker
            label="Country or region"
            value={country}
            items={countryList}
            compact
            inline={prefix}
            onChange={(v) => {
              const next = v as CountryCode
              set(next)
              if (text) update(parsed?.nationalNumber || text.replace(/^\+/, ''), next)
            }}
          />
          <View style={{ height: 23, width: 1, backgroundColor: c.rule }} />
        </View>
      }
      placeholder={country ? 'Phone number' : '+ Country code and number'}
      keyboardType="phone-pad"
      autoComplete="tel"
      onChangeText={(t) => update(t, country)}
      maxLength={30}
    />
  )
}
export function Patients() {
  const nav = useNav(),
    { member, rights } = useSpace(),
    c = useTheme(),
    insets = useSafeAreaInsets()
  const q = useRead<Records>('/records?view=directory'),
    refresh = useRefresh(q)
  const [search, type] = useState(''),
    [archive, show] = useState('active'),
    [sort, order] = useState('name'),
    [filters, expand] = useState(false)
  const deferred = useDeferredValue(search)
  const activePeople = useMemo(
    () => directoryRows(q.data?.patients || [], [], deferred, false, sort),
    [q.data, sort, deferred],
  )
  const archivedPeople = useMemo(
    () => directoryRows(q.data?.patients || [], [], deferred, true, sort),
    [q.data, sort, deferred],
  )
  return (
    <Page
      root
      title="Patients"
      scroll={false}
      right={
        <View style={row}>
          {rights.clinical && (
            <IconButton
              label="Sort and filter"
              icon={SlidersHorizontal}
              onPress={() => expand(!filters)}
            />
          )}
          {member.job !== 'junior' && (
            <IconButton
              primary
              label="New patient"
              icon={UserPlus}
              onPress={() => nav.push('Intake', {})}
            />
          )}
        </View>
      }
    >
      <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
        <Finder
          value={search}
          onChange={type}
          placeholder={rights.clinical ? 'Name, phone or diagnosis' : 'Name or phone'}
        />
      </View>
      <SwipeTabPager
        fill
        headerPaddingHorizontal={20}
        gap={8}
        label="Patient directory filter"
        items={options({ active: 'Current', archived: 'Archived' })}
        value={archive}
        onChange={show}
        renderBelowTabBar={
          <View>
            <Reveal open={filters}>
              <Picker
                compact
                label="Sort and filter"
                items={options({
                  name: 'Name',
                  latest: 'Most recent visit',
                  new: 'No visits',
                  ...(rights.payments ? { pending: 'Outstanding balance' } : {}),
                })}
                value={sort}
                onChange={order}
              />
            </Reveal>
            <Reveal open={sort !== 'name' && !filters}>
              <Button title="Clear filters" small kind="text" onPress={() => order('name')} />
            </Reveal>
            {q.error ? <ErrorText error={q.error} retry={q.refetch} /> : null}
          </View>
        }
        renderPage={(pageKey) => (
          <FlatList
            {...refresh}
            style={{ flex: 1 }}
            data={pageKey === 'archived' ? archivedPeople : activePeople}
            keyExtractor={(r) => r.person.id}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: 20,
              paddingBottom: 108 + insets.bottom,
            }}
            ListEmptyComponent={
              q.isPending ? (
                <Loading />
              ) : q.error ? undefined : (
                <Empty
                  icon={UsersRound}
                  title={
                    search || sort !== 'name'
                      ? 'No matching patients'
                      : pageKey === 'active'
                        ? 'No patients yet'
                        : 'No archived patients'
                  }
                  detail={search ? 'Try a name or phone number.' : undefined}
                >
                  {pageKey === 'active' && !search && member.job !== 'junior' && (
                    <Button
                      kind="text"
                      icon={UserPlus}
                      title="Register patient"
                      onPress={() => nav.push('Intake', {})}
                    />
                  )}
                </Empty>
              )
            }
            renderItem={({ item: { person: p, lastVisit, pending } }) => (
              <Line
                leading={<Avatar name={p.name} />}
                title={p.name}
                sub={join(p.condition || p.phone, lastVisit && shortDate(lastVisit))}
                trailing={
                  pending > 0 ? (
                    <T color={c.danger} size={14} weight={2}>
                      {usd(pending)}
                    </T>
                  ) : null
                }
                onPress={() => nav.push('Patient', { id: p.id })}
              />
            )}
          />
        )}
      />
    </Page>
  )
}
function Answer({ q, value, onChange }: { q: Question; value: any; onChange: (v: any) => void }) {
  const label = q.label + (q.required ? ' *' : '')
  if (q.type === 'boolean')
    return (
      <View style={{ gap: 8 }}>
        <T weight={1} size={15}>
          {label}
        </T>
        <Segment
          label={label}
          value={value == null ? '' : String(value)}
          items={options({ true: 'Yes', false: 'No', '': 'Clear' })}
          onChange={(v) => onChange(v === '' ? null : v === 'true')}
        />
      </View>
    )
  if (q.type === 'choice')
    return (
      <Picker
        label={label}
        items={['', ...q.options].map((o) => [o, o || 'Unanswered'])}
        value={value ?? ''}
        onChange={onChange}
      />
    )
  return (
    <Field
      label={label}
      keyboardType={q.type === 'number' ? 'decimal-pad' : 'default'}
      value={String(value ?? '')}
      maxLength={1200}
      onChangeText={onChange}
    />
  )
}
function Assessment({
  value,
  change,
  templates,
}: {
  value: Intake
  change: (v: Intake) => void
  templates: Row[]
}) {
  const [selected, choose] = useState('')
  const [source, pick] = useState(() =>
    value.tabs.length
      ? templates.find((t) => JSON.stringify(t.tabs) === JSON.stringify(value.tabs))?.form_id ||
        'archived'
      : '',
  )
  const tabs = value.tabs.filter((t) => t.questions.length)
  const tab = tabs.find((t) => t.id === selected) || tabs[0]
  const count = (t: Tab) =>
    t.questions.filter((q) => value.answers[q.id] != null && value.answers[q.id] !== '').length
  function swap(id: string) {
    if (id === source) return
    const apply = () => {
      const next = templates.find((t) => t.form_id === id)
      pick(id)
      choose('')
      change({ tabs: next?.tabs || [], answers: {}, summary: '' })
    }
    if (tabs.some(count) || value.summary)
      confirm(
        'Replace this assessment?',
        'Answers and summary on this form will be replaced when you save.',
        'Replace',
        apply,
        true,
      )
    else apply()
  }
  return (
    <View style={col}>
      <Title>Assessment</Title>
      {!!templates.length && (
        <Picker
          label="Questionnaire"
          value={source}
          items={[
            ['', 'No questionnaire'],
            ...(source === 'archived'
              ? [['archived', 'Saved assessment'] as [string, string]]
              : []),
            ...templates.map(
              (t) => [t.form_id, t.name + (t.preferred ? ' (default)' : '')] as [string, string],
            ),
          ]}
          placeholder="Choose a template"
          onChange={swap}
        />
      )}
      {!!tab && (
        <>
          {tabs.length > 1 && (
            <Picker
              label="Section"
              value={tab.id}
              onChange={choose}
              items={tabs.map((t) => [
                t.id,
                t.title,
                count(t) + ' of ' + t.questions.length + ' answered',
              ])}
            />
          )}
          <Fade key={tab.id}>
            <T weight={2} size={17}>
              {tab.title}
            </T>
            {tab.questions.map((q) => (
              <Answer
                key={q.id}
                q={q}
                value={value.answers[q.id]}
                onChange={(answer) =>
                  change({
                    ...value,
                    answers: { ...value.answers, [q.id]: answer },
                    summary: /^Answer overview/.test(value.summary) ? '' : value.summary,
                  })
                }
              />
            ))}
            {tabs.indexOf(tab) < tabs.length - 1 && (
              <Button
                kind="soft"
                title="Next section"
                onPress={() => choose(tabs[tabs.indexOf(tab) + 1].id)}
              />
            )}
          </Fade>
          <Field
            label="Assessment summary"
            multi
            value={/^Answer overview/.test(value.summary) ? '' : value.summary}
            onChangeText={(summary) => change({ ...value, summary })}
            maxLength={10000}
          />
        </>
      )}
    </View>
  )
}
export function IntakeScreen({ route }: Props<'Intake'>) {
  const { id } = route.params,
    { rights } = useSpace()
  const q = useRead<Records>(id ? '/records?view=edit&patient=' + id : '/records')
  const templates = useRead(rights.clinical ? '/intake-template' : null)
  if (
    !q.data ||
    (templates.isPending && rights.clinical && !templates.error) ||
    (id && !q.data.patients.length)
  )
    return (
      <Page title={id ? 'Edit patient' : 'New patient'}>
        {q.error ? (
          <ErrorText error={q.error} retry={q.refetch} />
        ) : q.data && id && !q.data.patients.length ? (
          <Empty title="Record unavailable" />
        ) : (
          <Loading />
        )}
      </Page>
    )
  return (
    <Editor
      booking={route.params.booking}
      person={id ? q.data.patients[0] : undefined}
      records={q.data}
      templates={templates.data}
      templateError={templates.error}
      retry={templates.refetch}
    />
  )
}
function Editor({
  person,
  records,
  templates,
  templateError,
  retry,
  booking,
}: {
  booking?: boolean
  person?: Patient
  records: Records
  templates?: Row
  templateError: unknown
  retry: () => void
}) {
  const { team, member, rights } = useSpace(),
    nav = useNav()
  const staff = clinicianList(team) as typeof team
  const {
    form: f,
    field,
    update,
    busy,
    error,
    warn,
    save,
    done,
  } = useDraft<Row>(() => ({
    name: '',
    age: '',
    phone: '',
    contact_allowed: false,
    practitioner: rights.clinical ? member.id : staff[0]?.id || '',
    cover: null,
    ...Object.fromEntries(medicalFields.map(([k]) => [k, ''])),
    ...person,
    intake: person?.intake || {
      tabs: person ? [] : templates?.tabs || [],
      answers: {},
      summary: '',
    },
  }))
  const [section, setSection] = useState('details')
  const clinical = isClinician(f as Patient, member) && (!person || isClinician(person, member))
  const duplicates = possibleDuplicates(f, records.patients)
  function assign(key: string, id: string) {
    const next = { ...f, [key]: id || null }
    if (clinical && !isClinician(next as Patient, member))
      confirm(
        'Change clinical access?',
        'Without this assignment, you cannot save any clinical edits.',
        'Change assignment',
        () => update({ [key]: id || null }),
      )
    else update({ [key]: id || null })
  }
  function submit() {
    try {
      if (!f.name.trim() || !f.practitioner) {
        setSection('details')
        throw Error('Enter a name and select a physiotherapist.')
      }
      const age = f.age === '' || f.age == null ? null : Number(f.age)
      if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130)) {
        setSection('details')
        throw Error('Enter an age between 0 and 130.')
      }
      if (
        f.phone &&
        f.phone !== person?.phone &&
        !parsePhoneNumberFromString(f.phone)?.isPossible()
      ) {
        setSection('details')
        throw Error('Check the phone number and country code.')
      }
      if (f.contact_allowed && !f.phone) {
        setSection('details')
        throw Error('Enter a phone number before recording contact consent.')
      }
      const body: Row = {
        name: f.name.trim(),
        phone: f.phone || '',
        age,
        contact_allowed: f.contact_allowed,
        practitioner: f.practitioner,
        cover: f.cover,
      }
      if (person) body.version = f.version
      if (clinical) {
        for (const [key] of medicalFields) body[key] = f[key] || ''
        try {
          body.intake = intakeBody(f.intake)
        } catch (err) {
          setSection('clinical')
          throw err
        }
      }
      const run = () =>
        void save(
          person ? '/patients/' + person.id : '/patients',
          body,
          person ? 'PATCH' : 'POST',
          (result) =>
            done(
              person
                ? undefined
                : () =>
                    booking
                      ? nav.popTo('Appointment', { patient: result.id }, { merge: true })
                      : nav.replace('Patient', { id: result.id }),
            ),
        )
      if (!person && duplicates.length)
        confirm(
          'Possible duplicate',
          'Another record has this name or number. Register a separate patient?',
          'Register separately',
          run,
        )
      else run()
    } catch (e: any) {
      warn(e.message)
    }
  }
  function clinicalInput(key: string, name: string) {
    return (
      <Field
        key={key}
        label={name}
        value={f[key] || ''}
        onChangeText={(v) => update({ [key]: v })}
        multi={!['condition', 'referred_by', 'medication'].includes(key)}
        maxLength={['condition', 'referred_by'].includes(key) ? 300 : 10000}
      />
    )
  }
  const backgroundKeys = medicalFields.filter(
    ([k]) => !['condition', 'referred_by', 'goals'].includes(k) && (k !== 'history' || !!person?.history),
  )
  const filledBackground = [...backgroundKeys, ['goals', 'Treatment goals'] as [string, string]].filter(
    ([k]) => Boolean(String(f[k] || '').trim()),
  ).length
  const detailsForm = (
    <View style={{ gap: 16 }}>
      <Field
        label="Full name"
        required
        maxLength={160}
        autoComplete="off"
        autoCapitalize="words"
        {...field('name')}
      />
      <Field label="Age" keyboardType="number-pad" maxLength={3} {...field('age')} />
      <PhoneField value={f.phone} onChange={(phone) => update({ phone })} />
      {!!duplicates.length && (
        <Notice>
          <T weight={2}>Possible duplicate</T>
          {duplicates.slice(0, 3).map((p: Patient) => (
            <Line
              key={p.id}
              title={p.name}
              sub={join(p.phone, p.archived && 'Archived')}
              onPress={() => nav.push('Patient', { id: p.id })}
            />
          ))}
        </Notice>
      )}
      <Toggle
        label="WhatsApp consent"
        detail="Only enable this if the patient agreed to appointment messages."
        value={f.contact_allowed}
        onChange={(contact_allowed) => update({ contact_allowed })}
      />
      {(rights.admin || (rights.desk && !person)) && (
        <Picker
          label="Physiotherapist"
          items={staff.filter((t) => t.id !== f.cover).map((t) => [t.id, t.name])}
          value={f.practitioner}
          onChange={(id) => assign('practitioner', id)}
        />
      )}
      {rights.admin && staff.length > 1 && (
        <Picker
          label="Covering therapist"
          items={[
            ['', 'None'],
            ...staff
              .filter((t) => t.id !== f.practitioner)
              .map((t) => [t.id, t.name] as [string, string]),
          ]}
          value={f.cover || ''}
          onChange={(id) => assign('cover', id)}
        />
      )}
    </View>
  )
  const clinicalForm = (
    <View style={{ gap: 16 }}>
      {clinicalInput('condition', 'Primary condition')}
      {clinicalInput('referred_by', 'Referred by')}
      <Fold
        title="Medical background & goals"
        initial={filledBackground > 0}
        detail={filledBackground ? String(filledBackground) : undefined}
      >
        {backgroundKeys.map(([k, n]) => clinicalInput(k, n))}
        {clinicalInput('goals', 'Treatment goals')}
      </Fold>
      <ErrorText error={templateError} retry={retry} />
      {!!(templates?.forms?.length || f.intake.tabs.length) && (
        <Assessment
          value={f.intake}
          templates={templates?.forms || []}
          change={(intake) => update({ intake })}
        />
      )}
    </View>
  )
  return (
    <Page
      title={person ? 'Edit patient' : 'New patient'}
      footer={
        <>
          <ErrorText error={error} />
          <Button
            title={person ? 'Save changes' : 'Save patient'}
            onPress={submit}
            busy={busy}
            icon={Check}
          />
        </>
      }
    >
      {clinical ? (
        <SwipeTabPager
          label="Patient intake section"
          value={section}
          onChange={setSection}
          gap={16}
          items={[
            ['details', 'Details'],
            ['clinical', 'Clinical'],
          ]}
          renderPage={(sec) => (sec === 'details' ? detailsForm : clinicalForm)}
        />
      ) : (
        detailsForm
      )}
    </Page>
  )
}

export function Answers({ intake }: { intake?: Intake }) {
  if (!intake) return null
  const answered = intake.tabs
    .map((t) => ({
      ...t,
      questions: t.questions.filter(
        (q) => intake.answers[q.id] != null && intake.answers[q.id] !== '',
      ),
    }))
    .filter((t) => t.questions.length)
  if (!answered.length && !intake.summary) return null
  return (
    <View style={{ gap: 6 }}>
      {!!intake.summary && !/^Answer overview/.test(intake.summary) && (
        <T numberOfLines={3}>{profileSummary(intake)}</T>
      )}
      <Fold
        title="Assessment answers"
        detail={String(answered.reduce((n, t) => n + t.questions.length, 0))}
      >
        {!!intake.summary && !/^Answer overview/.test(intake.summary) && (
          <Facts items={[['Summary', intake.summary]]} />
        )}
        {answered.map((t) => (
          <View key={t.id} style={col}>
            <Title small>{t.title}</Title>
            <Facts items={t.questions.map((q) => [q.label, intake.answers[q.id]])} />
          </View>
        ))}
      </Fold>
    </View>
  )
}
export function Background({ person }: { person: Patient }) {
  return (
    <>
      <Fold title="Patient information">
        <Facts
          items={[
            ['Phone number', person.phone],
            ['Age', person.age],
            ...medicalFields.map(([k, n]) => [n, person[k]] as [string, unknown]),
          ]}
        />
      </Fold>
      <Answers intake={person.intake} />
    </>
  )
}
function Recovery({ sessions }: { sessions: Visit[] }) {
  const c = useTheme(),
    nav = useNav()
  const progress = patientProgress(sessions)
  const { scored, baseline, latest, chronological } = progress
  const [first, select] = useState('')
  const before = chronological.find((s) => s.id === first) || chronological[0]
  const after = chronological.at(-1)
  if (!after)
    return (
      <Empty title="No completed visits" detail="Complete a visit to start tracking recovery." />
    )
  return (
    <View style={col}>
      {scored.length > 0 && (
        <View style={{ gap: 9 }}>
          <Title
            right={
              <T weight={2} color={c.brand}>
                {latest.pain_score}/10
              </T>
            }
          >
            Pain over time
          </Title>
          <View style={{ height: 105, flexDirection: 'row', alignItems: 'flex-end', gap: 5 }}>
            {scored.slice(-20).map((s: Visit) => (
              <View style={grow} key={s.id}>
                <Tap
                  label={shortDate(s.session_date) + ', pain ' + s.pain_score}
                  onPress={() => nav.push('Visit', { id: s.id })}
                  style={{ height: 105, justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}
                >
                  <T size={12} weight={1}>
                    {s.pain_score}
                  </T>
                  <View
                    style={{
                      height: 4 + 7 * s.pain_score,
                      width: '100%',
                      maxWidth: 36,
                      borderRadius: 6,
                      backgroundColor:
                        s.id === latest.id ? c.solid : c.dark ? '#42765f' : '#aedbc9',
                    }}
                  />
                </Tap>
              </View>
            ))}
          </View>
          <View style={[row, { justifyContent: 'space-between' }]}>
            <T size={13} muted>
              {shortDate(scored.slice(-20)[0].session_date)}
            </T>
            {latest !== baseline && (
              <T size={13} muted>
                {shortDate(latest.session_date)}
              </T>
            )}
          </View>
        </View>
      )}
      {chronological.length > 1 && (
        <>
          <Title>Compare with latest visit</Title>
          <Picker
            label="Earlier visit"
            value={before.id}
            items={chronological
              .slice(0, -1)
              .map((s) => [s.id, shortDate(s.session_date), s.treatment?.slice(0, 55)])}
            onChange={select}
          />
          <View>
            {comparisons(before, after).map((r) => (
              <Line
                key={r.label + r.unit}
                title={r.label}
                sub={r.goal != null ? 'Goal ' + r.goal + ' ' + r.unit : undefined}
                trailing={
                  <T weight={2}>
                    {r.values
                      .map((v: number | null) => (v == null ? 'N/A' : v + ' ' + r.unit))
                      .join('  →  ')}
                  </T>
                }
              />
            ))}
          </View>
        </>
      )}
      <Title>Visit assessments</Title>
      {sessions.map((s, i) => (
        <Fold
          initial={i === 0}
          key={s.id}
          title={shortDate(s.session_date)}
          detail={s.pain_score != null ? 'Pain ' + s.pain_score + '/10' : ''}
        >
          <Facts
            items={[
              ['Response', s.progress],
              ['Assessment', s.assessment],
              ['Pain management', s.pain_management],
              ['Next session', s.plan],
              ['Measurements and findings', observationText(s.observations)],
            ]}
          />
          <Button title="View visit" kind="soft" onPress={() => nav.push('Visit', { id: s.id })} />
        </Fold>
      ))}
    </View>
  )
}
export function PatientScreen({ route, navigation }: Props<'Patient'>) {
  const { id } = route.params,
    { member, rights, zone, team } = useSpace(),
    c = useTheme()
  const q = useChart(id),
    ledger = useRead(rights.payments ? '/payments?patient_id=' + id : null)
  const [tab, select] = useState('history')
  const { save, busy, error } = useSave()
  const p = q.data?.patients[0]
  const refresh = useRefresh(q, ...(rights.payments ? [ledger] : []))
  if (!p || q.error)
    return (
      <Page title="Patient record">
        {q.error ? (
          <ErrorText error={q.error} retry={q.refetch} />
        ) : q.data ? (
          <Empty title="Patient unavailable" />
        ) : (
          <Loading />
        )}
      </Page>
    )
  const medical = isClinician(p, member)
  const sessions = q.data!.sessions
  const completed = sessions.filter((s) => s.status === 'complete')
  const last = completed[0]
  const admin = rights.admin || (rights.remove && p.practitioner === member.id)
  const upcoming = q.data?.upcoming
  const charges = ledger.data?.charges || []
  const balance = paymentSummary(charges.filter((a: Row) => a.payment_received === false))
  const unknown = paymentSummary(charges.filter((a: Row) => a.payment_received == null))
  const debt = join(
    balance.pendingTotal ? usd(balance.pendingTotal) + ' outstanding' : '',
    unknown.pendingTotal ? usd(unknown.pendingTotal) + ' to confirm' : '',
    ledger.data?.unpriced?.length ? ledger.data.unpriced.length + ' unpriced' : '',
  )
  function erase() {
    confirm(
      'Delete this patient?',
      'This permanently removes the patient and their clinical history. Consider archiving instead.',
      'Delete patient',
      () =>
        void save('/patients/' + id, { version: p!.version }, 'DELETE', () =>
          navigation.popToTop(),
        ),
      true,
    )
  }
  return (
    <Page
      title="Patient record"
      refresh={refresh}
      right={
        <IconButton
          label="Edit patient"
          icon={Pencil}
          plain
          onPress={() => navigation.push('Intake', { id })}
        />
      }
    >
      <View style={row}>
        <Avatar name={p.name} size={58} />
        <View style={[grow, { gap: 3 }]}>
          <T weight={2} size={25}>
            {p.name}
          </T>
          <T muted size={14}>
            {join(
              p.archived ? 'Archived' : '',
              p.age != null ? p.age + ' years' : '',
              team.find((t) => t.id === p.practitioner)?.name,
            )}
          </T>
        </View>
      </View>
      {medical && !!p.condition && (
        <T weight={2} size={21}>
          {p.condition}
        </T>
      )}
      {medical && !!p.pain_management && (
        <Facts items={[['Pain management plan', p.pain_management]]} />
      )}
      <View style={[row, { gap: 8 }]}>
        {!p.archived && (
          <View style={grow}>
            <Button
              title="Appointment"
              icon={CalendarPlus}
              kind="soft"
              onPress={() => navigation.push('Appointment', { patient: id })}
            />
          </View>
        )}
        {!!p.phone && (
          <IconButton
            icon={Phone}
            label="Call patient"
            onPress={() =>
              void Linking.openURL('tel:' + p.phone.replace(/[^+0-9]/g, '')).catch(() =>
                noticeAlert('Calling unavailable'),
              )
            }
          />
        )}
        <IconButton
          icon={MessageSquare}
          label="Messages"
          onPress={() => navigation.push('Conversation', { id })}
        />
      </View>
      {medical && !!last?.plan && (
        <Notice>
          <T weight={2} color={c.brand} size={15}>
            Next session reminder
          </T>
          <T>{last.plan}</T>
        </Notice>
      )}
      {rights.payments && <ErrorText error={ledger.error} retry={ledger.refetch} />}
      {!!debt && (
        <Line
          icon={Wallet}
          title={debt}
          sub="Review payments"
          onPress={() => navigation.push('Payments', { patient: id })}
        />
      )}
      {upcoming && (
        <Line
          title="Next appointment"
          sub={when(upcoming.starts_at, zone)}
          icon={CalendarDays}
          onPress={() => navigation.push('Appointment', { id: upcoming.id })}
        />
      )}
      {medical ? (
        <>
          <View>
            <Background person={p} />
          </View>
          <SwipeTabPager
            items={options({ history: 'Session history', progress: 'Assessment & pain' })}
            value={tab}
            onChange={select}
            renderPage={(pageKey) =>
              pageKey === 'history' ? (
                <View>
                  {!p.archived && (
                    <Button
                      title="Record visit"
                      icon={FilePenLine}
                      onPress={() => navigation.push('Note', { patient: id })}
                    />
                  )}
                  {sessions.map((s) => (
                    <Line
                      key={s.id}
                      title={join(shortDate(s.session_date), s.status === 'draft' ? 'Draft' : '')}
                      sub={join(
                        s.pain_score != null ? 'Pain ' + s.pain_score + '/10' : '',
                        s.treatment?.slice(0, 90),
                      )}
                      onPress={() => navigation.push('Visit', { id: s.id })}
                    />
                  ))}
                  {!sessions.length && (
                    <Empty
                      title="No visits yet"
                      detail="Visit notes will appear here in date order."
                    />
                  )}
                </View>
              ) : (
                <Recovery sessions={completed} />
              )
            }
          />
        </>
      ) : (
        <Facts
          items={[
            ['Phone number', p.phone],
            ['WhatsApp consent', p.contact_allowed],
          ]}
        />
      )}
      <Fold title="Record actions">
        {medical && (
          <Line
            title="Clinical edit history"
            icon={HistoryIcon}
            onPress={() => navigation.push('History', { type: 'patients', id })}
          />
        )}
        {rights.payments && !debt && (
          <Line
            title="Payment history"
            icon={Wallet}
            onPress={() => navigation.push('Payments', { patient: id })}
          />
        )}
        {admin && (
          <Line
            title={p.archived ? 'Restore patient' : 'Archive patient'}
            disabled={busy}
            icon={Archive}
            onPress={() =>
              confirm(
                p.archived ? 'Restore patient?' : 'Archive patient?',
                'Clinical history is retained.',
                p.archived ? 'Restore' : 'Archive',
                () =>
                  void save(
                    '/patients/' + id,
                    { version: p.version, archived: !p.archived },
                    'PATCH',
                  ),
              )
            }
          />
        )}
        {rights.remove && p.practitioner === member.id && (
          <Line title="Delete patient" disabled={busy} danger icon={Trash2} onPress={erase} />
        )}
        <ErrorText error={error} />
      </Fold>
    </Page>
  )
}
export function History({ route }: Props<'History'>) {
  const { type, id } = route.params,
    { zone, team } = useSpace()
  const q = useRead<Row[]>('/' + type + '/' + id + '/history')
  return (
    <Page title="Edit history" refresh={useRefresh(q)}>
      {q.error ? (
        <ErrorText error={q.error} retry={q.refetch} />
      ) : !q.data ? (
        <Loading />
      ) : !q.data.length ? (
        <Empty title="No previous versions" />
      ) : (
        q.data.map((h, i) => {
          const v = h.content || h
          return (
            <Fold
              key={i}
              title={when(h.replaced_at, zone)}
              detail={team.find((t) => t.id === (h.replaced_by || h.actor))?.name}
            >
              {type === 'patients' ? (
                <>
                  <Facts items={medicalFields.map(([k, n]) => [n, v[k]])} />
                  <Answers intake={v.intake} />
                </>
              ) : type === 'visits' ? (
                <>
                  <Facts
                    items={[
                      ['Visit date', v.session_date],
                      ['Status', v.status],
                      ['Pain score', v.pain_score],
                      ...noteFields.map(([k, n]) => [n, v[k]] as [string, unknown]),
                      ['Findings', observationText(v.observations)],
                      ['Follow-up', v.follow_up],
                    ]}
                  />
                  {v.program?.items?.map((item: Row, j: number) => (
                    <Facts key={j} items={[[item.name, join(dose(item as any), item.cue)]]} />
                  ))}
                </>
              ) : (
                <Facts
                  items={[
                    ['Total', usd(v.amount_cents)],
                    ['Payment', paymentLabel(v)],
                    ['Collected', usd(v.collected_cents || 0)],
                    ['Date', v.paid_at],
                    ['Method', v.method],
                  ]}
                />
              )}
            </Fold>
          )
        })
      )}
    </Page>
  )
}
