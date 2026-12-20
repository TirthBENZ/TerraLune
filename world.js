import {images,daylight} from './materials.js'
import {streaming,move} from './travel.js'
import {buildMap} from './maps.js'
import {painter,rgb} from './render.js'
import {scenery,random} from './landscape.js'
import {car,person} from './actors.js'

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const roadDistance=n=>n-Math.round(n/96)*96
const byId=id=>document.getElementById(id)
function background(lunar,weather){
  const sky=document.createElement('canvas')
  sky.width=2048;sky.height=1024
  const ctx=sky.getContext('2d'),rand=random(24)
  const aurora=weather==='Northern Lights'
  const storm=['Monsoon','Rain','Winter','Snowfall'].includes(weather)
  if(!lunar&&!aurora){
    const photo=daylight(storm,weather==='Summer')
    if(photo){photo.fixed=true;return photo}
  }
  const gradient=ctx.createLinearGradient(0,0,0,930)
  gradient.addColorStop(0,lunar?'#010208':aurora?'#020824':storm?'#405063':'#1262c5')
  gradient.addColorStop(1,lunar?'#0b0d17':aurora?'#18355c':storm?'#c2cfdb':weather==='Summer'?'#ffeabc':'#cfe8ff')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,2048,1024)
  if(lunar||aurora){
    for(let i=0;i<4100;i++){
      ctx.globalAlpha=rand()
      ctx.fillStyle='#fff'
      ctx.fillRect(rand()*2048,rand()*990,rand()*2,rand()*2)
    }
    ctx.globalAlpha=1
    
    if(aurora)for(let band=0;band<3;band++){
      for(let x=0;x<2048;x++){
        const a=x/2048*Math.PI*2
        const base=670+70*band+91*Math.sin(a*2+band)+36*Math.sin(5*a+band)+20*Math.cos(9*a)
        const g=ctx.createLinearGradient(x,base-420,x,base+18)
        g.addColorStop(0,'#5559ff00');g.addColorStop(.54,'#7a5aff32')
        g.addColorStop(.93,band===2?'#7af7ffa8':'#00ffaabf');g.addColorStop(1,'#01eeee00')
        ctx.fillStyle=g;ctx.globalAlpha=.55+.25*Math.sin(a*8)+rand()*.2
        ctx.fillRect(x,base-420,1,440)
      }
    }
  }else{
    for(let i=0;i<46;i++){
      const x=rand()*2048,y=rand()*780+105
      for(let j=0;j<24;j++){
        const u=x+rand()*190-95,v=y+rand()*53,r=rand()*80+25
        const g=ctx.createRadialGradient(u,v,0,u,v,r)
        g.addColorStop(0,'#ffffff49');g.addColorStop(1,'#ffffff00')
        ctx.fillStyle=g;ctx.fillRect(u-r,v-r,2*r,2*r)
      }
    }
  }
  const pixels=new Uint32Array(ctx.getImageData(0,0,2048,1024).data.buffer)
  const earth=lunar?new Uint32Array(byId('satImg').getContext('2d').getImageData(0,0,256,256).data.buffer):null
  return (out,w,h,horizon,yaw)=>{
    const left=Math.floor(1024-w/2+yaw*326+(aurora?performance.now()*.012:0))
    for(let y=0;y<h;y++){
      const row=clamp(Math.floor(930+(y-horizon)*870/h),0,1023)*2048
      for(let x=0;x<w;x++)out[y*w+x]=pixels[row+((x+left)&2047)]
    }
    if(earth){
      const size=Math.ceil(Math.min(h*.15,w*.18))
      const turn=Math.atan2(Math.sin(yaw),Math.cos(yaw))
      const x0=Math.round(w*.685-turn*h*.8-size/2)
      const y0=Math.round(horizon-h*.16-size/2)
      for(let y=Math.max(0,-y0);y<Math.min(size,h-y0);y++){
        const index=Math.floor(y*256/size)*256
        for(let x=Math.max(0,-x0);x<Math.min(size,w-x0);x++){
          const color=earth[index+Math.floor(x*256/size)]
          if(color>>>24)out[(y+y0)*w+x+x0]=color
        }
      }
    }
  }
}
export function createGame(onMode,toast){
  const canvas=byId('world'),fx=byId('weatherFx'),g=fx.getContext('2d')
  const draw=painter(canvas),land=scenery(draw)
  let map,loadedData,stream,changed=true,showCoupe=false,offline=false
  let player,mode,yaw,pitch,velocity,vertical,speed=.6,city,lunar,weather,sky
  let running=false,last=0,clock=0,frameId,drag=null,keys={},distance=0
  const trafficPaint=[rgb(250,178,25),rgb(225,228,230),rgb(65,76,93),rgb(138,42,31)]
  const rain=Array.from({length:760},()=>[Math.random(),Math.random(),.6+Math.random()])
  function resize(){changed=true;fx.width=innerWidth;fx.height=innerHeight}
  byId('quality').addEventListener('click',()=>changed=true)
  resize()
  addEventListener('resize',resize)
  const blocked=(x,z,margin)=>map?map.blocked(x,z,player.y):city&&!(x<0&&x>-96&&z<-192&&z>-288)&&Math.abs(roadDistance(x))>margin&&Math.abs(roadDistance(z))>margin
  function landing(){
    if(map){
      const spot=map.nearest(player.x,player.z)
      player.x=spot.x;player.z=spot.z;yaw=spot.yaw
      return
    }
    if(!blocked(player.x,player.z,8))return
    const dx=roadDistance(player.x),dz=roadDistance(player.z)
    if(Math.abs(dx)<Math.abs(dz))player.x-=dx-Math.sign(dx)*3
    else player.z-=dz-Math.sign(dz)*3
  }
  function change(next){
    if(next==='Fly'){player.y=Math.max(6,player.y);toast('Space to rise · Q to descend · Shift to boost')}
    if(next==='Walk'||next==='Drive'){
      landing()
      player.y=0
      if(next==='Drive'&&city&&!map&&Math.abs(roadDistance(player.x))>8)yaw=Math.PI/2
    }
    changed=true
    mode=next
    velocity=vertical=0
    pitch=next==='Fly'?.24:next==='Drive'?.195:.15
    onMode(mode)
  }
  function setWeather(next){
    changed=true
    weather=next
    sky=background(lunar,weather)
  }
  function resetKeys(){keys={};drag=null}
  addEventListener('blur',resetKeys)
  addEventListener('keydown',e=>{
    if(!running||byId('manual').open||e.target.tagName==='INPUT')return
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
    keys[e.code]=true
  })
  addEventListener('keyup',e=>keys[e.code]=false)
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.key]=true}
    b.onlostpointercapture=()=>keys[b.dataset.key]=false
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY]
    document.activeElement.blur()
  }
  canvas.onlostpointercapture=()=>drag=null
  canvas.onpointermove=e=>{
    if(!drag)return
    changed=true
    yaw+=(e.clientX-drag[0])*.005
    pitch=clamp(pitch+(e.clientY-drag[1])*.004,mode==='Drive'?-.04:-.62,1.19)
    drag=[e.clientX,e.clientY]
  }
  function simulate(dt){
    const drive=mode==='Drive',fly=mode==='Fly',fall=mode==='Free fall',chute=mode==='Parachute'
    const boost=keys.ShiftLeft||keys.ShiftRight
    const forward=Number(!!(keys.KeyW||keys.ArrowUp))-Number(!!(keys.KeyS||keys.ArrowDown))
    const steer=Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft))
    yaw+=steer*dt*(drive?1.25:1.87)*(drive&&velocity<0?-1:1)
    let max=drive?34*speed:fly?(boost?105:32):boost?10:5
    if(fall||chute)max=11
    const target=max*forward
    velocity+=clamp(target-velocity,-dt*(drive?18:90),dt*(drive?11:90))
    if(fall||chute){
      player.y-=dt*(fall?76:Math.min(21,4+player.y*.33))
      if(fall&&player.y<79&&!lunar){change('Parachute');pitch=.09}
      if(player.y<=0){change('Walk');toast('WASD to move · Drag to look around')}
    }else if(fly){
      const climb=Number(!!(keys.Space||keys.KeyE))-Number(!!keys.KeyQ)
      player.y=Math.max(2,player.y+dt*(climb*(boost?105:36)-Math.sin(pitch-.24)*velocity))
    }else if(mode==='Walk'){
      if(player.y===0&&keys.Space)vertical=lunar?4.2:6
      vertical-=(lunar?1.62:16)*dt
      player.y=Math.max(0,player.y+vertical*dt)
    }
    const dx=velocity*dt*Math.sin(yaw),dz=-velocity*dt*Math.cos(yaw)
    if(fly||fall||chute){
      player.x+=dx;player.z+=dz
      if(fly&&city&&!map){
        player.y=Math.max(player.y,land.roofAt(player.x,player.z)+3)
      }
      if(fly&&map){
        // Start clearing a rooftop before the camera reaches its wall.
        for(const t of [0,.16,.32,.48,.64,.8,1]){
          const height=map.roofAt(player.x+dx*t/dt,player.z+dz*t/dt)
          if(height>0)player.y+=Math.max(0,height+3-player.y)*Math.min(1,dt/Math.max(.001,t))
        }
      }
    }else if(move(player,dx,dz,blocked,drive?8.4:12))distance+=Math.abs(velocity)*dt
    else velocity=0
    if(city&&map&&Math.max(Math.abs(player.x),Math.abs(player.z))>796){
      install(null)
      offline=true
      stream?.shift(player.x,player.z)
      player.x=player.z=0
      if(mode==='Drive')yaw=Math.round(yaw/(Math.PI/2))*Math.PI/2
      toast('Waiting for map · Simulated district')
    }
    if(city&&!map){
      const dx=Math.round(player.x/960)*960,dz=Math.round(player.z/960)*960
      stream?.shift(dx,dz)
      player.x-=dx;player.z-=dz
    }
  }
  function weatherEffects(){
    const w=fx.width,h=fx.height
    g.clearRect(0,0,w,h)
    if(showCoupe){
      const f=Math.max(h*.78,w*.42),width=f*3.08/8.7,height=width*images.coupe.height/images.coupe.width
      const y=h/2+(.56*Math.cos(pitch))*f/8.7
      g.save()
      g.translate(w/2,y)
      g.scale(1,1+Math.min(.13,pitch-.195))
      g.drawImage(images.coupe,-width/2,-height/2,width,height)
      g.restore()
    }
    if(lunar)return
    if(player.y>40&&weather!=='Northern Lights'&&mode!=='Free fall'){
      const horizon=h/2-Math.max(h*.78,w*.42)*Math.tan(pitch)
      const fog=g.createLinearGradient(0,horizon-h*.17,0,horizon+h*.21)
      fog.addColorStop(0,'#c7dcee00')
      fog.addColorStop(.45,'#c7dceef5')
      fog.addColorStop(.57,'#c7dceec9')
      fog.addColorStop(1,'#c7dcee00')
      g.globalAlpha=Math.min(1,(player.y-40)/75)
      g.fillStyle=fog;g.fillRect(0,horizon-h*.17,w,h*.38)
      g.globalAlpha=1
    }
    if(mode==='Free fall'){
      const alpha=Math.max(0,1-Math.abs(player.y-367)/90)
      g.fillStyle='rgba(245,251,255,'+alpha*.44+')'
      g.fillRect(0,0,w,h)
      for(let i=0;i<15;i++){
        const [u,v,s]=rain[i],x=u*w,y=((v+clock*.2)%1)*h,r=s*h*.36
        const grad=g.createRadialGradient(x,y,0,x,y,r)
        grad.addColorStop(0,'rgba(255,255,255,'+alpha*.27+')')
        grad.addColorStop(1,'#ffffff00')
        g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r)
      }
    }
    const snow=weather==='Winter'||weather==='Snowfall'||weather==='Northern Lights'
    if(!snow&&weather!=='Rain'&&weather!=='Monsoon')return
    const amount=weather==='Monsoon'?760:weather==='Northern Lights'?96:310
    g.fillStyle='#ffffffce';g.strokeStyle='#deecff82';g.beginPath()
    for(let i=0;i<amount;i++){
      const [u,v,s]=rain[i]
      const x=((u+clock*(snow?.014:.1)*s)%1)*w,y=((v+clock*(snow?.13:1.35)*s)%1)*h
      if(snow){g.moveTo(x+s*1.9,y);g.arc(x,y,s*1.9,0,Math.PI*2)}
      else{g.moveTo(x,y);g.lineTo(x-4*s,y-18*s)}
    }
    if(snow)g.fill()
    else g.stroke()
  }
  function render(){
    const drive=mode==='Drive',fall=mode==='Free fall',chute=mode==='Parachute'
    const pitchNow=fall?1.02:pitch
    const firstPerson=mode==='Fly'||mode==='Walk'
    const range=firstPerson?0:drive?8.6:chute?9:7
    const altitude=firstPerson?1.66:chute?2.76:drive?1.21:1.14
    let back=range*Math.cos(pitchNow)
    let x,z
    do{
      x=player.x-back*Math.sin(yaw);z=player.z+back*Math.cos(yaw)
      if(firstPerson||(!map&&player.y>305)||!blocked(x,z,13.7))break
      back-=.32
    }while(back>1.5)
    const y=player.y+Math.max(.58,altitude+back*Math.tan(pitchNow))
    draw.begin(x,y,z,yaw,pitchNow,sky)
    if(!map)draw.cache?.(null,()=>{})
    if(map){
      map.scene(player,yaw)
      if(player.y<200)for(const t of map.traffic){
        const along=(clock*8+t.off)%t.len
        const tx=t.x+t.dx*along-t.dz*t.width*.23,tz=t.z+t.dz*along+t.dx*t.width*.23
        const dist=(tx-player.x)**2+(tz-player.z)**2
        if(dist>140**2||dist<5**2||!draw.visible(tx,1,tz,4))continue
        const paint=Math.floor(t.off)%4
        car(draw,{x:tx,y:0,z:tz},Math.atan2(t.dx,-t.dz),trafficPaint[paint],paint===0,dist<45**2)
      }
    }else if(city){
      land.city(player,weather==='Winter',yaw)
      for(let i=0;i<48;i++){
        const lane=Math.round(player.x/96)+i%3-1
        const side=i%2?1:-1
        const z=((i*83+clock*side*9+655)%1310)-655
        if(Math.abs(z-player.z)>210||Math.abs(z-player.z)<7&&lane===Math.round(player.x/96))continue
        const tx=96*lane-side*5.8
        if(draw.visible(tx,1,z,4))car(draw,{x:tx,y:0,z},side>0?Math.PI:0,trafficPaint[i%4],i%4===0)
      }
    }else land.wild(player,lunar)
    if(player.y<2){
      const shadow=lunar?rgb(56,55,60):city?rgb(46,52,60):rgb(108,142,174)
      const size=drive?1.26:.36
      const point=a=>{
        const lateral=Math.cos(a)*size,along=Math.sin(a)*size*(drive?2.04:1.48)
        return [player.x+lateral*Math.cos(yaw)-along*Math.sin(yaw),.049,player.z+lateral*Math.sin(yaw)+along*Math.cos(yaw)]
      }
      const mid=[player.x,.049,player.z]
      for(let i=0;i<16;i++)draw.face(point(i*Math.PI/8),point((i+1)*Math.PI/8),mid,mid,shadow)
    }
    showCoupe=false
    if(drive){
      if(!draw.vehicle?.(player,yaw)){
        if(images.coupe&&pitch<.46)showCoupe=true
        else car(draw,player,yaw,rgb(34,114,206),false,true)
      }
    }else if(!firstPerson)person(draw,player,yaw,mode,Math.abs(velocity)>.1?Math.sin(distance*2.3):0)
    const dense=['Monsoon','Rain','Winter','Snowfall'].includes(weather)
    const fog=lunar?rgb(41,41,49):weather==='Northern Lights'?rgb(29,62,94):rgb(199,220,238)
    draw.end(fog,(lunar?.0004:dense?.005:.00185)/(1+Math.max(0,player.y-300)*.0016))
    weatherEffects()
    const caption=mode+'  ·  '+(drive?Math.round(Math.abs(velocity)*3.6)+' km/h':Math.round(player.y)+' m')
    const stats=byId('stats')
    if(stats.textContent!==caption)stats.textContent=caption
  }
  function loop(now){
    if(!running)return
    const dropping=mode==='Free fall'||mode==='Parachute'
    const dt=Math.min(dropping ? .5 : .18,(now-last)/1000)
    last=now
    if(!byId('manual').open&&document.activeElement!==byId('query')){
      clock+=dt
      const steps=Math.ceil(dt/.04)
      for(let i=0;i<steps;i++)simulate(dt/steps)
      if(!running)return
      stream?.update(player)
      const active=changed||velocity!==0||mode!=='Fly'&&player.y>0||Object.values(keys).some(Boolean)||city&&player.y<200||!['Clear','Summer'].includes(weather)
      if(active){
        const startTime=performance.now()
        render()
        draw.adapt(performance.now()-startTime)
        changed=false
      }
    }else resetKeys()
    frameId=requestAnimationFrame(loop)
  }
  function stop(){
    running=false
    stream?.stop()
    stream=null
    cancelAnimationFrame(frameId)
    resetKeys()
  }
  function install(data){
    if(data!==loadedData||!map){
      map=data?buildMap(data,draw,land.fronts,land.shops,land.tree):null
      loadedData=data
    }
    changed=true
    byId('credits').hidden=!city
    byId('credits').innerHTML=!map?'Simulated district':data.ny?'NYC Open Data · Midtown':'<a href="https://openfreemap.org/" target="_blank">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a>'
    if(data?.filled)byId('credits').append(' · Simulated infill')
  }
  function start(place,climate,data){
    stop()
    lunar=place.id==='moon'
    city=!lunar&&place.id!=='pole'
    player={x:place.x??0,y:lunar?0:525,z:place.z??0}
    yaw=0
    install(data)
    offline=false
    if(city){
      if(map)landing()
      stream=streaming(place,district=>{
        install(district)
        if(offline)toast('Local map restored')
        offline=false
        if((mode==='Walk'||mode==='Drive')&&blocked(player.x,player.z,9)){
          const spot=map.nearest(player.x,player.z)
          if(Math.hypot(player.x-spot.x,player.z-spot.z)<30){
            player.x=spot.x;player.z=spot.z
          }
        }
      },()=>{
        if(!offline)toast('Map connection lost · Retrying')
        offline=true
      })
    }
    if(map&&data.partial)toast('Some local map tiles could not load')
    if(city&&!map)toast('Live map unavailable · Simulated district')
    setWeather(climate)
    change(lunar?'Walk':'Free fall')
    running=true
    last=performance.now()
    render()
    frameId=requestAnimationFrame(loop)
  }
  return {start,stop,setWeather,mode:change,speed:pct=>speed=pct/100}
}
