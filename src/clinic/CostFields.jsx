import Select from '../components/Select'
import {Field} from '../components/UI'
import {methodLabels} from '../lib/visits'
import {bind} from '../lib/cost-fields'
import {options} from './options'
export function PaidFields({value,set,optional=false}){
 const input=bind(value,set)
 return <>
 <Field label={optional?'Total cost (USD)':'Amount (USD)'}><input inputMode="decimal" required={!optional} maxLength={10} placeholder={optional?'Optional':'0.00'} {...input('amount')}/></Field>
 {(!optional||Number(value.amount)>0)&&<Field label="Payment method"><Select {...input('method')}>{options(methodLabels)}</Select></Field>}
 {optional&&Number(value.amount)>0&&<p className="hint op-wide">Saved once in Expenses using this date.</p>}
 </>
}
