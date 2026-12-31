import DatePicker from '../components/DatePicker'
import {Field} from '../components/UI'
import Select from '../components/Select'
import {methodLabels} from '../lib/visits'

export default function PaymentFields({value,update,today,unknown=false,required=false,allowPart=false}){
 const input=key=>({value:value[key],onChange:e=>update({...value,[key]:e.target.value})})
 return <div className="pm-grid receipt-fields">
 <Field label="Amount (USD)"><input inputMode="decimal" placeholder="0.00" required={required} maxLength={10} {...input('amount')}/></Field>
 {Number(value.amount)>0&&<>
 <Field label="Payment status"><Select {...input('received')}>
 <option value="yes">Received</option><option value="no">Not received</option>{allowPart&&<option value="part">Part paid</option>}{unknown&&<option value="unknown">Unconfirmed</option>}</Select></Field>
 {value.received==='yes'&&<>
 <Field label="Method"><Select {...input('method')}><option value="">Unspecified</option>{Object.entries(methodLabels).map(([k,label])=><option key={k} value={k}>{label}</option>)}</Select></Field>
 <Field label="Received on"><DatePicker caption="Received on" max={today} required {...input('paid_at')}/></Field>
 </>}
 </>}
 </div>
}
