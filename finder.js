const clean=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
let index=[]
export const ready=fetch('places.json').then(r=>r.json()).then(([countries,cities])=>{
  const aliases={GB:'uk britain england',US:'usa america',AE:'uae',IN:'bharat',KR:'south korea',TR:'turkiye',CD:'dr congo'}
  for(const [code,[region,name,lat,lon,abbr,official]] of Object.entries(countries)){
    index.push({name,region,lat,lon,city:clean(name),country:clean(region),extra:clean([abbr,official,aliases[code],code].join(' ')),id:'global'})
  }
  for(const [name,code,lat,lon,ascii] of cities){
    const region=countries[code][0]
    index.push({name,region,lat,lon,city:clean(name),country:'',extra:clean(ascii+' '+name+' '+region),id:'global'})
  }
})
export function lookup(query){
  const shortcut={uk:'united kingdom',usa:'united states',us:'united states',uae:'united arab emirates'}
  const term=(Object.hasOwn(shortcut,clean(query))?shortcut[clean(query)]:clean(query)).replace(/,\s*/g,' ')
  if(!term)return []
  const pieces=term.split(/\s+/).map(Number)
  if(pieces.length===2&&Math.abs(pieces[0])<=90&&Math.abs(pieces[1])<=180){
    return [{id:'global',name:'Custom location',region:pieces.join(', '),lat:pieces[0],lon:pieces[1]}]
  }
  const ranked=[[],[],[],[]]
  for(const p of index){
    if(p.city===term||p.country===term||(!p.country&&p.extra===term))ranked[0].push(p)
    else if(p.country.startsWith(term)||p.city.startsWith(term))ranked[1].push(p)
    else if(p.extra.startsWith(term)||p.country&&p.extra.split(' ').includes(term))ranked[2].push(p)
    else if(term.length>2&&p.extra.includes(term)&&ranked[3].length<10)ranked[3].push(p)
  }
  return ranked.flat().slice(0,10)
}
