import {loadEnv} from 'vite'
import {clientConfig} from '../config/public.js'

const web=process.argv.includes('--web')
const env=loadEnv(process.argv.includes('--preview')?'preview':'production',process.cwd(),'')
try{
  clientConfig(env,{required:true,mobile:!web})
  console.log((web?'Web':'Mobile')+' client configuration passed public key and origin checks.')
}catch(e){
  console.error(e.message)
  console.error('Use .env.local or the build environment. See README.md.')
  process.exitCode=1
}
