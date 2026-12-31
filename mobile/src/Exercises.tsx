import React, { useState, useMemo, useDeferredValue, useEffect } from 'react'
import { Figure } from './Figure'
import { exerciseRegions } from '../../src/lib/exercise-regions.js'
import Svg, { Circle } from 'react-native-svg'
import { useWindowDimensions, FlatList, View, Linking, Share, Platform } from 'react-native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { Image } from 'expo-image'
import { printSheet } from './printing'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Dumbbell,
  Play,
  ArrowUp,
  ArrowDown,
  Check,
  Plus,
  Trash2,
  Printer,
  Share2,
  SquareArrowOutUpRight,
  Bookmark,
  Link2Off,
} from 'lucide-react-native'
import { lookupExercises } from '../../src/lib/movements.js'
import { videoFor } from '../../src/lib/library-videos.js'
import { watchLink, dose, drafted, parseExercise, videoCode } from '../../src/lib/prescriptions.js'
import { programGrant } from '../../src/lib/handout-link.js'
import {
  Page,
  Button,
  IconButton,
  T,
  Title,
  Tap,
  Line,
  Chips,
  Notice,
  Empty,
  ErrorText,
  Loading,
  Field,
  Finder,
  Toggle,
  Fold,
  Facts,
  Hairline,
} from './ui'
import { confirm, grow, row, col, noticeAlert } from './controls'
import { useSpace, useRead, useSave, useGuard } from './data'
import { join, shortDate, when } from './logic'
import { origin } from './auth'
import { useTheme } from './palette'
import type { Props, Row, Exercise, Program, Records } from './types'

