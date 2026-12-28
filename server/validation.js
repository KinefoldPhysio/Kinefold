import { circleLimits } from '../src/lib/anatomy.js'
import { z } from 'zod'
import { intakeSchema } from './intake.js'

const text = z.string().trim().max(10000)
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T12:00:00Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Enter a valid date')
export const uuid = z.string().uuid()
export const patientSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    phone: z.string().trim().max(50).optional(),
    referred_by: z.string().trim().max(300).optional(),
    age: z.number().int().min(0).max(130).nullable().optional(),
    symptoms: text.optional(),
    imaging_findings: text.optional(),
    assessment: text.optional(),
    pain_management: text.optional(),
    condition: z.string().trim().max(300).optional(),
    underlying_conditions: text.optional(),
    medication: text.optional(),
    history: text.optional(),
    goals: text.optional(),
    archived: z.boolean().optional(),
    intake: intakeSchema.optional(),
  })
  .strict()
import { views, findings, units, measureKey } from '../src/lib/recovery.js'
const reading = z.number().min(-1000000).max(1000000)
const percent = z.number().min(0).max(100)
export const observationsSchema = z.strictObject({
  pins: z
    .array(
      z
        .strictObject({
          view: z.enum(views),
          shape: z
            .discriminatedUnion('kind', [
              z.strictObject({
                kind: z.literal('circle'),
                rx: z.number().positive().max(100),
                ry: z.number().positive().max(100),
              }),
              z.strictObject({
                kind: z.literal('draw'),
                points: z
                  .array(z.tuple([percent, percent]))
                  .min(2)
                  .max(200),
              }),
            ])
            .optional(),
          x: percent,
          y: percent,
          region: z.string().trim().min(1).max(80),
          atlas: z
            .strictObject({
              version: z.literal(1),
              radius: z.int().min(circleLimits.min).max(circleLimits.max).optional(),
              id: z.number().int().min(1).max(646),
              point: z.tuple([
                z.number().int().min(-3240).max(3240),
                z.number().int().min(0).max(17150),
                z.number().int().min(-1060).max(1570),
              ]),
            })
            .optional(),
          symptom: z.enum(findings),
          score: z.number().int().min(0).max(10).nullable(),
          note: z.string().trim().max(500),
        })
        .refine((p) => !(p.atlas && p.shape)),
    )
    .max(24),
  measures: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(80),
        unit: z.enum(units),
        value: reading,
        goal: reading.nullable(),
      }),
    )
    .max(24)
    .refine((ms) => new Set(ms.map(measureKey)).size === ms.length),
  adherence: percent.nullable(),
  milestone: z.string().trim().max(600),
})
export const sessionSchema = z
  .object({
    patient_id: uuid,
    session_date: date,
    assessment: text.optional(),
    pain_management: text.optional(),
    symptoms: text.optional(),
    pain_score: z.number().int().min(0).max(10).nullable().optional(),
    msk_ultrasound: text.optional(),
    observations: observationsSchema.nullable().optional(),
    amount_cents: z.number().int().min(0).max(100000000).nullable().optional(),
    payment_received: z.boolean().nullable().optional(),
    treatment: text.min(1),
    progress: text.optional(),
    plan: text.optional(),
    calendar_id: z.string().min(1).max(1024).nullable().optional(),
    event_id: z.string().min(1).max(1024).nullable().optional(),
  })
  .strict()
export const linkKeySchema = z
  .object({ calendar_id: z.string().min(1).max(1024), event_id: z.string().min(1).max(1024) })
  .strict()
export const linkSchema = linkKeySchema.extend({ patient_id: uuid })
export const eventQuerySchema = z
  .object({
    calendarId: z.string().min(1).max(1024),
    timeMin: z.string().datetime({ offset: true }),
    timeMax: z.string().datetime({ offset: true }),
  })
  .strict()
  .refine((value) => {
    const duration = Date.parse(value.timeMax) - Date.parse(value.timeMin)
    return duration > 0 && duration <= 14 * 86400000
  }, 'Choose a date range of up to 14 days')
export const patchSchema = (schema) =>
  schema.partial().refine((value) => Object.keys(value).length > 0, 'No changes supplied')
