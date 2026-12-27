import { AnatomyButton } from './Anatomy'
import { ChevronDown, ScanLine, Ruler, Plus, Trash2 } from 'lucide-react'
import Select from './Select'
import BodyChart, { MapReview } from './BodyChart'
import {
  measureKey,
  observationsForSave,
  observationText,
  emptyObservations,
  units,
  comparisons,
} from '../lib/recovery'
import { previousVisit, dayLabel } from '../lib/practice'
import { patientProgress } from '../lib/patient-progress'
import './Recovery.css'

function Reading({ label, value, change }) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min={-1000000}
        max={1000000}
        value={value ?? ''}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  )
}

export function ObservationEditor({ onExercise, draft, update, sessions }) {
  const o = draft.observations || emptyObservations
  const change = (patch) => update('observations', { ...o, ...patch })
  const measures = o.measures
  const previous = previousVisit(sessions, draft)
  const available = (previous?.observations?.measures || []).filter(
    (m) => !measures.some((existing) => measureKey(m) === measureKey(existing)),
  )
  const replace = (i, patch) =>
    change({ measures: measures.map((m, j) => (j === i ? { ...m, ...patch } : m)) })
  let error = ''
  try {
    observationsForSave(o)
  } catch (e) {
    error = e.message
  }
  return (
    <div className="observations">
      <details>
        <summary data-visit-tool="mapping">
          <ScanLine size={17} /> Body map {o.pins.length > 0 && <span>{o.pins.length}</span>}
          <ChevronDown size={16} />
        </summary>
        <BodyChart onExercise={onExercise} pins={o.pins} onChange={(pins) => change({ pins })} />
        {!!previous?.observations?.pins?.length&&<details className="previous-marks"><summary>Previous markings · {dayLabel(previous.session_date)}<ChevronDown size={16}/></summary><MapReview pins={previous.observations.pins}/><p>{observationText(previous.observations)}</p></details>}
      </details>
      <details>
        <summary data-visit-tool="measures">
          <Ruler size={17} /> Measurements & recovery{' '}
          {measures.length > 0 && <span>{measures.length}</span>}
          <ChevronDown size={16} />
        </summary>
        <div className="reading-edit">
          {measures.map((m, i) => (
            <div className="reading-row" key={i}>
              <label>
                Measurement
                <input
                  placeholder="e.g. L knee flexion"
                  maxLength={80}
                  value={m.name}
                  onChange={(e) => replace(i, { name: e.target.value })}
                />
              </label>
              <label>
                Unit
                <Select
                  required
                  value={m.unit}
                  onChange={(e) => replace(i, { unit: e.target.value })}
                >
                  {units.map((u) => (
                    <option value={u} key={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              </label>
              <Reading label="Value" value={m.value} change={(value) => replace(i, { value })} />
              <Reading label="Target" value={m.goal} change={(goal) => replace(i, { goal })} />
              <button
                type="button"
                aria-label={'Remove measurement ' + (i + 1)}
                className="remove-finding"
                onClick={() => change({ measures: measures.filter((_, j) => j !== i) })}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <div className="read-actions">
            {measures.length < 24 && (
              <button
                type="button"
                className="button secondary"
                onClick={() =>
                  change({ measures: [...measures, { name: '', unit: '°', value: '', goal: '' }] })
                }
              >
                <Plus size={15} /> Add measurement
              </button>
            )}
            {available.length > 0 && available.length + measures.length <= 24 && (
              <button
                type="button"
                className="button secondary"
                onClick={() =>
                  change({
                    measures: [
                      ...measures,
                      ...available.map(({ name, unit }) => ({ name, unit, value: '', goal: '' })),
                    ],
                  })
                }
              >
                Reuse previous labels
              </button>
            )}
          </div>
          <label>
            Reported exercise adherence (%)
            <input
              type="number"
              min="0"
              max="100"
              step="any"
              placeholder="Leave blank if unknown"
              value={o.adherence ?? ''}
              onChange={(e) => change({ adherence: e.target.value })}
            />
          </label>
          <label>
            Functional milestone
            <textarea
              maxLength={600}
              rows={2}
              placeholder="What changed in daily activity?"
              value={o.milestone}
              onChange={(e) => change({ milestone: e.target.value })}
            />
          </label>
        </div>
      </details>
      {error && <p role="status">{error}</p>}
    </div>
  )
}
export function VisitFindings({ value, visit = null }) {
  if (!value) return null
  return (
    <section className="visit-findings">
      <h3>Clinical findings</h3>
      {visit && <AnatomyButton visits={[visit]} />}
      <MapReview pins={value.pins} />
      <p>{observationText(value)}</p>
    </section>
  )
}
export function RecoveryComparison({ a, b }) {
  const rows = comparisons(a, b)
  return (
    <div className="recovery-compare">
      {rows.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Measure</th>
              <th>Earlier</th>
              <th>Later</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const [first, last] = r.values
              const delta = first == null || last == null ? null : Number((last - first).toFixed(4))
              return (
                <tr key={r.label + r.unit}>
                  <th scope="row">
                    {r.label} <small>{r.unit}</small>
                    {r.goal != null && <small> · Target {r.goal}</small>}
                  </th>
                  <td>{first ?? '—'}</td>
                  <td>{last ?? '—'}</td>
                  <td>{delta == null ? '—' : (delta > 0 ? '+' : '') + delta}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <div className="recovery-pair">
        {[a, b].map((visit, i) => {
          const o = visit.observations
          return (
            <div key={i}>
              <strong>{dayLabel(visit.session_date)}</strong>
              {o?.milestone && <p>{o.milestone}</p>}
              {o?.pins.length > 0 && (
                <>
                  <MapReview pins={o.pins} />
                  {o.pins.map((p, index) => (
                    <p key={index}>
                      {index + 1}. {p.region} · {p.view} · {p.symptom}
                      {p.score == null ? '' : ' ' + p.score + '/10'}
                      {p.note && ' · ' + p.note}
                    </p>
                  ))}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
export function RecoveryStrip({ records }) {
  const visits = patientProgress(records).chronological
  const tracked = visits.filter((s) => s.observations)
  if (!tracked.length) return null
  const last = tracked.at(-1)
  return (
    <section className="recovery-strip">
      <h3>Recovery</h3>
      <AnatomyButton visits={tracked} />
      {tracked.length === 1 ? (
        <VisitFindings value={last.observations} />
      ) : (
        <>
          <p>
            First and latest visits with recorded findings. Open Reports to compare other visits.
          </p>
          <RecoveryComparison a={tracked[0]} b={last} />
        </>
      )}
    </section>
  )
}
