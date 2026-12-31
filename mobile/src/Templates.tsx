import React, { useState } from 'react'
import { View, Share } from 'react-native'
import {
  ClipboardList,
  Plus,
  Share2,
  ArrowUp,
  ArrowDown,
  Trash2,
  FilePlus2,
} from 'lucide-react-native'
import { randomUUID } from 'expo-crypto'
import {
  templateFile,
  parseTemplateJson,
  importTabs,
  templateInstructions,
} from '../../src/lib/template-transfer.js'
import {
  Page,
  Line,
  Title,
  T,
  Picker,
  Chips,
  Field,
  Button,
  IconButton,
  Fold,
  ErrorText,
  Empty,
  Loading,
  Toggle,
} from './ui'
import { options, confirm, row, grow, noticeAlert } from './controls'
import { useRead, useDraft, useRefresh, useSave } from './data'
import { join } from './logic'
import type { Props, Question, Tab, Row } from './types'
const answerTypes = {
  boolean: 'Yes or no',
  text: 'Text',
  number: 'Number',
  choice: 'Single choice',
}
function blank(): Question {
  return { id: randomUUID(), label: '', type: 'boolean', options: [], required: false }
}
function reorder<T>(array: T[], index: number, by: number) {
  const copy = [...array]
  copy.splice(index + by, 0, ...copy.splice(index, 1))
  return copy
}
export function Assessments({ navigation }: Props<'Assessments'>) {
  const q = useRead<{ forms: Row[] }>('/forms'),
    refresh = useRefresh(q)
  return (
    <Page
      title="Assessments"
      subtitle="Clinic templates"
      refresh={refresh}
      right={
        <IconButton
          label="New template"
          primary
          icon={Plus}
          onPress={() => navigation.push('Template', {})}
        />
      }
    >
      <T muted>
        Publish a draft to make it available on new patient forms. Saved assessments keep their
        original questions.
      </T>
      <ErrorText error={q.error} retry={q.refetch} />
      {q.data ? (
        q.data.forms.length ? (
          <View>
            {q.data.forms.map((f) => (
              <Line
                key={f.id}
                icon={ClipboardList}
                title={f.name}
                sub={join(
                  f.preferred && 'Default',
                  f.published ? 'Published v' + f.published : 'Draft',
                  f.published && f.revision > f.published ? 'Draft changes' : '',
                  f.tabs.length + ' sections',
                )}
                onPress={() => navigation.push('Template', { id: f.id })}
              />
            ))}
          </View>
        ) : (
          <Empty
            icon={FilePlus2}
            title="Create your first assessment"
            detail="Add sections for the questions you ask regularly."
          >
            <Button
              title="New template"
              kind="soft"
              onPress={() => navigation.push('Template', {})}
            />
          </Empty>
        )
      ) : (
        !q.error && <Loading />
      )}
    </Page>
  )
}
export function Template({ route }: Props<'Template'>) {
  const { id } = route.params,
    q = useRead<{ forms: Row[]; source: boolean }>('/forms')
  const existing = q.data?.forms.find((f) => f.id === id)
  if (!q.data || (id && !existing))
    return (
      <Page title="Template">
        <ErrorText
          error={q.error || (q.data && 'This template is unavailable.')}
          retry={q.refetch}
        />
        {!q.error && !q.data && <Loading />}
      </Page>
    )
  return <Editor item={existing} allowSource={q.data.source} />
}
function Transfer({
  tabs,
  apply,
  allowSource,
}: {
  tabs: Tab[]
  apply: (v: Tab[]) => void
  allowSource: boolean
}) {
  const [raw, set] = useState(''),
    [mode, pick] = useState('append')
  const { error, save, warn, busy } = useSave(),
    [loading, load] = useState(false)
  const src = useRead<{ tabs: Tab[] }>(allowSource && loading ? '/forms/source' : null)
  function stage(t: Tab[]) {
    try {
      const final = importTabs(tabs, t, mode, randomUUID as typeof crypto.randomUUID)
      if (JSON.stringify(tabs) === JSON.stringify(final))
        throw Error('All these questions are already in the draft.')
      const n = final.reduce((s: number, x: Tab) => s + x.questions.length, 0)
      confirm(
        mode === 'append' ? 'Merge into the draft?' : 'Replace this draft?',
        final.length +
          ' sections and ' +
          n +
          ' questions after import. Existing patient answers stay unchanged. Review before publishing.',
        'Apply to draft',
        () => {
          apply(final)
          set('')
          load(false)
        },
        mode === 'replace',
      )
    } catch (e: any) {
      warn(e.message)
    }
  }
  function check() {
    try {
      void save('/intake-template/preview', parseTemplateJson(raw), 'POST', (data) =>
        stage(data.tabs),
      )
    } catch (e: any) {
      warn(e.message)
    }
  }
  function share(instructions: boolean) {
    const message = instructions
      ? templateInstructions(tabs)
      : JSON.stringify(templateFile(tabs), null, 2)
    confirm(
      instructions ? 'Share instructions?' : 'Share empty questionnaire?',
      'This shares question text only. Check that it contains no patient details.',
      'Continue',
      () => void Share.share({ message }).catch(() => noticeAlert('Could not open sharing')),
    )
  }
  return (
    <Fold title="Import and share">
      <T muted size={15}>
        Share the formatting instructions with your chosen writing tool, then paste its response
        here. Use blank questions only.
      </T>
      <Button title="Share instructions" kind="soft" icon={Share2} onPress={() => share(true)} />
      {!!tabs.length && (
        <Button title="Share blank template" kind="text" onPress={() => share(false)} />
      )}
      <Picker
        items={[
          ['append', 'Merge and skip duplicates'],
          ['replace', 'Replace draft'],
        ]}
        value={mode}
        onChange={pick}
        label="Import mode"
      />
      <Field
        label="Paste template"
        value={raw}
        onChangeText={set}
        multi
        autoCapitalize="none"
        autoCorrect={false}
      />
      <ErrorText error={error || src.error} />
      <Button
        title="Review import"
        disabled={!raw.trim()}
        busy={busy}
        kind="soft"
        onPress={check}
      />
      {allowSource && (
        <Button
          title={src.data ? 'Review original template' : 'Load original template'}
          busy={src.isFetching}
          kind="text"
          onPress={() => (src.data ? stage(src.data.tabs) : load(true))}
        />
      )}
    </Fold>
  )
}
function Editor({ item, allowSource }: { item?: Row; allowSource: boolean }) {
  const {
    form: f,
    update,
    field,
    done,
    busy,
    save,
    warn,
    error,
    dirty,
  } = useDraft<{ name: string; tabs: Tab[]; revision?: number }>(() => ({
    name: item?.name || '',
    revision: item?.revision,
    tabs: item?.tabs || [],
  }))
  const [selected, choose] = useState(''),
    [preferred, make] = useState(!!item?.preferred),
    [last, remember] = useState<Row | null>(null)
  const tabs = f.tabs,
    tab = tabs.find((t) => t.id === selected) || tabs[0],
    i = tabs.indexOf(tab)
  function add() {
    const t = { id: randomUUID(), title: '', questions: [] }
    update({ tabs: [...tabs, t] })
    choose(t.id)
  }
  function patch(change: Partial<Tab>) {
    update({ tabs: tabs.map((t) => (t.id === tab.id ? { ...tab, ...change } : t)) })
  }
  function question(index: number, v: Partial<Question>) {
    patch({ questions: tab.questions.map((q, j) => (j === index ? { ...q, ...v } : q)) })
  }
  function publish(form: Row) {
    void save(
      '/forms/' + form.id + '/publish',
      { revision: form.revision, preferred },
      'POST',
      () => done(),
    )
  }
  function submit(live: boolean) {
    if (!f.name.trim()) return warn('Name the template.')
    if (live && !tabs.some((t) => t.questions.some((q) => !q.disabled)))
      return warn('Add at least one active question.')
    const sections = new Set<string>()
    for (const t of tabs) {
      const key = t.title.trim().toLowerCase()
      if (!key || sections.has(key)) {
        choose(t.id)
        return warn('Use a distinct name for each section.')
      }
      sections.add(key)
      const labels = new Set<string>()
      for (const q of t.questions) {
        const label = q.label.trim().toLowerCase()
        if (!label || labels.has(label)) {
          choose(t.id)
          return warn('Check for missing or repeated questions in ' + t.title + '.')
        }
        labels.add(label)
        if (
          q.type === 'choice' &&
          (q.options.length < 2 ||
            q.options.some((v) => !v.trim()) ||
            new Set(q.options.map((v) => v.trim().toLowerCase())).size !== q.options.length)
        ) {
          choose(t.id)
          return warn('Add at least two different choices for “' + q.label + '”.')
        }
      }
    }
    const current = last || item
    if (live && current && !dirty) return publish(current)
    const data = { name: f.name, tabs, ...(current ? { revision: current.revision } : {}) }
    void save(current ? '/forms/' + current.id : '/forms', data, current ? 'PUT' : 'POST', (v) => {
      if (!live) return done()
      remember(v)
      setTimeout(() => publish(v), 0)
    })
  }
  return (
    <Page
      title={item ? 'Edit template' : 'New template'}
      subtitle={item?.published ? 'Published version ' + item.published : 'Draft'}
      footer={
        <>
          <ErrorText error={error} />
          <View style={row}>
            <View style={grow}>
              <Button
                kind="soft"
                disabled={busy}
                title="Save draft"
                onPress={() => submit(false)}
              />
            </View>
            <View style={grow}>
              <Button
                busy={busy}
                title="Publish"
                onPress={() =>
                  confirm(
                    'Publish this assessment?',
                    'Staff will see the updated questions when choosing this template.',
                    'Publish',
                    () => submit(true),
                  )
                }
              />
            </View>
          </View>
        </>
      }
    >
      <Field label="Template name" maxLength={100} {...field('name')} />
      <Transfer
        tabs={tabs}
        allowSource={allowSource}
        apply={(v) => {
          update({ tabs: v })
          choose('')
        }}
      />
      <Title
        small
        right={
          <IconButton
            plain
            icon={Plus}
            label="Add section"
            disabled={tabs.length >= 10}
            onPress={add}
          />
        }
      >
        Sections
      </Title>
      {!tab ? (
        <Button title="Add section" icon={Plus} kind="soft" onPress={add} />
      ) : (
        <>
          <Chips
            value={tab.id}
            items={tabs.map((t, j) => [t.id, t.title || 'Section ' + (j + 1)])}
            onChange={choose}
          />
          <Field
            label="Section name"
            value={tab.title}
            onChangeText={(title) => patch({ title })}
            maxLength={80}
          />
          <View style={row}>
            <T style={grow} weight={2}>
              {tab.questions.length} questions
            </T>
            {tabs.length > 1 && (
              <>
                <IconButton
                  icon={ArrowUp}
                  label="Move section earlier"
                  disabled={i < 1}
                  onPress={() => {
                    choose(tab.id)
                    update({ tabs: reorder(tabs, i, -1) })
                  }}
                />
                <IconButton
                  icon={ArrowDown}
                  label="Move section later"
                  disabled={i >= tabs.length - 1}
                  onPress={() => {
                    choose(tab.id)
                    update({ tabs: reorder(tabs, i, 1) })
                  }}
                />
              </>
            )}
            <IconButton
              plain
              icon={Trash2}
              label="Delete section"
              onPress={() =>
                confirm(
                  'Delete this section?',
                  'Its questions will be removed from this draft.',
                  'Delete',
                  () => {
                    update({ tabs: tabs.filter((t) => t !== tab) })
                    choose('')
                  },
                  true,
                )
              }
            />
          </View>
          {tab.questions.map((q, j) => (
            <Fold
              key={q.id}
              initial={!q.label}
              title={q.label || 'New question'}
              detail={q.disabled ? 'Hidden' : undefined}
            >
              <Field
                label="Question"
                value={q.label}
                maxLength={240}
                onChangeText={(label) => question(j, { label })}
              />
              <Picker
                label="Answer"
                items={options(answerTypes)}
                value={q.type}
                onChange={(v) =>
                  question(j, {
                    type: v as Question['type'],
                    options: v === 'choice' ? ['', ''] : [],
                  })
                }
              />
              {q.type === 'choice' && (
                <>
                  {q.options.map((option, k) => (
                    <View key={k} style={row}>
                      <View style={grow}>
                        <Field
                          placeholder={'Choice ' + (k + 1)}
                          value={option}
                          maxLength={100}
                          onChangeText={(v) =>
                            question(j, { options: q.options.map((o, h) => (k === h ? v : o)) })
                          }
                        />
                      </View>
                      <IconButton
                        icon={Trash2}
                        label="Remove choice"
                        disabled={q.options.length <= 2}
                        onPress={() =>
                          question(j, { options: q.options.filter((_, h) => h !== k) })
                        }
                      />
                    </View>
                  ))}
                  {q.options.length < 12 && (
                    <Button
                      small
                      title="Add choice"
                      kind="soft"
                      onPress={() => question(j, { options: [...q.options, ''] })}
                    />
                  )}
                </>
              )}
              <Toggle
                label="Required"
                value={q.required}
                onChange={(required) => question(j, { required })}
              />
              <Toggle
                label="Show when published"
                value={!q.disabled}
                onChange={(v) => question(j, { disabled: !v })}
              />
              <View style={row}>
                <IconButton
                  icon={ArrowUp}
                  label="Move question earlier"
                  disabled={j === 0}
                  onPress={() => patch({ questions: reorder(tab.questions, j, -1) })}
                />
                <IconButton
                  icon={ArrowDown}
                  label="Move question later"
                  disabled={j === tab.questions.length - 1}
                  onPress={() => patch({ questions: reorder(tab.questions, j, 1) })}
                />
                <View style={grow} />
                <IconButton
                  icon={Trash2}
                  label="Remove question"
                  onPress={() =>
                    confirm(
                      'Remove this question?',
                      q.label,
                      'Remove',
                      () => patch({ questions: tab.questions.filter((_, h) => h !== j) }),
                      true,
                    )
                  }
                />
              </View>
            </Fold>
          ))}
          <Button
            title="Add question"
            kind="soft"
            icon={Plus}
            onPress={() => patch({ questions: [...tab.questions, blank()] })}
          />
        </>
      )}
      <Toggle
        label="Default for new patients"
        disabled={!!item?.preferred}
        value={preferred}
        onChange={make}
        detail="Applies when published."
      />
    </Page>
  )
}
