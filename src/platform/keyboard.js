// Match the phone's Next key for single-line fields. Keep multiline notes,
// custom search, shortcuts and the final form submit under browser control.
function nextField(input) {
  if (!(input instanceof HTMLInputElement) || !input.form ||
    !['text','email','password','tel','url','number'].includes(input.type) ||
    input.closest('[role="combobox"],[data-own-enter]') || input.readOnly) return null
  const controls = Array.from(input.form.elements)
  return controls.slice(controls.indexOf(input)+1).find(field=>
    (field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement && ['text','email','password','tel','url','number'].includes(field.type))) &&
    !field.readOnly && !field.matches(':disabled') && !field.closest('[hidden],[inert],[aria-hidden="true"]') &&
    field.getClientRects().length>0 && getComputedStyle(field).visibility==='visible')
}

export function installFormKeys(){
  function hint(event){
    const field=event.target
    if(field instanceof HTMLInputElement && !field.hasAttribute('enterkeyhint') && nextField(field)){
      field.enterKeyHint='next'
      field.addEventListener('blur',()=>field.removeAttribute('enterkeyhint'),{once:true})
    }
  }
  function advance(event){
    if(event.key!=='Enter'||event.isComposing||event.defaultPrevented||event.shiftKey||event.metaKey||event.ctrlKey||event.altKey)return
    const input=event.target
    const next=nextField(input)
    if(!(next instanceof HTMLElement))return
    event.preventDefault()
    if(!event.repeat)next.focus()
  }
  document.addEventListener('focusin',hint)
  document.addEventListener('keydown',advance)
  return ()=>{document.removeEventListener('focusin',hint);document.removeEventListener('keydown',advance)}
}
