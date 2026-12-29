import { BookOpen, ShieldCheck } from 'lucide-react'
import './ClinicalAssistant.css'

export default function ClinicalAssistant() {
  return (
    <section className="clinical-assistant ai-disabled" aria-label="Clinical assistant status">
      <span className="clinical-disabled-icon"><ShieldCheck size={19}/></span>
      <div>
        <h3>Clinical AI is off</h3>
        <p>Gemini API terms do not allow use in clinical practice. Kinefold does not send patient details to Gemini.</p>
        <p className="clinical-caption"><BookOpen size={14}/> Use Visit guide for structured prompts while documenting the visit.</p>
      </div>
    </section>
  )
}
