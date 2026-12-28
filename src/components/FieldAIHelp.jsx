import { useState } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen } from 'lucide-react'
import { Dialog } from './UI'
import './FieldAIHelp.css'

export default function FieldAIHelp({ patient, sessions, draft, mode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="field-ai-trigger"
        disabled={!patient}
        aria-label={
          mode === 'treatment'
            ? 'Visit guide for treatment performed'
            : 'Visit guide for assessment findings'
        }
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <BookOpen size={14} />
        Visit guide
      </button>
      {open &&
        patient &&
        createPortal(
          <Dialog
            className="ai-field-popup"
            title={mode === 'treatment' ? 'Treatment guide' : 'Assessment help'}
            subtitle="Check the record against today’s observations."
            onClose={() => setOpen(false)}
          >
            <p>{mode==='treatment'?'Record what you did, the dose, adaptations and the response.':'Record the side, measured findings, units and changes since the last visit.'}</p>
            <dl className="record-fields">{[['Diagnosis',patient.condition],['Goals',patient.goals],['Pain management',patient.pain_management],['Last completed visit',sessions.filter(s=>s.status==='complete'&&s.id!==draft.id&&s.session_date<=draft.session_date).sort((a,b)=>b.session_date.localeCompare(a.session_date))[0]?.[mode]],['Current note',draft[mode]]].map(([k,v])=>v&&<div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </Dialog>,
          document.body,
        )}
    </>
  )
}
