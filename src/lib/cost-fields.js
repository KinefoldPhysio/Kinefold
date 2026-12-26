import {parseUsd} from './revenue.js'
export const dollars=n=>n!=null?(n/100).toFixed(2):''
export function costValue(value,optional=false){
 const cents=parseUsd(value)
 if(!cents&&!optional)throw new Error('Enter a positive cost in USD.')
 return cents
}
export function bind(value,set){
 return key=>({value:value[key]??'',onChange:e=>set({...value,[key]:e.target.value})})
}
