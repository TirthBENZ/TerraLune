const canvas = document.querySelector('#space')
const ctx = canvas.getContext('2d')
const satellite = document.querySelector('#satImg')
const pin = document.querySelector('#pin')
const stars = document.createElement('canvas')
const globe = document.createElement('canvas')
const rad = Math.PI / 180
const clamp = (n,a,b)=>Math.max(a,Math.min(b,n))
let lat=26, lon=-96, zoom=1, light=0, place, maps, moon, centerX,centerY,radius
let drag, timer, previousSatellite

async function texture(name,w){
  const img = new Image()
  img.src = name
  await img.decode()
  const sheet = document.createElement('canvas')
  sheet.width=w
  sheet.height=w/2
  const c=sheet.getContext('2d')
  c.drawImage(img,0,0,w,w/2)
  return c.getImageData(0,0,w,w/2).data
}
function glow(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,'transparent')
  c.fillStyle=g
  c.fillRect(x-r,y-r,r*2,r*2)
}
function sky(){
  const w=stars.width=canvas.width, h=stars.height=canvas.height
  const c=stars.getContext('2d')
  c.fillStyle='#02050c'
  c.fillRect(0,0,w,h)
  let seed=183
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  c.globalCompositeOperation='lighter'
  for(let i=0;i<740;i++){
    const x=rand()*w
    const y=h*(.81-.62*x/w+(rand()+rand()+rand()-1.5)*.36)
    glow(c,x,y,(.014+rand()*.16)*h,rand()<.5?'#0e2a620a':'#40426306')
  }
  for(let i=0;i<w*h/166;i++){
    const x=rand()*w, y=rand()*h
    const size=.34+Math.pow(rand(),13)*1.6
    c.globalAlpha=.18+rand()*.8
    c.fillStyle=rand()<.75?'#cfddff':'#fff6d7'
    c.fillRect(x,y,size,size)
    if(size>1.83) glow(c,x,y,7,'#789fea9c')
  }
  c.globalAlpha=1
}
// Inverse orthographic projection, with a diffuse sun and a twilight band.
function sphere(target,size,isMoon,latitude,longitude,phase){
  target.width=target.height=size
  const c=target.getContext('2d')
  const frame=c.createImageData(size,size), out=frame.data
  const [day,night,cloud]=maps
  const ct=Math.cos(latitude*rad),st=Math.sin(latitude*rad)
  const width=isMoon?1024:4096
  const sunZ=[.19,1,-.95][phase]
  for(let j=0;j<size;j++){
    const y=1-(2*j+1)/size
    const span=Math.sqrt(1-y*y)
    const first=Math.floor(size*(1-span)*.5)
    for(let i=first;i<size-first;i++){
      const x=(2*i+1)/size-1
      const z2=1-x*x-y*y
      if(z2<=0) continue
      const z=Math.sqrt(z2)
      const u=(width*(1.5+longitude/360+Math.atan2(x,z*ct-y*st)/(2*Math.PI))) & (width-1)
      const v=clamp(Math.floor(width*(.25-Math.asin(clamp(y*ct+z*st,-1,1))/(2*Math.PI))),0,width/2-1)
      const p=4*(u+v*width), k=4*(j*size+i)
      const side=-.87*x+.46*y
      const exposure=side*(phase===0?1:.38)+z*sunZ
      if(isMoon){
        const gain=.14+1.32*Math.sqrt(Math.max(0,exposure+.12))
        out[k]=moon[p]*gain
        out[k+1]=moon[p+1]*gain
        out[k+2]=moon[p+2]*gain*1.03
      }else{
        const daylight=clamp(exposure*4+.55,0,1)
        const gain=(.32+Math.sqrt(Math.max(0,exposure))*.84)*daylight
        const clouds=cloud[p+3]*.00365
        const land=(1-clouds)*gain
        const white=clouds*(253*gain+11)
        const dim=1-daylight
        const lights=Math.max(0,night[p]-13)*dim*1.85
        const rim=(1-z)**3
        const air=(.26+.74*daylight)*(rim*175+32*(1-z))
        out[k]=day[p]*land+white+lights+3+air*.38
        out[k+1]=day[p+1]*land+white+lights*.73+8+air*.81
        out[k+2]=day[p+2]*land*1.12+white+lights*.37+16+air*1.5+rim*36
      }
      out[k+3]=Math.min(255,z2*size*100)
    }
  }
  c.putImageData(frame,0,0)
}
function draw(fast=false){
  if(!place)return
  const w=innerWidth,h=innerHeight, narrow=w<720, lunar=place.id==='moon'
  radius=Math.min(w*(narrow?.43:.34),h*(narrow?.30:.397))*zoom
  centerX=w*(narrow?.48:.515)
  centerY=h*(narrow?.425:.50)
  ctx.setTransform(1,0,0,1,0,0)
  ctx.drawImage(stars,0,0)
  const d=canvas.width/w
  ctx.scale(d,d)
  if(!maps)return
  if(previousSatellite!==lunar){
    sphere(satellite,256,!lunar,21,-25,0)
    previousSatellite=lunar
  }
  const size=Math.round(Math.min(fast?440:1900,radius*2*d))
  sphere(globe,size,lunar,lat,lon,light)
  const r=radius
  ctx.save()
  ctx.globalCompositeOperation='lighter'
  glow(ctx,centerX-r*.62,centerY-r*.46,r*1.05,lunar?'#65728c55':'#1d67e848')
  if(!lunar){
    const halo=ctx.createRadialGradient(centerX,centerY,r*.992,centerX,centerY,r*1.23)
    halo.addColorStop(0,'#68c9ffb0')
    halo.addColorStop(.063,'#268bff61')
    halo.addColorStop(.28,'#1764e721')
    halo.addColorStop(1,'transparent')
    ctx.fillStyle=halo
    ctx.fillRect(centerX-r*1.3,centerY-r*1.3,r*2.6,r*2.6)
  }
  ctx.restore()
  ctx.drawImage(globe,centerX-r,centerY-r,r*2,r*2)
  const a=(place.lon-lon)*rad,b=place.lat*rad,t=lat*rad
  const px=centerX+r*Math.cos(b)*Math.sin(a)
  const py=centerY-r*(Math.sin(b)*Math.cos(t)-Math.cos(b)*Math.cos(a)*Math.sin(t))
  pin.hidden=Math.sin(b)*Math.sin(t)+Math.cos(b)*Math.cos(t)*Math.cos(a)<0 || px<35 || px>w-35 || py<80 || py>h-40
  pin.style.left=px+'px'
  pin.style.top=py+'px'
}
function update(){
  draw(true)
  clearTimeout(timer)
  timer=setTimeout(()=>draw(),130)
}
function resize(){
  const d=Math.min(2,devicePixelRatio)
  canvas.width=innerWidth*d
  canvas.height=innerHeight*d
  sky()
  draw()
}
export function focusPlace(next){
  place=next
  lat=next.id==='pole'?72:clamp(next.lat-14,-89,89)
  lon=next.lon-19
  zoom=1
  update()
}
export function initialize(next){
  place=next
  resize()
  addEventListener('resize',resize)
  Promise.all([texture('earth.jpg',4096),texture('night.jpg',4096),texture('atmosphere.png',4096),texture('moon.jpg',1024)]).then(images=>{
    moon=images.pop()
    maps=images
    draw()
  })
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY]
  }
  canvas.onpointermove=e=>{
    if(!drag)return
    lon=(lon-(e.clientX-drag[0])*62/radius)%360
    lat=clamp(lat+(e.clientY-drag[1])*62/radius,-90,90)
    drag=[e.clientX,e.clientY]
    update()
  }
  canvas.onlostpointercapture=()=>drag=null
  const scale=amount=>{zoom=clamp(zoom*amount,.53,3);update()}
  canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.0015))}
  document.querySelector('#plus').onclick=()=>scale(1.25)
  document.querySelector('#minus').onclick=()=>scale(.8)
  document.querySelector('#center').onclick=()=>focusPlace(place)
  document.querySelector('#sun').onclick=()=>{light=(light+1)%3;draw()}
}
