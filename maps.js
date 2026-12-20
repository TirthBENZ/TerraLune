import {decode,triangulate} from './geo.js'
import {surface,rgb,shade} from './render.js'

const widths={motorway:16,trunk:16,primary:14,secondary:11,tertiary:9,minor:7,service:5,busway:7,residential:7}
const range=820
const rad=Math.PI/180
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const nearby=([x,z])=>Math.abs(x)<range&&Math.abs(z)<range

export async function loadMap(place){
  if(place.id==='moon'||place.id==='pole')return null
  if(place.id==='city'||place.id==='park'){
    const raw=await (await fetch('midtown.json')).json()
    const dx=(place.lon+73.9857)*84390,dz=(40.7484-place.lat)*111050
    for(const list of Object.values(raw)){
      for(const [,points] of list)for(const p of points){p[0]-=dx;p[1]-=dz}
    }
    return {...raw,ny:true}
  }
  const latitude=clamp(place.lat,-85,85)*rad
  const tx=(place.lon+180)/360*16384,ty=(1-Math.asinh(Math.tan(latitude))/Math.PI)*8192
  const scale=40075016.69*Math.cos(latitude)/16384
  const data={buildings:[],roads:[],areas:[]}
  const tasks=[]
  async function tile(x,y){
    const res=await fetch('https://tiles.openfreemap.org/planet/latest/14/'+((x+16384)%16384)+'/'+y+'.pbf',{signal:AbortSignal.timeout(8500)})
    if(!res.ok)throw Error('Map tile unavailable')
    const {layers}=decode(new Uint8Array(await res.arrayBuffer()))
    for(const name of ['building','transportation','water','landuse','landcover','park']){
      const layer=layers[name]
      if(!layer)continue
      for(let i=0;i<layer.length;i++){
        const feature=layer.feature(i),props=feature.properties
        const road=name==='transportation'
        if(road&&(!widths[props.class]||feature.type!==2||props.brunnel==='tunnel'))continue
        if(!road&&feature.type!==3)continue
        if((name==='landuse'||name==='landcover')&&!['grass','wood','park','forest','garden','cemetery','recreation_ground'].includes(props.class))continue
        for(const line of feature.loadGeometry()){
          const points=line.map(p=>[(x+p.x/feature.extent-tx)*scale,(y+p.y/feature.extent-ty)*scale])
          if(!road)points.pop()
          if(points.length<(road?2:3))continue
          if(road)data.roads.push([widths[props.class],points])
          else if(name==='building'){
            if(points.some(nearby))data.buildings.push([clamp(Number(props.render_height)||6,3,850),points])
          }else data.areas.push([name==='water'?'water':'park',points])
        }
      }
    }
  }
  const r=Math.min(.72,range/scale)
  for(let x=Math.floor(tx-r);x<=Math.floor(tx+r);x++)
    for(let y=Math.floor(ty-r);y<=Math.floor(ty+r);y++)tasks.push(tile(x,y))
  const finished=await Promise.allSettled(tasks)
  if(finished.every(t=>t.status==='rejected'))throw Error('No map data')
  return {...data,partial:finished.some(t=>t.status==='rejected')}
}
function nearest(x,z,roads){
  let best=Infinity,spot={x,z,yaw:0}
  for(const [width,line] of roads){
    for(let k=1;k<line.length;k++){
      const [ax,az]=line[k-1],[bx,bz]=line[k],dx=bx-ax,dz=bz-az
      const len=dx*dx+dz*dz
      if(len<1)continue
      const t=clamp(((x-ax)*dx+(z-az)*dz)/len,0,1)
      const sx=ax+t*dx,sz=az+t*dz
      const score=(x-sx)**2+(z-sz)**2+(width<7?300:0)
      if(score<best){
        best=score
        spot={x:sx,z:sz,yaw:Math.atan2(dx,-dz)+(dz>0?Math.PI:0)}
      }
    }
  }
  return spot
}
// Fill unmapped street frontage only in dense urban street networks.
// A separate occupancy mask protects roads, water, parks and known buildings.
function addFrontage(data,random){
  if(data.ny||data.filled||data.buildings.length>1800)return
  const roads=data.roads.filter(([width,line])=>width>=6&&line.some(nearby))
  if(roads.length<65)return
  const mask=typeof document==='undefined'?new OffscreenCanvas(1024,1024):document.createElement('canvas')
  mask.width=mask.height=1024
  const g=mask.getContext('2d',{willReadFrequently:true})
  g.translate(512,512);g.scale(.5,.5)
  function trace(points){
    g.beginPath()
    for(const [x,z] of points)g.lineTo(x,z)
  }
  for(const [,line] of [...data.areas,...data.buildings]){trace(line);g.fill()}
  g.lineCap=g.lineJoin='round'
  for(const [width,line] of data.roads){trace(line);g.lineWidth=width+4;g.stroke()}
  const occupied=g.getImageData(0,0,1024,1024).data
  const cell=(x,z)=>(Math.round(z*.5+512)*1024+Math.round(x*.5+512))*4+3
  let count=0
  for(const [width,line] of roads){
    for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[u,v]=line[i],d=Math.hypot(u-x,v-z)
      if(d<16)continue
      const dx=(u-x)/d,dz=(v-z)/d
      for(let t=9;t<d-6;t+=18){
        for(const side of [-1,1]){
          const cx=x+t*dx+side*dz*(width/2+12),cz=z+t*dz-side*dx*(width/2+12)
          if(!nearby([cx,cz])||random()<.16)continue
          let free=true
          for(let a=-7;a<=7&&free;a+=2)for(let b=-7;b<=7;b+=2){
            if(occupied[cell(cx+dx*a+dz*b,cz+dz*a-dx*b)]){free=false;break}
          }
          if(!free)continue
          for(let a=-8;a<=8;a++)for(let b=-8;b<=8;b++)occupied[cell(cx+a,cz+b)]=255
          const corners=[[-7,-7],[7,-7],[7,7],[-7,7]].map(([a,b])=>[cx+dx*a+dz*b,cz+dz*a-dx*b])
          data.buildings.push([6+Math.floor(random()**2*9)*3,corners])
          if(++count>=1150){data.filled=count;return}
        }
      }
    }
  }
  data.filled=count
}
function groundMap(data,blocks,gpu,center){
  const span=center?80:2048
  const ox=center?.x||0,oz=center?.z||0
  const roads=data.roads.filter(([,line])=>{
    if(!center)return line.some(nearby)
    for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[u,v]=line[i]
      if(Math.min(x,u)<ox+58&&Math.max(x,u)>ox-58&&Math.min(z,v)<oz+58&&Math.max(z,v)>oz-58)return true
    }
    return false
  })
  return surface(center?1024:gpu?4096:2048,(g,n)=>{
    g.fillStyle='#adaaa3';g.fillRect(0,0,n,n)
    g.translate(n/2,n/2);g.scale(n/span,n/span);g.translate(-ox,-oz)
    g.lineJoin='round';g.lineCap='round'
    function path(line){
      g.beginPath()
      for(const [x,z] of line)g.lineTo(x,z)
    }
    for(const [type,line] of data.areas){
      g.fillStyle=type==='water'?'#406982':'#66834c';path(line);g.fill()
    }
    for(let layer=0;layer<4;layer++)for(const [width,line] of roads){
      g.strokeStyle=['#989790','#c3c1ba','#454950',width>11?'#ebbf6d':'#ddddce'][layer]
      g.lineWidth=[width+6,width+5,width,center?.15:.36][layer]
      g.setLineDash(layer===3?[3,5]:[])
      path(line);g.stroke()
      if(layer===3&&center&&width>=7){
        g.setLineDash([])
        for(let i=1;i<line.length;i++){
          const [x,z]=line[i-1],[u,v]=line[i]
          const len=Math.hypot(u-x,v-z)
          if(len<5)continue
          g.save();g.translate(x,z);g.rotate(Math.atan2(v-z,u-x))
          for(const side of [-1,1]){
            const edge=width*side*.5
            g.fillStyle='#252833a3';g.fillRect(0,edge-.09,len,.18)
            g.fillStyle='#e3e1dac7';g.fillRect(0,edge+.13*side,len,.095)
            g.fillStyle='#efe9d9bf';g.fillRect(3,edge-.51*side,len-6,.11)
            g.fillStyle='#49494360'
            for(let d=1.7;d<len;d+=2.4)g.fillRect(d,edge+.18*side,.045,side*2.25)
            g.fillStyle='#10162029'
            for(const lane of [-.84,.84])g.fillRect(0,edge*.48+lane,len,.18)
            g.fillStyle='#24252a'
            for(let a=14;a<len;a+=29){
              g.fillRect(a,edge-.3*side,.78,.26*side)
              g.fillStyle='#696865'
              for(let b=0;b<9;b++)g.fillRect(a+.085*b,edge-.28*side,.028,.22*side)
              g.fillStyle='#24252a'
            }
          }
          g.restore()
        }
      }
      if(layer===3&&width>=9){
        g.setLineDash([])
        const [x,z]=line[0],[u,v]=line[1]
        g.save();g.translate(x,z);g.rotate(Math.atan2(v-z,u-x))
        g.fillStyle='#d8d7d2'
        for(let t=-width/2+1;t<width/2;t+=1.25)g.fillRect(9,t,3,.64)
        g.restore()
      }
    }
    g.setLineDash([])
    // Project roof outlines onto the pavement from a common sun direction.
    g.fillStyle='rgba(12,30,54,.34)'
    for(const b of blocks){
      if(center&&Math.hypot(b.x-ox,b.z-oz)>b.r+65+b.h*.46)continue
      const dx=b.h*.39,dz=b.h*.23
      const points=b.line
      g.beginPath()
      for(let i=0;i<points.length;i++){
        const [x,z]=points[i],[u,v]=points[(i+1)%points.length]
        if(b.winding*((u-x)*dz-(v-z)*dx)>0)continue
        g.moveTo(x,z);g.lineTo(x+dx,z+dz);g.lineTo(u+dx,v+dz);g.lineTo(u,v);g.closePath()
      }
      g.fill()
    }
    if(center){
      for(const [x,z] of data.trees){
        if(Math.abs(x-ox)>46||Math.abs(z-oz)>46)continue
        const blur=g.createRadialGradient(x+2,z+1,0,x+2,z+1,3)
        blur.addColorStop(0,'#1b21366b');blur.addColorStop(.7,'#16203741');blur.addColorStop(1,'#16203700')
        g.fillStyle=blur;g.fillRect(x-1,z-2,6,6)
      }
      const bitmap=g.getImageData(0,0,n,n)
      const px=bitmap.data
      let seed=71
      for(let i=0;i<px.length;i+=4){
        seed=(Math.imul(seed,1664525)+1013904223)|0
        const noise=seed>>28
        px[i]+=noise;px[i+1]+=noise;px[i+2]+=noise
      }
      g.putImageData(bitmap,0,0)
    }
  })
}
function inside(x,z,line){
  let hit=false
  for(let i=0,j=line.length-1;i<line.length;j=i++){
    const [a,b]=line[i],[c,d]=line[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit
  }
  return hit
}
export function prepareDistrict(data,gpu){
  const blocks=[],grid=new Map(),trees=[],traffic=[]
  const cell=(x,z)=>Math.floor(x/32)*512+Math.floor(z/32)
  let seed=141
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  addFrontage(data,random)
  for(const [h,line] of data.buildings){
    if(!line.some(nearby)||h<=2)continue
    const xs=line.map(p=>p[0]),zs=line.map(p=>p[1])
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs)
    const x=(minX+maxX)/2,z=(minZ+maxZ)/2
    const r=Math.hypot(maxX-minX,maxZ-minZ)/2
    if(r<1||r>450)continue
    const roof=triangulate(line.flat())
    const block={x,z,h,line,roof,r,style:Math.abs(Math.round((maxX-minX)*3+(maxZ-minZ)*5+h*2+line.length))%9,color:shade(rgb(151,150,146),.7+.5*random())}
    let winding=0,axis=0,longest=0
    for(let i=0;i<line.length;i++){
      const [a,b]=line[i],[u,v]=line[(i+1)%line.length]
      winding+=a*v-u*b
      const edge=(u-a)**2+(v-b)**2
      if(edge>longest){longest=edge;axis=Math.atan2(v-b,u-a)}
    }
    const c=Math.cos(axis),s=Math.sin(axis)
    const along=line.map(([a,b])=>a*c+b*s),across=line.map(([a,b])=>b*c-a*s)
    block.width=Math.max(...along)-Math.min(...along)
    block.length=Math.max(...across)-Math.min(...across)
    block.axis=axis
    block.winding=Math.sign(winding)
    blocks.push(block)
    for(let a=minX-2;a<maxX+35;a+=32)for(let b=minZ-2;b<maxZ+35;b+=32){
      const key=cell(a,b)
      if(!grid.has(key))grid.set(key,[])
      grid.get(key).push(block)
    }
  }
  const pavement=groundMap(data,blocks,gpu)
  const blocked=(x,z)=>grid.get(cell(x,z))?.some(b=>inside(x,z,b.line))
  for(const [width,line] of data.roads){
    if(width<6)continue
    for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[u,v]=line[i],len=Math.hypot(u-x,v-z)
      if(!nearby([x,z])||len<26)continue
      const dx=(u-x)/len,dz=(v-z)/len
      for(let t=13;t<len-10;t+=22){
        const side=(width*.5+1.65)*(random()>.5?1:-1)
        const tx=x+t*dx+dz*side,tz=z+t*dz-dx*side
        if(!blocked(tx,tz,0))trees.push([tx,tz])
      }
      if(len>43)traffic.push({x,z,dx,dz,width,len,off:random()*len})
    }
  }
  return {blocks,grid,trees,traffic,pavement,areas:data.areas,roads:data.roads,filled:data.filled,partial:data.partial,ny:data.ny}
}
export function buildMap(data,draw,fronts,shops,tree){
  const {blocks,grid,trees,traffic,pavement,roads,areas}=data.pavement?data:prepareDistrict(data,!!draw.cache)
  function roofAt(x,z){
    const items=grid.get(Math.floor(x/32)*512+Math.floor(z/32))
    let highest=0
    if(items)for(const b of items)if(b.h>highest&&inside(x,z,b.line))highest=b.h
    return highest
  }
  function blocked(x,z,y){const height=roofAt(x,z);return height>0&&y<height+1}
  function model(block,player,fast){
    const {x,z,h,r,roof,line,style,color}=block
    const rangeSq=(x-player.x)**2+(z-player.z)**2
    const near=rangeSq<135**2&&player.y<150
    const distanceSq=rangeSq+Math.max(player.y-h,0)**2
    const front=fronts[style]
    const wall=fast?front:distanceSq>190**2?front.far||front:distanceSq>45**2?front.mid||front:front
    if(!fast){
      if(!draw.visible(x,h/2,z,r+h*.5))return
      if(rangeSq>Math.max(260+player.y,h*4.2)**2&&player.y<290)return
      if(rangeSq>180**2||player.y>180){
        if(h<13&&rangeSq>440**2)return
        draw.box(x,0,z,block.width,h,block.length,wall,color,block.axis)
        return
      }
    }
    const base=h>9&&(fast||near)?4:0
    if(fast||player.y+10>h){
      for(let i=0;i<roof.length;i+=3){
        const pt=n=>[line[roof[i+n]][0],h,line[roof[i+n]][1]]
        draw.face(pt(0),pt(1),pt(2),pt(2),color)
      }
    }
    for(let i=0;i<line.length;i++){
      const [a,b]=line[i],[u,v]=line[(i+1)%line.length]
      if(!fast&&block.winding*((u-a)*(player.z-b)-(v-b)*(player.x-a))>0)continue
      const length=Math.hypot(u-a,v-b)
      if(length<.2)continue
      const material=fast||near||Math.hypot(a-player.x,b-player.z)<400?wall:shade(color,.88+.16*(u-a)/length)
      draw.face([a,h,b],[u,h,v],[u,base,v],[a,base,b],material,Math.max(.25,length/22),Math.max(1/6,Math.round((h-base)/3.6)/6))
      if(base&&length>3&&(fast||near)){
        const dx=block.winding*(v-b)*.27/length,dz=block.winding*(a-u)*.27/length
        draw.face([a+dx,base+.24,b+dz],[u+dx,base+.24,v+dz],[u+dx,base,v+dz],[a+dx,base,b+dz],rgb(72,71,69))
        draw.face([a+dx,base,b+dz],[u+dx,base,v+dz],[u,base,v],[a,base,b],rgb(42,47,51))
      }
      if(base)draw.face([a,base,b],[u,base,v],[u,0,v],[a,0,b],shops[style%5],Math.max(1,Math.round(length/16)),1)
    }
  }
  // Keep a light, distant skyline outside the detailed street model.
  const skyline=[]
  if(blocks.length>320){
    const scale=Math.min(1,blocks.reduce((n,b)=>n+b.h,0)/blocks.length/34)
    let seed=582
    const rand=()=> (seed=seed*16807%2147483647)/2147483647
    for(let i=0;i<590;i++){
      const angle=rand()*6.2832
      const x=Math.cos(angle),z=Math.sin(angle)
      const radius=(840+rand()*770)/Math.max(Math.abs(x),Math.abs(z))
      const height=scale*(14+rand()**3*170)
      skyline.push({x:x*radius,z:z*radius,height,style:Math.floor(rand()*fronts.length)})
    }
  }
  let sorted,patch
  function scene(player,yaw){
    if(player.y<25&&(!patch||Math.max(Math.abs(player.x-patch.x),Math.abs(player.z-patch.z))>19)){
      const center={x:Math.round(player.x/16)*16,z:Math.round(player.z/16)*16}
      const mat=groundMap({roads,areas,trees},blocks,false,center)
      mat.local=true
      patch={...center,mat}
    }
    const staticMap=()=>{
      draw.floor(0,0,0,2048,2048,pavement)
      if(!draw.cache&&patch&&player.y<25)draw.floor(patch.x,patch.z,.018,80,80,patch.mat)
      if(!draw.cache&&player.y>120)draw.floor(0,0,-.5,18432,18432,pavement,9)
      if(!draw.cache&&(!sorted||Math.hypot(player.x-sorted.x,player.z-sorted.z)>40)){
        sorted={x:player.x,z:player.z}
        for(const b of blocks)b.distance=(b.x-player.x)**2+(b.z-player.z)**2
        blocks.sort((a,b)=>a.distance-b.distance)
      }
      for(const block of blocks)model(block,player,!!draw.cache)
    }
    if(draw.cache)draw.cache(pavement,staticMap)
    else draw.staticScene(pavement,staticMap)
    if(draw.cache){
      if(patch&&player.y<25)draw.floor(patch.x,patch.z,.018,80,80,patch.mat)
      if(player.y>120)draw.floor(0,0,-.5,18432,18432,pavement,9)
    }
    if(player.y>75&&player.y<1500){
      for(const b of skyline){
        if(!draw.visible(b.x,b.height/2,b.z,b.height*.6+35))continue
        draw.box(b.x,0,b.z,52,b.height,56,fronts[b.style].far||fronts[b.style],rgb(135,142,151),b.style*.4)
      }
    }
    if(player.y>18){
      for(const b of blocks){
        if(b.width<10||b.length<10||player.y<b.h-12||b.h<8||(b.x-player.x)**2+(b.z-player.z)**2>340**2)continue
        if(!draw.visible(b.x,b.h,b.z,9)||!inside(b.x,b.z,b.line))continue
        const width=Math.min(b.width*.36,8)
        draw.box(b.x,b.h,b.z,width,2.1,4,rgb(103,104,105),rgb(177,177,170),b.axis)
        draw.box(b.x,b.h+2.1,b.z,width*.76,.22,2.3,rgb(72,76,81),rgb(66,69,72),b.axis)
      }
    }
    for(const [x,z] of trees){
      if((x-player.x)**2+(z-player.z)**2>130**2||!draw.visible(x,4,z,6))continue
      if(tree){tree(draw,x,z,yaw,7+2*Math.sin(x+z));continue}
      draw.box(x,0,z,.26,3.6,.26,rgb(78,64,44))
      for(let i=0;i<3;i++)draw.box(x,2.4+i,z,3.7-i*.6,1.6,3.7-i*.6,rgb(46+i*13,91+i*14,39+i*6),undefined,x+i)
    }
  }
  return {scene,blocked,roofAt,nearest:(x,z)=>nearest(x,z,roads),traffic,count:blocks.length}
}
