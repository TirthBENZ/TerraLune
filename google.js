const el=id=>document.getElementById(id)
export function googleFlight(destination){
  const dialog=el('connect'), status=el('connection'), view=el('googleView')
  let request,flight,position,pressed={}
  function exit(){
    cancelAnimationFrame(flight)
    view.hidden=true
    el('googleScene').replaceChildren()
    pressed={}
  }
  function failure(){
    exit()
    if(!dialog.open)dialog.showModal()
    status.textContent='Google 3D could not load. Check your key, website restrictions and WebGL support, then refresh to retry.'
  }
  function script(key){
    return new Promise((resolve,reject)=>{
      const source=document.createElement('script')
      const query=new URLSearchParams({key,v:'weekly',loading:'async',callback:'mapsReady'})
      window.mapsReady=resolve
      window.gm_authFailure=failure
      source.src='https://maps.googleapis.com/maps/api/js?'+query
      source.onerror=reject
      document.head.append(source)
      setTimeout(()=>reject(Error('Timeout')),16000)
    })
  }
  async function show(){
    try{
      const {Map3DElement}=await window.google.maps.importLibrary('maps3d')
      const {lat,lon}=destination()
      position=new Map3DElement({mode:'SATELLITE',center:{lat,lng:lon,altitude:0},range:1300,tilt:55,heading:25})
      position.addEventListener('gmp-error',failure,{once:true})
      dialog.close()
      view.hidden=false
      el('googleScene').replaceChildren(position)
      let time=performance.now()
      function move(now){
        if(view.hidden)return
        const dt=Math.min(.1,(now-time)/1000)
        time=now
        const delta=(a,b)=>Number(!!pressed[a])-Number(!!pressed[b])
        const turn=delta('KeyD','KeyA'),forward=delta('KeyW','KeyS'),rise=delta('Space','KeyQ')
        if(turn)position.heading=(position.heading+turn*dt*60+360)%360
        if(rise)position.range=Math.max(40,Math.min(5000000,position.range*Math.exp(dt*rise)))
        if(forward){
          const {lat,lng,altitude}=position.center
          const step=position.range*dt*forward/180000
          const a=position.heading*Math.PI/180
          position.center={lat:Math.max(-89.95,Math.min(89.95,lat+Math.cos(a)*step)),lng:lng+Math.sin(a)*step/Math.max(.03,Math.cos(lat*Math.PI/180)),altitude}
        }
        flight=requestAnimationFrame(move)
      }
      flight=requestAnimationFrame(move)
    }catch{failure()}
  }
  el('photo').onclick=()=>{
    if(window.google?.maps?.importLibrary){show();return}
    dialog.showModal()
  }
  el('dismiss').onclick=()=>dialog.close()
  el('back').onclick=exit
  el('keyForm').onsubmit=async e=>{
    e.preventDefault()
    if(request)return
    status.textContent='Connecting to Google Maps…'
    const field=el('mapKey')
    request=script(field.value.trim())
    field.value=''
    try{await request;if(dialog.open)await show()}catch{failure()}
    finally{request=null}
  }
  addEventListener('keydown',e=>{
    if(view.hidden)return
    if(e.code==='Escape')exit()
    else{pressed[e.code]=true;if(e.code==='Space')e.preventDefault()}
  })
  addEventListener('keyup',e=>pressed[e.code]=false)
  addEventListener('blur',()=>pressed={})
}
