import {senderSettings} from './business-sender.js'
import {exerciseThumbnails} from './exercise-thumbnails.js'
import {reportRoutes} from './reports.js'
import {rentRoutes} from './rent.js'
import {operationRoutes} from './operations.js'
import {paymentRoutes} from './payments.js'
import {conversationRoutes} from './conversations.js'
import {whatsappRoutes} from './whatsapp.js'
import {exerciseRoutes,patientRoutes} from './exercises.js'
import {oauthRoutes} from './google-oauth.js'
import {googleRoutes} from './google.js'
import {bookingRoutes} from './booking.js'
import {visitRoutes} from './visits.js'
import {recordRoutes,formRoutes} from './records.js'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ZodError } from 'zod'
import { HttpError } from './errors.js'
import {identityRoutes,routes,scope} from './identity.js'
import {clinicalInput} from './clinical-assistant.js'

export function createApp({database=undefined,verify=undefined,ready=undefined,supabaseUrl=undefined,publicRoutes=undefined,thumbnailRequest=undefined,google=undefined,transport=undefined,source=undefined,clinicalAssistant=undefined,origin='http://localhost:5173',publicApiUrl='http://localhost:3001',distPath=undefined,trustProxy=/** @type {number|boolean} */(false),limit=300,debug=false}={}) {
  const app = express()

  app.disable('x-powered-by')
  if (trustProxy!==false&&(!Number.isInteger(trustProxy)||Number(trustProxy)<0||Number(trustProxy)>10))throw new Error('Expected a fixed reverse proxy hop count.')
  if (trustProxy) app.set('trust proxy', trustProxy)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...(supabaseUrl?[supabaseUrl]:[])],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: publicApiUrl.startsWith('https:') ? [] : null,
        },
      },
    }),
  )
  app.use(
    cors({
      origin: [origin,'capacitor://localhost','https://localhost'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type','X-Record-Version','Idempotency-Key'],
    }),
  )
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please try again shortly.' },
    }),
  )
  app.use(express.json({ limit: '1mb' }))
  app.get('/api/health', (_req,res)=>res.json({status:'ok',configured:!!database&&!!verify}))
  app.get('/api/ready',async(_req,res)=>{
    try{
      if(!database||!verify||!ready)throw Error()
      await ready()
      res.json({status:'ready'})
    }catch{res.status(503).json({status:'unavailable'})}
  })
  exerciseThumbnails(app,thumbnailRequest)
  publicRoutes?.(app)
  patientRoutes(app,database)
  whatsappRoutes(app,database,transport)
  oauthRoutes(app,database,google,origin,publicApiUrl)
  app.use('/api',async(req,_res,next)=>{
    if(!database||!verify)throw new HttpError(503,'Practice service is unavailable. Check the server configuration.')
    const token=/^Bearer (.+)$/i.exec(req.get('authorization')||'')?.[1]
    if(!token)throw new HttpError(401,'Sign in to open your workspace.')
    req.actor=await verify(token)
    next()
  })
  const route=routes(app,database)
  identityRoutes(app,database,route,transport)
  recordRoutes(route)
  bookingRoutes(route)
  visitRoutes(route)
  paymentRoutes(route)
  operationRoutes(route)
  rentRoutes(route)
  reportRoutes(route)
  exerciseRoutes(route,origin)
  conversationRoutes(route,transport)
  route('get','/integrations','admin',async({me,db})=>({
    clinicalAssistant:{enabled:false,reason:'provider-policy'},
    whatsapp:await senderSettings(db,transport,me.org_id),
  }))
  googleRoutes(app,route,database,google,publicApiUrl)
  formRoutes(route,source)
  app.post('/api/clinical-assistant',rateLimit({windowMs:60000,limit:3,keyGenerator:req=>req.actor.id,message:{error:'Please wait a minute and try again.'}}),async(req,res)=>{
    await scope(database,req.actor.id,'clinical',async()=>{})
    if(!clinicalAssistant) throw new HttpError(503,'Clinical AI is disabled for this deployment. You can still document the visit manually.')
    res.json(await clinicalAssistant(clinicalInput.parse(req.body)))
  })
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }))

  if (distPath && existsSync(join(distPath, 'index.html'))) {
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res,path) => res.set('Cache-Control',
          /[\\/]assets[\\/][^\\/]+-[a-zA-Z0-9_-]{8,}\.\w+$/.test(path)
            ?'public, max-age=31536000, immutable':'no-cache'),
      }),
    )
    app.get('/{*path}', (_req, res) => res.sendFile(join(distPath, 'index.html')))
  }
  app.use((error, _req, res, _next) => {
    if (error instanceof ZodError)
      return res.status(400).json({
        error: 'Check the form fields and try again.',
        fields: error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      })
    if (error.type === 'entity.too.large')
      return res.status(413).json({ error: 'This record is too large.' })
    if (error instanceof SyntaxError && 'status' in error && error.status === 400)
      return res.status(400).json({ error: 'Invalid JSON request.' })
    if(error.code==='42501') return res.status(403).json({error:'This action is unavailable for your account.'})
    const bookingIssue={
      P1030:'Resolve pending rent entries before ending this agreement.',
      P1020:'A charge was recorded for this appointment. Review Payments before changing it.',
      P1002:'Choose a current patient assigned to this practitioner.',
      P1003:'This time is outside clinic or practitioner hours. Try an available time.',
      P1004:'The room is unavailable or outside the host clinic’s hours.',
      P1010:'This appointment already has a visit note. Review the note before rescheduling or cancelling.',
      '23P01':'The patient, practitioner or room is already booked. No changes were saved.'
    }[error.code]
    if(bookingIssue)return res.status(409).json({error:bookingIssue})
    if(['23505','23P01','40001','40P01'].includes(error.code))return res.status(409).json({error:'A matching record or conflicting change exists. Refresh and try again.'})
    if(['23503','23514','23502','22003','22007','22008','22P02'].includes(error.code))return res.status(400).json({error:'Check the selected record, dates and values.'})
    if(debug&&!(error instanceof HttpError))console.warn('local_failure',error.code,error.position,error.stack?.split('\n').filter(line=>line.includes('file:///')).slice(0,3))
    const status = error instanceof HttpError ? error.status : 500
    res.status(status).json({
      error:
        error instanceof HttpError
          ? error.message
          : 'The server could not complete this request. Please try again.',
    })
  })
  return app
}
