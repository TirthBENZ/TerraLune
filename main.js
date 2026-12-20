import {initialize, focusPlace} from './orbit.js'
import {ready,lookup} from './finder.js'
import {ready as materialReady} from './materials.js'
import {loadMap} from './maps.js'
import {googleFlight} from './google.js'
const $=selector=>document.querySelector(selector)
const icons={
 search:'M21 21l-5.4-5.4 M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0',
 mute:'M11 4L5 9H2v6h3l6 5z M16 10l5 5m0-5-5 5',
 sound:'M11 4L5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
 full:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',close:'M5 5l14 14M5 19L19 5',
 pin:'M12 22S4.5 15 4.5 9a7.5 7.5 0 0 1 15 0C19.5 15 12 22 12 22M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 dive:'M2 11a10 9 0 0 1 20 0Q19 9 16 11Q12 9 8 11Q5 9 2 11L12 21 22 11M8 11Q8 4 12 2Q16 4 16 11L12 21 8 11',
 chevron:'M6 9l6 6 6-6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 center:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M11 12h2',
 keys:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7Q2 5 4 5M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
 drag:'M6 13V8a1.5 1.5 0 0 1 3 0v3-7a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6q0 7-7 7H11q-3 0-5-3l-4-6q1-3 4 0',
 mouse:'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0zM12 6v4',
 orbit:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M4 13q-9 13 11 0Q29 3 19 6',
 rain:'M5 15a4 4 0 1 1 1-8 6 6 0 0 1 12 1 3.5 3.5 0 0 1 1 7M9 14l-2 6m6-6-2 7m6-7-2 6',
 snow:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4m15 6-4-2 1-4M6 19l1-4-4-2m18 0-4 2 1 4',
 moon:'M20 16a9 9 0 0 1-12-12A9.5 9.5 0 1 0 20 16',
 fly:'M2 14 22 3 14 22l-3-9-9 1M11 13 22 3',
 walk:'M15 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M5 13l2-4 5-2 4 5h4M12 7l-2 7 5 3 1 5M10 14l-2 5-4 3',
 drive:'M3 17v-5l3-6h12l3 6v5H3zM4 17v2h2v-2m12 0v2h2v-2M4 11h16M6 14h2m8 0h2'
}
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
function setIcon(el,name){
  el.innerHTML=icon(name)
  if(el.title)el.setAttribute('aria-label',el.title)
}
document.querySelectorAll('[data-icon]').forEach(el=>setIcon(el,el.dataset.icon))
const places=[
 {id:'city',name:'New York',region:'Manhattan, United States',lat:40.7484,lon:-73.9857,alias:'nyc empire state building 350 fifth avenue 5th ave midtown',x:2,z:30},
 {id:'park',name:'Bryant Park',region:'New York, United States',lat:40.7536,lon:-73.9832,alias:'42nd street nyc',x:2,z:-254},
 {id:'pole',name:'North Pole',region:'Arctic Ocean, Earth',lat:90,lon:0,alias:'northern lights aurora arctic snow'},
 {id:'moon',name:'Moon',region:'Sea of Tranquility',lat:.674,lon:23.473,alias:'luna apollo 11 lunar'}
]
let current=places[0],weather='Clear',playing=false,starting=false,game,toastTimer
const results=$('#results'), query=$('#query'), options=$('#options'), manual=$('#manual')
const climates={'Clear':'sun','Rain':'rain','Snowfall':'snow','Summer':'sun','Winter':'snow','Monsoon':'rain','Northern Lights':'moon'}
googleFlight(()=>current)
let mapFor,mapPromise
function prepare(place){
  if(mapFor===place)return mapPromise
  mapFor=place
  mapPromise=loadMap(place).catch(()=>{if(mapFor===place)mapFor=null;return null})
  return mapPromise
}
const engine=import('./world.js')
function toast(msg){
  $('#message').textContent=msg
  $('#message').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#message').hidden=true,2600)
}
function button(box,label,action){
  const item=document.createElement('button')
  item.innerHTML=label
  item.onclick=action
  box.append(item)
  return item
}
function closeMenus(){
  options.hidden=results.hidden=true
  query.blur()
  query.value=''
}
function setWeather(name){
  weather=name
  $('#weather span').textContent=name
  setIcon($('#weather i'),climates[name])
  options.hidden=true
  if(playing)game?.setWeather(weather)
}
function select(place){
  if(starting)return
  if(playing){game.stop();view(false)}
  current=place
  closeMenus()
  const lunar=place.id==='moon'
  $('#photo').hidden=lunar
  $('#weatherWrap').hidden=lunar
  if(place.id==='city'||place.id==='park')prepare(place)
  setWeather(place.id==='pole'?'Northern Lights':'Clear')
  $('#geo span').textContent=Math.abs(place.lat).toFixed(4)+'° '+(place.lat<0?'S':'N')+'  ·  '+Math.abs(place.lon).toFixed(4)+'° '+(place.lon<0?'W':'E')
  $('h1').textContent=$('#pinName').textContent=place.name
  $('#region').textContent=place.region
  $('#satellite span').textContent=lunar?'Earth':'Moon'
  $('#launch span').textContent=lunar?'Land on Moon':'Skydive'
  setIcon($('#launch i'),lunar?'fly':'dive')
  focusPlace(place)
}
function search(){
  options.hidden=true
  results.hidden=false
  results.replaceChildren()
  const term=query.value.toLowerCase().trim()
  const pinned=places.filter(p=>(p.name+' '+p.region+' '+p.alias).toLowerCase().includes(term))
  const matches=lookup(term)
  const exactCountry=matches.filter(p=>p.country===term)
  const choices=[...exactCountry,...pinned,...matches]
  const seen=new Set()
  for(const p of choices){
    const key=p.name+' '+p.region
    if(seen.has(key))continue
    seen.add(key)
    const item=button(results,icon(p.id==='moon'?'moon':'pin'),()=>select(p))
    const title=document.createElement('div'),sub=document.createElement('small')
    title.textContent=p.name
    sub.textContent=p.region
    title.append(sub)
    item.append(title)
  }
  if(!term)results.insertAdjacentHTML('beforeend','<p>Try Surat, Paris, Japan or latitude, longitude.</p>')
  else if(!results.childElementCount)results.innerHTML='<p>Try another spelling or enter latitude, longitude.</p>'
}
ready.then(()=>{if(document.activeElement===query)search()})
query.onfocus=query.oninput=search
query.onkeydown=e=>{
  if(e.key==='Enter'){e.stopPropagation();results.querySelector('button')?.click()}
  if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus()}
}
$('#satellite').onclick=()=>select(current.id==='moon'?places[0]:places[3])
$('#weather').onclick=()=>{
  options.replaceChildren()
  options.hidden=!options.hidden
  for(const [name,type] of Object.entries(climates)){
    if(name==='Northern Lights'&&current.id!=='pole')continue
    button(options,icon(type)+name,()=>setWeather(name)).classList.toggle('active',name===weather)
  }
}
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#searchBox')){results.hidden=true;query.value=''}
  if(!e.target.closest('#weatherWrap'))options.hidden=true
})
$('#full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{toast('Full screen is unavailable in this window.')}
}
let audio, volume
$('#audio').onclick=async()=>{
  if(!audio){
    audio=new AudioContext()
    volume=audio.createGain()
    volume.gain.value=.055
    volume.connect(audio.destination)
    for(const freq of [110,164.8,220.3,329.63]){
      const osc=audio.createOscillator()
      osc.frequency.value=freq
      osc.connect(volume)
      osc.start()
    }
    const mod=audio.createOscillator(),depth=audio.createGain()
    mod.frequency.value=.12
    depth.gain.value=.027
    mod.connect(depth).connect(volume.gain)
    mod.start()
  }else if(audio.state==='running')await audio.suspend()
  else await audio.resume()
  const enabled=audio.state==='running'
  $('#audio').title=enabled?'Mute sound':'Enable sound'
  setIcon($('#audio'),enabled?'sound':'mute')
}
$('#controls').onclick=()=>{closeMenus();manual.showModal()}
$('#close').onclick=()=>manual.close()
function updateMode(mode){
  $('#vertical').hidden=mode!=='Fly'
  $('#speed').hidden=mode!=='Drive'
  for(const b of $('#modes').children)b.classList.toggle('active',b.textContent===mode)
}
for(const type of ['Walk','Drive','Fly']){
  button($('#modes'),icon(type.toLowerCase())+type,()=>game?.mode(type))
}
for(const pct of [20,60,120]){
  const btn=button($('#speed'),pct+'%',()=>{
    game?.speed(pct)
    for(const b of $('#speed').children)b.classList.toggle('active',b===btn)
  })
  if(pct===60)btn.classList.add('active')
}
function view(active){
  playing=active
  document.body.classList.toggle('playing',active)
  $('#orbit').hidden=$('#space').hidden=active
  $('#hud').hidden=$('#world').hidden=$('#weatherFx').hidden=!active
  $(active?'#hud':'#weatherSlot').append($('#weatherWrap'))
}
async function launch(){
  if(starting||playing)return
  closeMenus()
  starting=true
  $('#photo').disabled=true
  $('#launch span').textContent='Loading…'
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  try{
    const [module,data]=await Promise.all([engine,prepare(current),materialReady])
    if(!game)game=module.createGame(updateMode,toast)
    const bounds=$('#pin').getBoundingClientRect()
    const origin=bounds.width?(bounds.left+bounds.width*.5)+'px '+(bounds.bottom-9)+'px':'50% 50%'
    $('#space').style.transformOrigin=origin
    const descent=$('#space').animate([{transform:'scale(1)'},{transform:'scale(5)'}],{duration:780,easing:'ease-in',fill:'forwards'})
    await descent.finished
    descent.cancel()
    $('#location strong').textContent=current.name
    view(true)
    game.start(current,weather,data)
    $('#speed .active').click()
  }catch(error){
    console.error(error)
    view(false)
    focusPlace(current)
    toast('Could not load the scene. Refresh the page to try again.')
  }finally{
    $('#launch span').textContent=current.id==='moon'?'Land on Moon':'Skydive'
    $('#photo').disabled=false
    starting=false
  }
}
function leave(){
  if(starting)return
  closeMenus()
  game?.stop()
  view(false)
  focusPlace(current)
}
$('#home').onclick=$('#return').onclick=leave
$('#pin').onclick=$('#launch').onclick=launch
addEventListener('keydown',e=>{
  if(manual.open||starting||$('#connect').open||!$('#googleView').hidden)return
  if(e.key==='Escape'){
    if(!results.hidden||!options.hidden)closeMenus()
    else if(playing)leave()
    return
  }
  if(e.target===query)return
  if(e.key==='/'){e.preventDefault();query.focus();return}
  if(e.key==='Enter'&&!playing&&e.target.tagName!=='BUTTON')launch()
  if(playing&&['Digit1','Digit2','Digit3'].includes(e.code))game.mode(['Walk','Drive','Fly'][Number(e.key)-1])
})
initialize(current)
view(false)
select(current)
