export function options(mapping){
 return Object.entries(mapping).map(([key,label])=><option value={key} key={key}>{label}</option>)
}
