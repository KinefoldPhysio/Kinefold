import {useState} from 'react'
import {DoorOpen,Plus} from 'lucide-react'
import {api} from '../lib/api'
import {Dialog,Field} from '../components/UI'
import {Row,Submit,Result} from './Common'
import {useAction,useResource,usePractice} from './context'

function RoomEditor({room,close}){
 const act=useAction()
 async function save(e){
   e.preventDefault()
   const data=new FormData(e.currentTarget)
   const body={name:data.get('name'),active:data.has('active'),shared:data.has('shared')}
   if(await act.run(()=>api('/rooms'+(room.id?'/'+room.id:''),{method:room.id?'PUT':'POST',body}),'Room saved'))close()
 }
 return <Dialog title={room.id?'Room settings':'New room'} onClose={close}>
 <form className="stack" onSubmit={save}>
 <Field label="Room name"><input required name="name" defaultValue={room.name} maxLength={80}/></Field>
 <label className="tick"><input type="checkbox" name="active" defaultChecked={room.active??true}/>Available for new bookings</label>
 <label className="tick"><input type="checkbox" name="shared" defaultChecked={!!room.shared}/>Available to linked independent practitioners</label>
 <p className="hint">Only available times and the room name are shared. Changing room access leaves existing bookings in place.</p>
 <Submit action={act}>Save room</Submit>
 </form></Dialog>
}
export default function Rooms(){
 const {revision}=usePractice()
 const rooms=useResource('/rooms',revision)
 const [modal,set]=useState(null)
 return <section className="sheet stack" id="settings-rooms" tabIndex={-1}>
 <div className="pm-title"><h2>Treatment rooms</h2><button className="button secondary" onClick={()=>set({})}><Plus size={16}/>Add room</button></div>
 <Result state={rooms} label="Checking rooms">{data=>data.length?<div>{data.map(room=><Row key={room.id} icon={DoorOpen} title={room.name} sub={!room.active?'Closed for new bookings':room.shared?'Shared with linked practitioners':'Clinic only'} onClick={()=>set(room)}/>)}</div>:<p className="hint">Add rooms that can be assigned to appointments. Kinefold will prevent overlapping bookings in the same room. Room selection stays optional.</p>}</Result>
 {modal&&<RoomEditor room={modal} close={()=>set(null)}/>}
 </section>
}
