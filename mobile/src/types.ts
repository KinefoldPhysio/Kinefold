import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack'

export type Row = Record<string, any>
export type Job = 'admin' | 'secretary' | 'senior' | 'junior'
export interface Member extends Row {
  id: string
  name: string
  job: Job
  prescribe: boolean
  suspended: boolean
  org_id: string
}
export interface Access {
  member: Member
  practice: Row & { id: string; name: string; zone: string }
  team: Member[]
  outgoing: Row[]
  agreements: Row[]
  invitations: Row[]
}
export interface Patient extends Row {
  id: string
  name: string
  phone: string
  age: number | null
  practitioner: string
  cover: string | null
  archived: boolean
  version: number
  contact_allowed: boolean
  intake?: Intake
}
export type Question = {
  id: string
  label: string
  type: 'text' | 'boolean' | 'number' | 'choice'
  options: string[]
  required: boolean
  disabled?: boolean
}
export type Tab = { title: string; id: string; questions: Question[] }
export type Intake = {
  tabs: Tab[]
  answers: Record<string, string | number | boolean | null>
  summary: string
}
export interface Records {
  patients: Patient[]
  sessions: Visit[]
  upcoming?: Booking
}
export interface Booking extends Row {
  id: string
  patient_id: string | null
  practitioner: string
  service: string
  starts_at: string
  ends_at: string
  version: number
  status: string
  room_id: string | null
}
export type CalendarData = {
  appointments: Booking[]
  rooms: Row[]
  occupied: Row[]
  zone: string
  from: string
  to: string
}
export interface DayData extends CalendarData {
  today: string
  pending: Booking[]
  missing: Booking[]
  overdue: Booking[]
  drafts: Row[]
  due: Row[]
  changes: Row[]
  replies: Row[]
  stock: Row[]
  bills: Row[]
  rent: Row[]
}
export interface Visit extends Row {
  id: string
  session_date: string
  patient_id: string
  practitioner: string
  status: 'draft' | 'complete'
  version: number
  program?: Program
  observations?: Observations
}
export type Pin = {
  view: string
  x: number
  y: number
  region: string
  symptom: string
  score: number | null
  note: string
  shape?: Row
  atlas?: Row
}
export type Observations = {
  pins: Pin[]
  measures: Row[]
  milestone: string
  adherence: number | null | string
}
export interface Exercise extends Row {
  reference: string | null
  name: string
  cue: string
  sets: number
  reps: number | null
  seconds: number | null
  frequency: string
  resistance: string
  video: string
}
export type Program = { items: Exercise[]; instructions: string }
export type Pages = {
  Home: undefined
  Appointment: { id?: string; patient?: string; day?: string; time?: string; edit?: boolean }
  Patient: { id: string }
  Intake: { id?: string; booking?: boolean }
  Visit: { id: string }
  Note: { patient: string; id?: string; appointment?: string }
  Library: undefined
  Program: { id: string }
  Inbox: undefined
  Conversation: { id: string }
  Payments: { patient?: string }
  Charge: { charge?: Row; slot?: Row }
  Reports: undefined
  Inventory: undefined
  Stock: { item?: Row }
  Expenses: undefined
  Cost: { expense?: Row; rule?: Row; recurring?: boolean }
  Team: undefined
  Staff: { id?: string }
  Settings: undefined
  Clinic: undefined
  Rooms: undefined
  Google: undefined
  Assessments: undefined
  Template: { id?: string }
  Rent: { id: string }
  History: { type: 'patients' | 'visits' | 'payments'; id: string }
  Security: undefined
}
export type Nav = NativeStackNavigationProp<Pages>
export type Props<K extends keyof Pages> = NativeStackScreenProps<Pages, K>
