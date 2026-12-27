import {test} from 'node:test'
import assert from 'node:assert/strict'
import {connectPreview,tunnelState,usbTarget} from '../../scripts/phone.js'

test('phone helper is explicit about a single USB target or dedicated emulator',()=>{
 assert.deepEqual(usbTarget([]),['-d'])
 assert.deepEqual(usbTarget(['--emulator','emulator-5592','5147']),['-P','5147','-s','emulator-5592'])
 for(const args of [['-s','any'],['--emulator','test','5147'],['--emulator','emulator-5592','5037'],['--emulator','emulator-5592','99999']]){
  assert.throws(()=>usbTarget(args),/single USB phone/)
 }
 assert.equal(tunnelState('UsbFfs tcp:5187 tcp:5187\n'), 'active')
 assert.equal(tunnelState('host-1 tcp:5187 tcp:8123\n'), 'other')
 assert.equal(tunnelState('host-1 tcp:1234 tcp:5187\n'), 'free')
})
test('USB preview does not replace other tunnels or leave a failed launch attached',async()=>{
 const commands=[]
 const call=async (...params)=>{
  commands.push(params.join(' '))
  if(params[0]==='shell')throw Error('Start failed')
  return ''
 }
 await assert.rejects(()=>connectPreview('open',call),/Start failed/)
 assert.deepEqual(commands,[
  'reverse --list','reverse --no-rebind tcp:5187 tcp:5187',
  'shell am start -W -a android.intent.action.VIEW -d http://127.0.0.1:5187',
  'reverse --remove tcp:5187'
 ])
 const before=commands.length
 for(const mode of ['disconnect','open','install'])await assert.rejects(()=>connectPreview(mode,async(...args)=>{
   assert.deepEqual(args,['reverse','--list'])
   return 'UsbFfs tcp:5187 tcp:9090'
 }),/left unchanged/)
 assert.equal(commands.length,before)
})
test('disconnect removes only the existing Kinefold port',async()=>{
 const commands=[]
 await connectPreview('disconnect',async(...args)=>{
   commands.push(args.join(' '))
   return 'UsbFfs tcp:5187 tcp:5187\nUsbFfs tcp:8443 tcp:8443\n'
 })
 assert.deepEqual(commands,['reverse --list','reverse --remove tcp:5187'])
})
