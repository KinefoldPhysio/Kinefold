// Test the non-debuggable, bundled Android preview with a disposable server.
// Never install anything on an attached handset, even if one is authorized.
import {execFile,fork} from 'node:child_process'
import {join} from 'node:path'
import {once} from 'node:events'
import {promisify} from 'node:util'
import {setTimeout as wait} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'

const [device,port='5147']=process.argv.slice(2)
assert(/^emulator-\d+$/.test(device),'Specify the isolated PhysioQA serial.')
assert(/^[1-9]\d{3,4}$/.test(port)&&port!=='5037','Use a separate ADB server.')
const adb=join(process.env.ANDROID_HOME,'platform-tools',process.platform==='win32'?'adb.exe':'adb')
async function run(...args){
 const {stdout}=await promisify(execFile)(adb,['-P',port,'-s',device,...args],{windowsHide:true,timeout:90000})
 return stdout.trim()
}
const id='app.physiomanager.clinic.preview'
const origin='http://127.0.0.1:5189'
assert.equal((await run('emu','avd','name')).split(/\r|\n/)[0],'PhysioQA')
assert.equal(await run('shell','getprop','sys.boot_completed'),'1')
assert.equal(await run('shell','getprop','ro.kernel.qemu'),'1')
const local=fork('./scripts/local.js',['--device'],{stdio:['ignore','pipe','inherit','ipc']})
let reverse=false,started=false
async function api(path,data,token=null){
 const r=await fetch(origin+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)})
 assert.ok(r.ok,'Failed to set up synthetic case')
 return r.json()
}

async function screen(){
 const top=(await run('shell','dumpsys','activity','activities')).split('\n').find(line=>/(?:mResumedActivity|topResumedActivity)/.test(line))
 assert.ok(top?.includes(id+'/'),'Kinefold Preview must be in the foreground.')
 const ui=await run('exec-out','uiautomator','dump','/dev/tty')
 return [...ui.matchAll(/<node [^>]+>/g)].flatMap(([tag])=>{
   if(!tag.includes('package="'+id+'"'))return []
   const bounds=tag.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
   if(!bounds)return []
   const [,left,t,right,bottom]=bounds.map(Number)
   return [{
    text:tag.match(/text="([^"]*)"/)?.[1]||tag.match(/content-desc="([^"]*)"/)?.[1]||'',
    input:tag.includes('android.widget.EditText'),
    tap:()=>run('shell','input','tap',String(Math.floor((left+right)/2)),String(Math.floor((t+bottom)/2))),
   }]
 })
}
async function visible(phrase){
 const end=Date.now()+60000
 do{
   const nodes=await screen()
   if(nodes.some(node=>node.text.includes(phrase)))return nodes
   await wait(450)
 }while(Date.now()<end)
 throw Error('Android preview did not show '+phrase)
}
async function enter(index,text){
 const inputs=(await visible('Sign in')).filter(n=>n.input)
 assert.equal(inputs.length,2)
 await inputs[index].tap()
 await run('shell','input','text',text)
 if(/mInputShown=true/.test(await run('shell','dumpsys','input_method')))await run('shell','input','keyevent','KEYCODE_BACK')
}
async function connect(){
 await run('reverse','--no-rebind','tcp:5187','tcp:5189')
 reverse=true
}
async function disconnect(){
 await run('reverse','--remove','tcp:5187')
 reverse=false
}
try{
 await new Promise((resolve,reject)=>{
  local.once('exit',()=>reject(new Error('Local server stopped during startup.')))
  local.stdout.on('data',data=>{if(data.toString().includes(origin))resolve()})
 })
 const uid=randomUUID().replaceAll('-','')
 const credentials={email:'check'+uid.slice(0,7)+'@example.test',password:'Test'+uid.slice(8,24)}
 const {access_token}=await api('local/register',credentials)
 await api('practice',{name:'Review clinician',practice:'Synthetic clinic',zone:'Asia/Beirut'},access_token)
 assert.match(await run('install','-r','android/app/build/outputs/apk/preview/app-preview.apk'),/Success/)
 assert.ok(!(await run('reverse','--list')).includes('tcp:5187'),'Disconnect other preview mappings first.')
 await run('shell','am','start','-W','-n',id+'/app.physiomanager.clinic.MainActivity')
 started=true
 const choices=await visible('Welcome to Kinefold')
 await choices.find(n=>n.text==='Clinic').tap()
 await visible('USB preview')
 console.log('Packaged USB preview opened without server or WebView debugging.')
 await enter(0,credentials.email)
 await enter(1,credentials.password)
 const submit=async()=>{await (await visible('Sign in')).find(n=>n.text==='Sign in').tap()}
 await submit()
 await visible('Connect your phone by USB')
 console.log('Missing USB connection handled in the login form.')
 await connect()
 await submit()
 await visible('My Day')
 await visible('Synthetic clinic')
 console.log('Reconnect and sign-in passed with a disposable practice on the packaged preview.')
}finally{
 if(started)await run('shell','am','force-stop',id).catch(()=>{})
 if(reverse)await disconnect().catch(()=>{})
 if(local.connected){
  const closed=once(local,'exit')
  local.send('shutdown')
  await Promise.race([closed,wait(10000,null,{ref:false}).then(()=>local.kill())])
 }
}
