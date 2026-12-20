import {surface} from './render.js'
export const images={}
async function decode(name){
  const img=new Image()
  img.src=name+'.webp'
  await img.decode()
  images[name]=img
}
export const ready=Promise.allSettled(['fronts','shops','tree','day','rain','coupe'].map(decode))
function crop(img,x,y,w,h,size,filter='none'){
  return surface(size,(ctx,n)=>{
    ctx.filter=filter
    ctx.drawImage(img,img.width*x,img.height*y,img.width*w,img.height*h,0,0,n,n)
  })
}
export function detail(fronts,shops){
  const tint=['none','none','none','none','saturate(55%) brightness(85%)','sepia(26%)','saturate(50%)','brightness(110%)','sepia(15%)']
  const layout=[0,1,2,3,0,2,1,3,1]
  if(images.fronts)for(let i=0;i<fronts.length;i++){
    const index=layout[i]
    function level(size){
      return crop(images.fronts,(index%2)*.5+.001,Math.floor(index/2)*.5+.001,.498,.498,size,tint[i])
    }
    fronts[i]=level(512)
    fronts[i].mid=level(128)
    fronts[i].far=level(32)
  }
  if(images.shops)for(let i=0;i<shops.length;i++){
    shops[i]=crop(images.shops,0,(i%4)*.25+.003,1,.244,512)
    shops[i].span=16
  }
  if(images.tree){
    const texture=crop(images.tree,0,.028,1,.924,512)
    return (draw,x,z,yaw,height=8)=>{
      const a=Math.cos(yaw)*height*.53,b=Math.sin(yaw)*height*.53
      draw.face([x-a,height,z-b],[x+a,height,z+b],[x+a,-.06,z+b],[x-a,-.06,z-b],texture)
    }
  }
}
export function daylight(storm,summer){
  const img=images[storm?'rain':'day']
  if(!img)return
  const size=4096
  const sheet=document.createElement('canvas')
  sheet.width=size;sheet.height=size/4
  const ctx=sheet.getContext('2d')
  ctx.filter=summer?'sepia(15%) saturate(125%) brightness(108%)':storm?'brightness(78%) contrast(115%)':'contrast(105%)'
  ctx.drawImage(img,0,0,size,size/2)
  const pixels=new Uint32Array(ctx.getImageData(0,0,size,size/4).data.buffer)
  let lastWidth,columns
  return (out,w,h,horizon,yaw)=>{
    const focal=Math.max(h*.78,w*.42)
    if(lastWidth!==w||columns?.height!==h){
      columns=new Int32Array(w)
      columns.height=h
      for(let i=0;i<w;i++)columns[i]=Math.atan((i-w/2)/focal)*size/(2*Math.PI)
      lastWidth=w
    }
    const offset=Math.floor(size*(.41+yaw/(2*Math.PI)))
    for(let y=0;y<h;y++){
      const elev=Math.atan((horizon-y)/focal)
      const row=Math.min(1023,Math.max(0,1023-Math.round(elev*size/(2*Math.PI))))*size
      for(let x=0;x<w;x++)out[y*w+x]=pixels[row+((offset+columns[x])&4095)]
    }
  }
}
