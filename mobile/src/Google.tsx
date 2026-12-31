import React, { useEffect, useState } from 'react'
import { AppState, View } from 'react-native'
import { CalendarPlus, RefreshCw, CalendarCheck2 } from 'lucide-react-native'
import * as Browser from 'expo-web-browser'
import { origin } from './auth'
import { useNav, useRead, useSpace, useSave, useRefresh } from './data'
import {
  Page,
  T,
  Button,
  Line,
  Title,
  Picker,
  Toggle,
  Empty,
  Notice,
  ErrorText,
  Loading,
  Fold,
} from './ui'
import { confirm, col, noticeAlert } from './controls'
import { safeWebLink, when, isClinician, join, shortDate } from './logic'
import type { Row, Patient, Booking } from './types'

export function Google() {
  const q = useRead('/google'),
    { busy, save, error, warn } = useSave()
  const [write, set] = useState(false)
  const refresh = useRefresh(q)
  const data = q.data
  const refreshConnection = q.refetch
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshConnection()
    })
    return () => sub.remove()
  }, [refreshConnection])
  async function connect() {
    const result = await save('/google/connect', { write, native: true })
    if (!result) return
    try {
      const link = safeWebLink(result.url, origin)
      if (new URL(link).pathname !== '/api/calendar/start') throw Error()
      await Browser.openBrowserAsync(link)
      void q.refetch()
    } catch {
      warn('Could not open Google Calendar. Please try again.')
    }
  }
  return (
    <Page title="Google Calendar" refresh={refresh}>
      <ErrorText error={q.error || error} retry={q.error ? q.refetch : undefined} />
      {!data && !q.error ? (
        <Loading />
      ) : data?.configured ? (
        <>
          <Title>Connected accounts</Title>
          {data.accounts.map((a: Row) => (
            <View key={a.id} style={col}>
              <T weight={2}>{a.principal}</T>
              {data.calendars
                .filter((x: Row) => x.account_id === a.id)
                .map((x: Row) => (
                  <Toggle
                    key={x.id}
                    label={x.name}
                    detail={x.writable ? 'Can sync' : 'Read only'}
                    value={x.visible}
                    disabled={busy}
                    onChange={(visible) =>
                      void save('/google/calendars/' + x.id, { visible }, 'PUT')
                    }
                  />
                ))}
              <Button
                kind="soft"
                icon={RefreshCw}
                title="Refresh calendars"
                disabled={busy}
                onPress={() => void save('/google/accounts/' + a.id + '/refresh', {})}
              />
              <Button
                kind="danger"
                title="Disconnect"
                disabled={busy}
                onPress={() =>
                  confirm(
                    'Disconnect Google Calendar?',
                    'Both calendars keep their existing events. Future changes will stop syncing.',
                    'Disconnect',
                    () =>
                      void save('/google/accounts/' + a.id, undefined, 'DELETE', (result) => {
                        if (!result.revoked)
                          noticeAlert(
                            'Removed from Kinefold',
                            'Revoke the remaining connection on your Google account.',
                          )
                      }),
                    true,
                  )
                }
              />
            </View>
          ))}
          {!data.accounts.length && (
            <T muted>Show the calendars you select alongside clinic bookings.</T>
          )}
          <Toggle
            label="Allow two-way sync"
            value={write}
            onChange={set}
            detail="Choose which appointments to link. Only appointment times are sent to Google."
          />
          <Button
            title={data.accounts.length ? 'Connect another account' : 'Connect Google Calendar'}
            busy={busy}
            onPress={connect}
            icon={CalendarPlus}
          />
        </>
      ) : data ? (
        <Empty
          icon={CalendarCheck2}
          title="Calendar connection unavailable"
          detail="Your administrator needs to enable Google Calendar for this clinic."
        />
      ) : null}
    </Page>
  )
}
export function GoogleLink({ booking }: { booking: Booking }) {
  const { member, zone } = useSpace()
  const g = useRead('/google')
  const [calendar, pick] = useState('')
  const { busy, save, error } = useSave()
  const binding = g.data?.bindings.find((x: Row) => x.appointment_id === booking.id)
  const path = binding ? '/google/sync/' + binding.id : ''
  const [review, compare] = useState(false)
  const details = useRead(path && review ? path : null)
  if (!g.data?.configured || booking.practitioner !== member.id) return null
  const choices = g.data.calendars.filter((x: Row) => x.writable && x.visible)
  if (!binding && !choices.length) return null
  return (
    <Fold title="Google Calendar" detail={binding?.status}>
      {binding ? (
        <>
          <T muted>{binding.issue || 'This appointment’s time syncs with Google Calendar.'}</T>
          <Button
            title="Sync now"
            disabled={busy}
            kind="soft"
            onPress={() => void save(path, {})}
          />
          <Button title="Compare times" kind="text" onPress={() => compare(!review)} />
          {review &&
            details.data &&
            ['clinic', 'google'].map((direction) => {
              const pair = details.data[direction]
              return (
                <View key={direction} style={col}>
                  <T weight={2}>{direction === 'clinic' ? 'Clinic' : 'Google'}</T>
                  <T>
                    {pair
                      ? when(pair[0], zone) + ' to ' + when(pair[1], zone)
                      : 'Event unavailable'}
                  </T>
                  {details.data.editable && binding.status === 'review' && pair && (
                    <Button
                      title="Use this time"
                      kind="soft"
                      disabled={busy}
                      onPress={() =>
                        confirm(
                          'Use this time for both calendars?',
                          when(pair[0], zone),
                          'Update both',
                          () =>
                            void save(
                              path,
                              {
                                choice: {
                                  direction,
                                  version: details.data.version,
                                  etag: details.data.etag,
                                },
                              },
                              'POST',
                              () => compare(false),
                            ),
                        )
                      }
                    />
                  )}
                </View>
              )
            })}
          <Button
            title="Stop syncing"
            kind="danger"
            onPress={() =>
              confirm(
                'Stop syncing changes?',
                'Both events will remain in place.',
                'Stop sync',
                () => void save(path, undefined, 'DELETE'),
                true,
              )
            }
          />
        </>
      ) : (
        <>
          <Picker
            label="Sync to calendar"
            items={choices.map((x: Row) => [
              x.id,
              join(x.name, g.data.accounts.find((a: Row) => a.id === x.account_id)?.principal),
            ])}
            value={calendar}
            onChange={pick}
          />
          <T muted>
            Creates a private event called “Appointment”. Moving it changes both calendars.
            Cancelling here removes that Google event.
          </T>
          <Button
            title="Start two-way sync"
            disabled={!calendar || busy}
            onPress={() => void save('/google/sync', { appointment: booking.id, calendar })}
          />
        </>
      )}
      <ErrorText error={error || details.error} />
    </Fold>
  )
}
function GoogleEvent({ event, people }: { event: Row; people: Map<string, Patient> }) {
  const { member, zone } = useSpace(),
    nav = useNav()
  const { save, busy, error } = useSave()
  const [preview, see] = useState<Row | null>(null),
    [sync, set] = useState(false)
  const [patient, pick] = useState(event.patient_id || '')
  const key = { calendar: event.calendar, event: event.event_id }
  function commit(action: string, id: string | null) {
    if (!preview) return
    void save(
      '/google/event',
      { ...key, action, expected: event.title, etag: preview.etag, patient_id: id },
      'POST',
      (data) => {
        see(null)
        pick(id || '')
        if (data.id) nav.push('Appointment', { id: data.id })
      },
    )
  }
  const person = people.get(event.patient_id)
  return (
    <Fold title={event.title} detail={event.allDay ? 'All day' : undefined}>
      <T>{event.allDay ? shortDate(event.start) : when(event.start, zone)}</T>
      {person && (
        <Line title={person.name} onPress={() => nav.push('Patient', { id: person.id })} />
      )}
      {preview ? (
        <>
          <Picker
            label="Link to patient"
            items={Array.from(people.values())
              .filter((p) => isClinician(p, member) && !p.archived)
              .map((p) => [p.id, p.name, p.phone])}
            value={patient}
            onChange={(id) => {
              pick(id)
              set(false)
            }}
            searchable
          />
          <Button
            disabled={!patient || busy}
            title="Save link"
            onPress={() => commit('link', patient)}
          />
          <Button
            disabled={busy}
            title="Keep unlinked"
            kind="text"
            onPress={() => commit('link', null)}
          />
          {patient && !event.allDay && (
            <>
              <T muted>
                Adding this appointment allows reception to see the patient and time. The Google
                title stays private.
              </T>
              {event.syncable && <Toggle label="Sync time changes" value={sync} onChange={set} />}
              <Button
                disabled={busy}
                title="Add to clinic calendar"
                kind="soft"
                onPress={() => commit(sync ? 'sync' : 'record', patient)}
              />
            </>
          )}
        </>
      ) : (
        <Button
          kind="soft"
          title={person ? 'Manage link' : 'Link to patient'}
          busy={busy}
          onPress={() => void save('/google/event', { ...key, action: 'preview' }, 'POST', see)}
        />
      )}
      <ErrorText error={error} />
    </Fold>
  )
}
export function ExternalEvents({
  from,
  to,
  people,
}: {
  from: string
  to: string
  people: Map<string, Patient>
}) {
  const g = useRead('/google')
  const path =
    g.data?.configured && g.data.calendars.some((c: Row) => c.visible)
      ? '/google/events?from=' + from + '&to=' + to
      : null
  const events = useRead(path)
  const { save, error, busy } = useSave()
  if (!path) return null
  return (
    <View>
      <Title>Google Calendar</Title>
      {events.data?.failed.length > 0 && (
        <Notice>Some calendars were unavailable. Check access in Settings.</Notice>
      )}
      <ErrorText error={events.error || error} retry={events.refetch} />
      {events.data?.events.map((event: Row) => (
        <GoogleEvent
          key={event.calendar + event.event_id + event.title}
          event={event}
          people={people}
        />
      ))}
      {events.data && !events.data.events.length && <T muted>No additional events</T>}
      {events.data?.events.length > 0 && (
        <Button
          kind="text"
          title="Match patient names"
          busy={busy}
          onPress={() =>
            confirm(
              'Match patient names?',
              'Review any uncertain matches individually. Google events will stay unchanged.',
              'Match',
              () =>
                void save('/google/match', { from, to }, 'POST', (r) =>
                  noticeAlert(r.matched + ' linked', 'Review uncertain names before linking.'),
                ),
            )
          }
        />
      )}
    </View>
  )
}
