import {hardware} from './gpu.js'
// Software 3D pipeline. Depth and texture coordinates are interpolated in reciprocal camera space.
export const rgb=(r,g,b)=> (255<<24)|(b<<16)|(g<<8)|r
export function shade(c,k){
  return rgb(Math.min(255,(c&255)*k),Math.min(255,((c>>8)&255)*k),Math.min(255,(c>>>16&255)*k))
}
export function surface(size,draw){
  const c=typeof document==='undefined'?new OffscreenCanvas(size,size):document.createElement('canvas')
  c.width=c.height=size
  const g=c.getContext('2d')
  draw(g,size)
  return {pixels:new Uint32Array(g.getImageData(0,0,size,size).data.buffer),size}
}
export function painter(canvas){
  const gpu=hardware(canvas)
  const ctx=gpu?null:canvas.getContext('2d',{alpha:false})
  const hd=document.querySelector('#quality')
  let high=!!gpu
  function display(){
    hd.textContent=high?'1080p':'Auto'
    hd.title=high?'Switch to adaptive resolution':'Switch to full HD'
  }
  display()
  hd.onclick=()=>{high=!high;quality=1;resize();display()}
  let skyKey,w,h,frame,pixels,depth,f,cx,cy,cz,s,c,sp,cp
  let quality=1,slow=0,fast=0,pendingSize=false
  function resize(){
    pendingSize=false
    const scale=high?Math.max(1920/Math.max(innerWidth,innerHeight),1080/Math.min(innerWidth,innerHeight)):Math.min(1,1060/innerWidth,740/innerHeight)*quality
    w=canvas.width=Math.floor(innerWidth*scale)
    h=canvas.height=Math.floor(innerHeight*scale)
    f=Math.max(h*.78,w*.42)
    if(gpu)return
    frame=ctx.createImageData(w,h)
    pixels=new Uint32Array(frame.data.buffer)
    depth=new Float32Array(w*h)
    f=Math.max(h*.78,w*.42)
  }
  resize()
  addEventListener('resize',resize)
  function adapt(duration){
    if(high||gpu)return
    slow=duration>42?slow+1:0
    fast=duration<23?fast+1:0
    if(slow>=4&&quality>.46){quality=Math.max(.45,quality-.16);pendingSize=true;slow=0}
    if(fast>=35&&quality<1){quality=Math.min(1,quality+.14);pendingSize=true;fast=0}
  }
  function begin(x,y,z,yaw,pitch,sky){
    if(pendingSize)resize()
    cx=x;cy=y;cz=z
    c=Math.cos(yaw);s=Math.sin(yaw);sp=Math.sin(pitch);cp=Math.cos(pitch)
    if(gpu)return gpu.begin(x,y,z,c,s,cp,sp,f,sky,yaw,pitch)
    depth.fill(0)
    skyKey=sky
    sky(pixels,w,h,h/2-f*Math.tan(pitch),yaw)
  }
  function transform(x,y,z,u,v){
    x-=cx;y-=cy;z-=cz
    const forward=x*s-z*c
    return [x*c+z*s, -y*cp-forward*sp, forward*cp-y*sp,u,v]
  }
  function visible(x,y,z,r){
    const dx=x-cx,dz=z-cz,dy=y-cy
    const forward=dx*s-dz*c, d=forward*cp-dy*sp
    return d+r>.16 && Math.abs(dx*c+dz*s)<d*w/(2*f)+r*1.8 && Math.abs(dy*cp+forward*sp)<d*h/(2*f)+r*1.8
  }
  function triangle(a,b,d,material){
    if(a[1]>b[1])[a,b]=[b,a]
    if(a[1]>d[1])[a,d]=[d,a]
    if(b[1]>d[1])[b,d]=[d,b]
    const top=Math.max(0,Math.ceil(a[1])),bottom=Math.min(h,Math.ceil(d[1]))
    if(top>=bottom)return
    const tex=material.pixels, size=material.size,mask=size-1
    const height=d[1]-a[1]
    const fraction=(b[1]-a[1])/height
    const width=b[0]-a[0]-fraction*(d[0]-a[0])
    if(Math.abs(width)<.00001)return
    const iz=(b[2]-a[2]-fraction*(d[2]-a[2]))/width
    const iu=(b[3]-a[3]-fraction*(d[3]-a[3]))/width
    const iv=(b[4]-a[4]-fraction*(d[4]-a[4]))/width
    for(let y=top;y<bottom;y++){
      const start=y<b[1]?a:b, end=y<b[1]?b:d
      const along=(y-a[1])/height
      const x1=a[0]+along*(d[0]-a[0])
      const x2=start[0]+(y-start[1])*(end[0]-start[0])/(end[1]-start[1])
      const left=Math.max(0,Math.ceil(Math.min(x1,x2))),right=Math.min(w,Math.ceil(Math.max(x1,x2)))
      if(left>=right)continue
      let q=a[2]+along*(d[2]-a[2])+(left-x1)*iz
      let u=a[3]+along*(d[3]-a[3])+(left-x1)*iu
      let v=a[4]+along*(d[4]-a[4])+(left-x1)*iv
      for(let p=y*w+left,last=y*w+right;p<last;p++,q+=iz,u+=iu,v+=iv){
        if(q<=depth[p])continue
        const color=tex?tex[((v/q*size|0)&mask)*size+((u/q*size|0)&mask)]:material
        if((color>>>24)<96)continue
        depth[p]=q
        pixels[p]=color
      }
    }
  }
  function polygon(points,mat){
    let vertices=points
    if(points.some(v=>v[2]<.16)){
      vertices=[]
      let prev=points.at(-1)
      for(const next of points){
        if((prev[2]<.16)!==(next[2]<.16)){
          const t=(.16-prev[2])/(next[2]-prev[2])
          vertices.push(prev.map((n,i)=>n+t*(next[i]-n)))
        }
        if(next[2]>=.16)vertices.push(next)
        prev=next
      }
      if(vertices.length<3)return
    }
    for(const p of vertices){
      const q=1/p[2]
      p[0]=w/2+p[0]*q*f;p[1]=h/2+p[1]*q*f;p[2]=q;p[3]*=q;p[4]*=q
    }
    for(let i=2;i<vertices.length;i++)triangle(vertices[0],vertices[i-1],vertices[i],mat)
  }
  function face(a,b,d,e,mat,u=1,v=1){
    if(gpu)return gpu.face(a,b,d,e,mat,u,v)
    polygon([transform(...a,0,0),transform(...b,u,0),transform(...d,u,v),transform(...e,0,v)],mat)
  }
  function floor(x,z,y,width,length,mat,repeat=1){
    const l=x-width/2,r=x+width/2,t=z-length/2,b=z+length/2
    face([l,y,t],[r,y,t],[r,y,b],[l,y,b],mat,repeat,repeat)
  }
  function box(x,y,z,width,height,length,mat,roof,angle=0){
    if(!visible(x,y+height/2,z,(width+height+length)*.55))return
    const sn=Math.sin(angle),cs=Math.cos(angle),X=width/2,Z=length/2
    const dx=(cx-x)*cs+(cz-z)*sn, dz=-(cx-x)*sn+(cz-z)*cs
    function point(a,b,t){return [x+a*cs-b*sn,y+t,z+a*sn+b*cs]}
    const top=height
    const isMap=!!mat.pixels
    const span=mat.span||22
    const repeats=isMap?Math.max(1,Math.round(height/28)):1
    if(Math.abs(dx)>X){
      const side=dx<0?-X:X
      const edge=dx<0?Z:-Z
      face(point(side,-edge,top),point(side,edge,top),point(side,edge,0),point(side,-edge,0),
        isMap?mat:shade(mat,.74),isMap?Math.max(1,Math.round(length/span)):1,repeats)
    }
    if(Math.abs(dz)>Z){
      const side=dz<0?-Z:Z
      const edge=dz>0?X:-X
      face(point(-edge,side,top),point(edge,side,top),point(edge,side,0),point(-edge,side,0),
        isMap?mat:shade(mat,dz>0?1:.86),isMap?Math.max(1,Math.round(width/span)):1,repeats)
    }
    if(cy>y+height)face(point(-X,-Z,top),point(X,-Z,top),point(X,Z,top),point(-X,Z,top),roof??shade(mat,1.2))
    if(cy<y)face(point(-X,-Z,0),point(X,-Z,0),point(X,Z,0),point(-X,Z,0),isMap?roof:shade(mat,.55))
  }
  let saved,storedDepth,storedPixels
  function staticScene(map,paint){
    const params=[map,skyKey,w,h,cx,cy,cz,s,c,sp,cp]
    if(saved&&saved.every((v,i)=>params[i]===v)){
      pixels.set(storedPixels)
      depth.set(storedDepth)
      return
    }
    paint()
    if(!storedDepth||storedDepth.length!==depth.length){
      storedDepth=new Float32Array(depth.length)
      storedPixels=new Uint32Array(depth.length)
    }
    storedPixels.set(pixels)
    storedDepth.set(depth)
    saved=params
  }
  function end(fog,density){
    if(gpu)return gpu.end(fog,density)
    const r=fog&255,g=fog>>8&255,b=fog>>16&255
    for(let i=0;i<pixels.length;i++){
      const q=depth[i]
      if(!q)continue
      const mix=density/(q+density)
      const value=pixels[i]
      pixels[i]=rgb((value&255)*(1-mix)+r*mix,(value>>8&255)*(1-mix)+g*mix,(value>>16&255)*(1-mix)+b*mix)
    }
    ctx.putImageData(frame,0,0)
  }
  return {vehicle:gpu?.vehicle,staticScene,cache:gpu?.cache,adapt,begin,visible,box,face,floor,end,ctx}
}