function Demonstration({ entry, code }: { entry: Row; code?: string }) {
  const c = useTheme()
  const video = videoFor(entry.reference || entry.id)
  const id = code === undefined ? video?.id : code
  const link = watchLink(id)
  const [failure, fail] = useState<string>()
  const failed = failure === id
  if (!link) return null
  const original = !!video && id === video.id
  return (
    <View style={{ gap: 8 }}>
      <Tap
        label="Watch demonstration on YouTube"
        onPress={() =>
          void Linking.openURL(link).catch(() => noticeAlert('Could not open YouTube'))
        }
        style={{
          width: '100%',
          aspectRatio: 16 / 9,
          justifyContent: 'center',
          alignItems: 'center',
          borderRadius: 15,
          overflow: 'hidden',
          backgroundColor: '#162d33',
        }}
      >
        {original && !failed && (
          <Image
            source={{ uri: origin + '/api/exercise-thumbnails/' + id }}
            onError={() => fail(id)}
            cachePolicy="memory"
            transition={c.reduced ? 0 : 140}
            contentFit="cover"
            style={{ position: 'absolute', width: '100%', height: '100%' }}
          />
        )}
        <View
          style={{
            backgroundColor: '#181818c9',
            width: 61,
            height: 43,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Play color="#fff" fill="#fff" size={22} />
        </View>
        {(failed || !original) && (
          <T color="white" style={{ marginTop: 10 }}>
            Watch on YouTube
          </T>
        )}
      </Tap>
      <View style={row}>
        <T style={grow} size={14} muted>
          {original ? video.channel : 'YouTube'}
        </T>
        <SquareArrowOutUpRight size={15} color={c.muted} />
      </View>
      {original && !!video.note && (
        <T muted size={14}>
          {video.note}
        </T>
      )}
    </View>
  )
}
export function Library() {
  return <Browse />
}
type BrowseProps = { group?: { label: string; entries: Row[] }; pick?: (entry: Row) => void }
const LibraryStack = createNativeStackNavigator<{
  Regions: undefined
  Exercises: { area: string }
  Preview: { entry: Row }
}>()
export function Browse(props: BrowseProps) {
  const c = useTheme()
  return (
    <LibraryStack.Navigator
      screenOptions={{
        gestureEnabled: true,
        animation: c.reduced ? 'none' : Platform.OS === 'android' ? 'slide_from_right' : 'default',
        contentStyle: { backgroundColor: c.paper },
        headerShown: false,
      }}
    >
      <LibraryStack.Screen name="Regions">
        {({ navigation }) => (
          <Directory
            {...props}
            area=""
            set={(area) => navigation.push('Exercises', { area })}
            see={(entry) => navigation.push('Preview', { entry })}
          />
        )}
      </LibraryStack.Screen>
      <LibraryStack.Screen name="Exercises">
        {({ navigation, route }) => (
          <Directory
            {...props}
            area={route.params.area}
            set={(area) => navigation.setParams({ area })}
            see={(entry) => navigation.push('Preview', { entry })}
          />
        )}
      </LibraryStack.Screen>
      <LibraryStack.Screen name="Preview">
        {({
          route: {
            params: { entry },
          },
        }) => (
          <Page title="Exercise" subtitle={entry.area}>
            <T size={25} weight={2}>
              {entry.name}
            </T>
            <T muted>{entry.focus}</T>
            <Demonstration entry={entry} />
            <Title>Instructions</Title>
            <T>{entry.cue}</T>
          </Page>
        )}
      </LibraryStack.Screen>
    </LibraryStack.Navigator>
  )
}
function Directory({
  group,
  pick,
  area,
  set,
  see,
}: BrowseProps & { area: string; set: (n: string) => void; see: (e: Row) => void }) {
  const c = useTheme(),
    insets = useSafeAreaInsets()
  const [search, type] = useState('')
  const term = useDeferredValue(search)
  const entries = useMemo(() => {
    const found = lookupExercises(term, area)
    return group ? found.filter((e) => group.entries.some((a) => a.id === e.id)) : found
  }, [area, term, group])
  const { width, fontScale } = useWindowDimensions()
  const columns = width / fontScale < 310 ? 1 : width >= 650 ? 3 : 2
  const byRegion = !area && !term && !group
  const [focus, filter] = useState('')
  const focuses = useMemo(() => [...new Set(entries.map((e) => e.focus))], [entries])
  const activeFocus = area && !term && focuses.includes(focus) ? focus : ''
  return (
    <Page
      title={group?.label || area || 'Exercise library'}
      subtitle={entries.length + ' exercises'}
      scroll={false}
      right={
        pick ? <IconButton icon={Plus} label="Custom exercise" onPress={() => pick({})} /> : null
      }
    >
      <View style={{ margin: 18 }}>
        <Finder value={search} onChange={type} placeholder="Search exercise or muscle" />
      </View>
      {byRegion ? (
        <FlatList
          key={'grid' + columns}
          data={exerciseRegions}
          numColumns={columns}
          keyExtractor={(e) => e.name}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 28 }}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <View style={{ width: (100 / columns + '%') as `${number}%`, padding: 5 }}>
              <Tap
                label={item.name + ', ' + item.count + ' exercises'}
                onPress={() => set(item.name)}
                style={{
                  backgroundColor: c.wash,
                  borderRadius: 16,
                  paddingBottom: 13,
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{ height: 88, alignItems: 'center', overflow: 'hidden' }}
                  pointerEvents="none"
                >
                  <Svg height={88} width="100%" viewBox={item.box}>
                    <Figure view={item.view} labels={false} />
                    {item.points.map(([x, y]: number[]) => (
                      <React.Fragment key={x}>
                        <Circle cx={x} cy={y} r={18} fill="#169b78" opacity={0.23} />
                        <Circle cx={x} cy={y} r={9} stroke="#fff" strokeWidth={2} fill="#087361" />
                      </React.Fragment>
                    ))}
                  </Svg>
                </View>
                <View style={{ paddingHorizontal: 12, paddingTop: 11, gap: 2 }}>
                  <T weight={2} size={15}>
                    {item.name}
                  </T>
                  <T size={13} muted>
                    {item.count} exercises
                  </T>
                </View>
              </Tap>
            </View>
          )}
        />
      ) : (
        <FlatList
          key={'exercises' + activeFocus}
          ListHeaderComponent={
            area && !term && focuses.length > 1 ? (
              <View style={{ marginBottom: 14 }}>
                <Chips
                  items={[['', 'All'], ...focuses.map((n) => [n, n] as [string, string])]}
                  value={activeFocus}
                  onChange={filter}
                />
              </View>
            ) : undefined
          }
          data={activeFocus ? entries.filter((e) => e.focus === activeFocus) : entries}
          keyExtractor={(e) => e.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 28 }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Empty title="No matching exercises" detail="Try another region or a shorter name." />
          }
          renderItem={({ item }) => (
            <Line
              title={item.name}
              sub={join(!area && !group && item.area, item.focus)}
              leading={
                <View style={{ backgroundColor: c.wash, padding: 11, borderRadius: 13 }}>
                  <Play size={17} color={c.brand} />
                </View>
              }
              onPress={() => {
                if (pick) pick(item)
                else see(item)
              }}
            />
          )}
        />
      )}
    </Page>
  )
}
export function DoseEditor({ source, save }: { source: Row; save: (v: Exercise) => void }) {
  const [f, set] = useState<Row>(() =>
    drafted({ ...source, video: source.id ? videoFor(source.id)?.id : source.video }),
  )
  const [error, warn] = useState(''),
    [dirty, mark] = useState(false)
  const done = useGuard(dirty)
  const field = (k: string) => ({
    value: String(f[k] ?? ''),
    onChangeText: (v: string) => {
      mark(true)
      set({ ...f, [k]: v })
      warn('')
    },
  })
  function commit() {
    try {
      const parsed = parseExercise(f)
      for (const [key, max] of Object.entries({ sets: 100, reps: 1000, seconds: 86400 })) {
        const n = parsed[key as 'sets' | 'reps' | 'seconds']
        if (n != null && (!Number.isInteger(n) || n < 1 || n > max))
          throw Error('Use a whole number from 1 to ' + max + ' for ' + key + '.')
      }
      done(() => save(parsed as Exercise))
    } catch (e: any) {
      warn(e.message)
    }
  }
  return (
    <Page
      title={source.sets ? 'Edit exercise' : 'Prescribe exercise'}
      footer={
        <>
          <ErrorText error={error} />
          <Button
            title={source.sets ? 'Update exercise' : 'Add to program'}
            onPress={commit}
            icon={Check}
          />
        </>
      }
    >
      {f.reference ? (
        <T size={23} weight={2}>
          {f.name}
        </T>
      ) : (
        <Field label="Exercise name" maxLength={110} {...field('name')} />
      )}
      <Demonstration entry={f} code={videoCode(f.video) || ''} />
      <View style={row}>
        {['sets', 'reps', 'seconds'].map((k) => (
          <View key={k} style={grow}>
            <Field
              label={k[0].toUpperCase() + k.slice(1)}
              keyboardType="number-pad"
              maxLength={5}
              {...field(k)}
            />
          </View>
        ))}
      </View>
      <T muted size={14}>
        Enter repetitions, duration or both. With both, seconds apply to each rep.
      </T>
      <Field label="Frequency" maxLength={150} {...field('frequency')} />
      <Field label="Resistance" maxLength={150} {...field('resistance')} />
      <Field label="Instructions" multi maxLength={1400} {...field('cue')} />
      <Field
        label="YouTube link"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        {...field('video')}
      />
    </Page>
  )
}
export function ProgramEditor({
  program,
  change,
  browse,
  edit,
  previous,
}: {
  program: Program | null
  change: (p: Program | null) => void
  browse: () => void
  edit: (i: number) => void
  previous?: Program
}) {
  const items = program?.items || []
  const [name, set] = useState('')
  const { busy, error, save } = useSave()
  const templates = useRead<Row[]>('/exercise-templates')
  function replace(next: Exercise[]) {
    change(next.length ? { items: next, instructions: program?.instructions || '' } : null)
  }
  function move(i: number, by: number) {
    const next = items.slice()
    next.splice(i + by, 0, ...next.splice(i, 1))
    replace(next)
  }
  function add(list: Exercise[]) {
    if (items.length + list.length > 30) return noticeAlert('Add up to 30 exercises per visit.')
    replace([...items, ...list])
  }
  return (
    <View style={col}>
      {items.map((e, i) => (
        <View key={i + e.name}>
          <Line title={i + 1 + '. ' + e.name} sub={dose(e)} onPress={() => edit(i)} />
          <View style={[row, { justifyContent: 'flex-end' }]}>
            <IconButton
              label="Move up"
              icon={ArrowUp}
              plain
              onPress={() => move(i, -1)}
              disabled={!i}
            />
            <IconButton
              label="Move down"
              icon={ArrowDown}
              plain
              onPress={() => move(i, 1)}
              disabled={i === items.length - 1}
            />
            <IconButton
              label="Remove exercise"
              icon={Trash2}
              plain
              onPress={() =>
                confirm(
                  'Remove exercise?',
                  e.name,
                  'Remove',
                  () => replace(items.filter((_, j) => i !== j)),
                  true,
                )
              }
            />
          </View>
        </View>
      ))}
      <Button
        kind="soft"
        title="Add exercise"
        icon={Dumbbell}
        onPress={browse}
        disabled={items.length >= 30}
      />
      {previous?.items.length && !items.length ? (
        <Button
          title="Reuse previous program"
          kind="text"
          onPress={() =>
            confirm(
              'Reuse the last program?',
              'Review each dose before saving the visit.',
              'Use program',
              () => change(previous),
            )
          }
        />
      ) : null}
      {templates.data?.length ? (
        <Fold title="Clinic exercise templates">
          {templates.data.map((t) => (
            <Fold key={t.id} title={t.title} detail={String(t.items.length)}>
              <Facts items={t.items.map((e: Exercise) => [e.name, dose(e)])} />
              <Button kind="soft" title="Add exercises" onPress={() => add(t.items)} />
              <Button
                kind="danger"
                title="Delete template"
                onPress={() =>
                  confirm(
                    'Delete template?',
                    'Previous visits will keep their programs.',
                    'Delete',
                    () =>
                      void save('/exercise-templates/' + t.id, { version: t.version }, 'DELETE'),
                    true,
                  )
                }
              />
            </Fold>
          ))}
        </Fold>
      ) : null}
      {program && (
        <>
          <Field
            label="Program instructions"
            value={program.instructions}
            onChangeText={(instructions) => change({ ...program, instructions })}
            multi
            maxLength={1400}
          />
          <Fold title="Save as clinic template" icon={Bookmark}>
            <T muted size={14}>
              Review the exercises and remove any patient details. This template is shared with the
              clinic.
            </T>
            <Field label="Template name" maxLength={90} value={name} onChangeText={set} />
            <Button
              kind="soft"
              title="Save template"
              disabled={!name.trim() || busy}
              onPress={() =>
                void save('/exercise-templates', { title: name.trim(), items }, 'POST', () => {
                  set('')
                  noticeAlert('Template saved')
                })
              }
            />
          </Fold>
        </>
      )}
      <ErrorText error={templates.error || error} />
    </View>
  )
}
export function ProgramContent({
  program,
  completion,
}: {
  program: Program
  completion?: (index: number) => React.ReactNode
}) {
  return (
    <View style={col}>
      {!!program.instructions && <Notice>{program.instructions}</Notice>}
      {program.items.map((item, i) => (
        <View key={i} style={{ gap: 10 }}>
          <Title small>{i + 1 + '. ' + item.name}</Title>
          <T weight={1}>{dose(item)}</T>
          <T>{item.cue}</T>
          <Demonstration entry={item} code={item.video || videoFor(item.reference)?.id || ''} />
          {completion?.(i)}
          <Hairline />
        </View>
      ))}
    </View>
  )
}

