// The player moves in metres in a local tangent plane. Rebase around each new tile
// center when the next district is ready, retaining heading, height and speed.
export function offset(origin,x,z){
  const lat=Math.max(-85,Math.min(85,origin.lat-z/111319.49))
  const degrees=x/(111319.49*Math.cos(origin.lat*Math.PI/180))
  return {lat,lon:(origin.lon+degrees+540)%360-180,id:'global'}
}
export function streaming(origin,accept,onError){
  let worker,active=false,nextTry=0,pending,shiftX=0,shiftZ=0
  function stop(){
    worker?.terminate()
    worker=null
    active=false
  }
  function retry(){
    stop()
    nextTry=performance.now()+4500
    onError()
  }
  function update(player){
    const x=player.x+shiftX,z=player.z+shiftZ
    if(active||performance.now()<nextTry||Math.max(Math.abs(x),Math.abs(z))<325)return
    active=true
    const dx=Math.round(x/128)*128,dz=Math.round(z/128)*128
    pending={dx,dz,location:offset(origin,dx,dz)}
    if(!worker){
      try{worker=new Worker(new URL('./district.js',import.meta.url),{type:'module'})}
      catch{retry();return}
      worker.onerror=retry
      worker.onmessage=({data})=>{
        if(!data.ok){retry();return}
        active=false
        const {dx,dz,location}=pending
        const x=player.x+shiftX,z=player.z+shiftZ
        if(Math.hypot(x-dx,z-dz)>Math.hypot(x,z))return
        player.x=x-dx
        player.z=z-dz
        shiftX=shiftZ=0
        accept(data.result)
        origin=location
      }
    }
    worker.postMessage(pending.location)
  }
  function shift(dx,dz){shiftX+=dx;shiftZ+=dz}
  return {update,stop,shift}
}

export function move(player,dx,dz,blocked,margin){
  const x=player.x+dx,z=player.z+dz
  if(!blocked(x,z,margin)){
    player.x=x;player.z=z
    return true
  }
  if(Math.abs(dx)>.001&&!blocked(x,player.z,margin)){player.x=x;return true}
  if(Math.abs(dz)>.001&&!blocked(player.x,z,margin)){player.z=z;return true}
  return false
}
