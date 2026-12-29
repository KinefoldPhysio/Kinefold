import {api} from '../lib/api'
import {recordsPath} from '../lib/record-scope'
import {dateKey} from '../lib/dates'
import {calendarDates} from '../lib/schedule'

// Only requested, permission-filtered top-level pages use this preparation.
// Keep the current page mounted while the JS chunk and its initial requests
// load together. Never prefetch a patient chart or a message thread.
export async function preparePage(route,{revision,zone,rights},signal){
 const phone=matchMedia('(max-width:760px)').matches
 const today=dateKey(new Date(),zone)
 const dates=calendarDates(today,phone?'day':'week')
 const requests={
  day:['/day'], calendar:['/calendar?from='+dates[0]+'&to='+dates.at(-1)],
  visits:['/documentation'], messages:['/inbox'], reports:['/reports?period=month&anchor='+today],
  patients:[], payments:['/payments'], inventory:['/stock'], assessments:['/forms'],
  expenses:['/costs?month='+today.slice(0,7)+'-01'],
  settings:rights.admin?['/integrations','/rooms']:[],
 }
 const paths=[recordsPath(route),...(requests[route]||[])]
 if(rights.clinical&&['day','calendar','settings'].includes(route))paths.push('/google')
 const results=new Map()
 await Promise.all(paths.filter(Boolean).map(async path=>{
   try{
     const value=await api(path,{signal})
     results.set(path,{value})
   }catch(error){
     if(!signal.aborted)results.set(path,{error:error.message})
   }
 }))
 return {results,revision,id:Symbol('navigation')}
}

// These groups arrange the same permission-filtered links as Search and More.
/** @type {Array<[string,string[]]>} */
export const menuSections = [
  ['Workspace', ['day', 'calendar', 'patients', 'visits', 'messages']],
  ['Practice', ['payments', 'reports', 'inventory', 'expenses']],
  ['Manage', ['assessments', 'team', 'settings']],
]