export function ProgramScreen({ route }: Props<'Program'>) {
  const { id } = route.params
  const { member, zone, rights, practice } = useSpace()
  const q = useRead<Records>('/records?view=visit&visit=' + id)
  const visit = q.data?.sessions.find((v) => v.id === id),
    person = q.data?.patients[0]
  const path = '/visits/' + id + '/sharing'
  const links = useRead(visit?.program ? path : null, 0)
  const { busy, error, warn, save } = useSave()
  const [issued, set] = useState<Row | null>(null),
    [days, choose] = useState('14'),
    [consent, check] = useState(false)
  const program = visit?.program
  const current = links.data?.grant
  const allowed =
    visit &&
    rights.prescribe &&
    member.id === visit.practitioner &&
    visit.status === 'complete' &&
    !person?.archived
  useEffect(() => {
    if (!issued) return
    const timeout = setTimeout(
      () => set(null),
      Math.max(0, Math.min(2147483647, Date.parse(issued.expires_at) - Date.now())),
    )
    return () => clearTimeout(timeout)
  }, [issued])
  const active = issued && (!current || current.id === issued.id)
  async function share() {
    if (
      !issued ||
      Date.parse(issued.expires_at) <= Date.now() ||
      !programGrant(issued.link, origin)
    )
      return warn('The link did not match this clinic address.')
    try {
      await Share.share({ message: issued.link })
    } catch {
      warn('Sharing is unavailable on this phone.')
    }
  }
  function create() {
    if (!visit || !consent || !links.data) return
    const send = () =>
      void save(
        path,
        { version: visit.version, consent, days: Number(days), replace_id: current?.id || null },
        'POST',
        (r) => {
          set(r)
          check(false)
        },
      )
    if (current)
      confirm(
        'Replace the active link?',
        'The old link will stop working immediately.',
        'Replace',
        send,
      )
    else send()
  }
  return (
    <Page
      title="Home exercises"
      subtitle={person?.name}
      right={
        program ? (
          <IconButton
            icon={Printer}
            label="Print exercises"
            onPress={() =>
              void printSheet(practice.name + ' home exercises', [
                ['Instructions', program.instructions],
                ...program.items.map(
                  (e, i) => [i + 1 + '. ' + e.name, dose(e) + '\n' + e.cue] as [string, string],
                ),
              ])
            }
          />
        ) : null
      }
    >
      {!program ? (
        q.error ? (
          <ErrorText error={q.error} retry={q.refetch} />
        ) : q.data ? (
          <Empty title="No program assigned" />
        ) : (
          <Loading />
        )
      ) : (
        <>
          {allowed && links.data && (
            <View style={col}>
              {active ? (
                <Notice>
                  <T weight={2}>Private exercise link</T>
                  <T size={14}>
                    Choose WhatsApp or another app and verify the recipient before sending. This
                    link is shown once.
                  </T>
                  <Button title="Share link" icon={Share2} onPress={share} />
                </Notice>
              ) : null}
              {current && (
                <Line
                  title="Private link active"
                  sub={'Expires ' + when(current.expires_at, zone)}
                  trailing={
                    <IconButton
                      icon={Link2Off}
                      label="Revoke link"
                      onPress={() =>
                        confirm(
                          'Revoke link?',
                          'The patient will lose access to this link.',
                          'Revoke',
                          () => void save(path, { id: current.id }, 'DELETE', () => set(null)),
                          true,
                        )
                      }
                    />
                  }
                />
              )}
              <Fold title={current ? 'Replace private link' : 'Share with patient'} icon={Share2}>
                <T muted>
                  Anyone with the link can see this exercise program and mark exercises done. Check
                  for personal information before sharing.
                </T>
                <Chips
                  items={[7, 14, 30, 60, 90].map((n) => [String(n), n + ' days'])}
                  value={days}
                  onChange={choose}
                />
                <Toggle label="Patient consent confirmed" value={consent} onChange={check} />
                <Button
                  title="Create private link"
                  disabled={!consent || links.isFetching}
                  busy={busy}
                  onPress={create}
                />
              </Fold>
            </View>
          )}
          <ErrorText error={links.error || error} retry={links.error ? links.refetch : undefined} />
          {links.data?.days?.length > 0 && (
            <Fold title="Reported activity">
              {links.data.days.map((d: Row) => (
                <Line
                  key={d.day}
                  title={shortDate(d.day)}
                  sub={d.done.length + ' of ' + program.items.length + ' completed'}
                />
              ))}
            </Fold>
          )}
          <ProgramContent program={program} />
        </>
      )}
    </Page>
  )
}
