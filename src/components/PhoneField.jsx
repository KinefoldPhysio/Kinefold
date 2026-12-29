import PhoneInput from 'react-phone-number-input'
import Select from './Select'
import 'react-phone-number-input/style.css'
import './PhoneField.css'

function CountrySelect({ value, onChange, options, disabled }) {
  return (
    <Select aria-label="Country code" value={value || ''} disabled={disabled} onChange={(event) => onChange(event.target.value || undefined)}>
      {options.map((option) => <option key={option.value || 'international'} value={option.value || ''}>{option.label}</option>)}
    </Select>
  )
}

export default function PhoneField({ value, onChange, ...props }) {
  return <PhoneInput
    {...props}
    value={value || undefined}
    onChange={(next) => onChange({ target: { value: next || '' } })}
    defaultCountry="LB"
    international
    countrySelectComponent={CountrySelect}
    countryCallingCodeEditable={false}
    smartCaret={false}
  />
}
