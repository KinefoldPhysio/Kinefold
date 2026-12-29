import {ChevronRight} from 'lucide-react'
import {menuSections} from './navigation'
import {PageTitle} from './Common'
import {usePractice} from './context'

export default function More(){
 const {links,primaryCount}=usePractice()
 const extras=links.slice(primaryCount)
 return <div className="stack more-page">
  <PageTitle>More</PageTitle>
  {menuSections.map(([title,keys])=>{
    const items=keys.map(key=>extras.find(([id])=>id===key)).filter(Boolean)
    if(!items.length)return null
    return <section key={title} className="more-section">
      <h2>{title}</h2>
      {items.map(([id,label,Icon])=><a key={id} href={'#/'+id}>
        <Icon size={20} strokeWidth={1.7}/><span>{label}</span><ChevronRight size={17}/>
      </a>)}
    </section>
  })}
 </div>
}
