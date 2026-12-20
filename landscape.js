import {detail,images} from './materials.js'
import {surface,rgb,shade} from './render.js'
export function random(seed){
  return ()=> (seed=seed*16807%2147483647)/2147483647
}
const rng=random(174)
function noise(g,n,amount){
  const data=g.getImageData(0,0,n,n)
  for(let i=0;i<data.data.length;i+=4){
    const delta=(rng()-.5)*amount
    for(let j=i;j<i+3;j++)data.data[j]+=delta
  }
  g.putImageData(data,0,0)
}
function roads(){
  return surface(2048,(g,n)=>{
    g.fillStyle='#aaa9a3';g.fillRect(0,0,n,n)
    g.fillStyle='#959592'
    for(let i=0;i<n;i+=46){
      g.fillRect(i,0,2,n);g.fillRect(0,i,n,2)
    }
    for(let k=0;k<2;k++){
      g.fillStyle='#babbb6';g.fillRect(802,0,444,n)
      g.fillStyle='#454b53';g.fillRect(810,0,428,n)
      g.translate(n,0);g.rotate(Math.PI/2)
    }
    for(let k=0;k<4;k++){
      g.fillStyle='#dba64b'
      for(let x of [1018,1028])g.fillRect(x,0,4,714)
      g.fillStyle='#ece8dc'
      for(let x of [918,1130]){
        for(let z=0;z<704;z+=125)g.fillRect(x,z,4,57)
      }
      for(let i=824;i<1222;i+=32)g.fillRect(i,734,18,63)
      g.fillRect(825,697,400,7)
      g.fillRect(852,0,3,688)
      g.translate(n,0);g.rotate(Math.PI/2)
    }
    const grad=g.createLinearGradient(810,0,1180,0)
    grad.addColorStop(0,'#19243794');grad.addColorStop(1,'#19243700')
    g.fillStyle=grad;g.fillRect(810,0,370,708);g.fillRect(810,1340,370,708)
    noise(g,n,13)
  })
}
function facade(base,index){
  return surface(512,(g,n)=>{
    g.fillStyle=base;g.fillRect(0,0,n,n)
    const modern=index%3===0
    for(let y=0;y<n;y+=64){
      g.fillStyle='#1d213433';g.fillRect(0,y+58,n,6)
      g.fillStyle='#ffffff38';g.fillRect(0,y,n,3)
      for(let x=0;x<n;x+=64){
        const w=modern?58:34,h=modern?57:40,l=x+(64-w)/2,t=y+(64-h)/2
        g.fillStyle='#18212a';g.fillRect(l-2,t-2,w+4,h+4)
        const grad=g.createLinearGradient(0,t,0,t+h)
        grad.addColorStop(0,modern?'#6083a1':'#35485b')
        grad.addColorStop(1,modern?'#9ab6c3':'#6f8591')
        g.fillStyle=grad;g.fillRect(l,t,w,h)
        g.fillStyle=rng()<.08?'#fde5b8b5':'rgba(10,24,42,'+rng()*.72+')'
        g.fillRect(l,t,w,h)
        g.fillStyle='#172531b0';g.fillRect(l,t+h*.51,w,2);g.fillRect(x+31,t,2,h)
        g.fillStyle='#ffffff77';g.fillRect(l-3,t+h+1,w+6,3)
      }
    }
    noise(g,n,10)
  })
}
function shop(name,base){
  return surface(256,g=>{
    g.fillStyle='#182c3a';g.fillRect(0,0,256,256)
    for(let x=0;x<256;x+=42){
      g.fillStyle='#527080';g.fillRect(x+2,80,37,154)
      g.fillStyle='#ffe3af';g.fillRect(x+6,85,29,7)
      g.fillStyle='#22333c';g.fillRect(x+2,181,37,45)
    }
    g.fillStyle=base;g.fillRect(0,0,256,70)
    g.fillStyle='#fff';g.font='bold 30px sans-serif';g.textAlign='center'
    g.fillText(name,128,47,226)
  })
}
export function scenery(draw){
  let road
  const fronts=['#697e8e','#a46b56','#ddc4a9','#485467','#9d9388','#733e37','#96adba','#c9bbb1','#8b7066'].map((color,i)=>images.fronts?null:facade(color,i))
  const shops=['DELI','BOOKS','COFFEE','MARKET','PIZZA'].map((s,i)=>images.shops?null:shop(s,['#14675a','#20374a','#763d2a','#273b59','#a5312e'][i]))
  for(const shop of shops)if(shop)shop.span=8
  const buildings=[], trees=[], lamps=[], rocks=[]
  const roof=rgb(141,142,146)
  for(let i=-7;i<7;i++)for(let j=-7;j<7;j++){
    const x=i*96+48,z=j*96+48
    if(i===-1&&j===-3){
      for(let n=0;n<44;n++)trees.push([x+rng()*60-30,z+rng()*60-30])
      continue
    }
    for(let a of [-1,1])for(let b of [-1,1]){
      const tower=i===0&&j===-1&&a===-1&&b===1
      const height=tower?115:22+Math.floor(rng()**2*115)
      const style=tower?2:Math.floor(rng()*fronts.length)
      buildings.push({x:x+a*17,z:z+b*17,height,style,tower})
    }
    for(let a of [-1,1]){
      lamps.push([x+a*36,z+a*33])
      for(let b of [-1,1])trees.push([x+a*36,z+b*15])
    }
  }
  for(let i=0;i<800;i++){
    const x=(rng()-.5)*1800,z=(rng()-.5)*1800
    rocks.push([x,z,.4+rng()**4*10])
  }
  const ground=['#89888b','#c4e2ef','#e7edf5'].map(base=>surface(512,(g,n)=>{
    g.fillStyle=base;g.fillRect(0,0,n,n)
    for(let i=0;i<100;i++){
      const x=rng()*n,y=rng()*n,r=rng()*22
      g.fillStyle='#11162416';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
      g.strokeStyle='#ffffff44';g.beginPath();g.arc(x,y,r,0,Math.PI);g.stroke()
    }
    noise(g,n,30)
  }))
  const tree=detail(fronts,shops)
  function city(p,winter,yaw){
    road??=roads()
    draw.floor(0,0,-.1,6000,6000,rgb(49,108,151))
    draw.floor(0,0,0,1440,1440,road,15)
    draw.floor(-48,-240,.03,68,68,winter?rgb(224,236,245):rgb(97,143,72))
    const visible=buildings.filter(b=>draw.visible(b.x,b.height/2,b.z,b.height/2+26))
    for(const b of visible)b.range=(p.x-b.x)**2+(p.z-b.z)**2
    visible.sort((a,b)=>a.range-b.range)
    for(const {x,z,height,style,tower} of visible){
      
      const near=Math.hypot(p.x-x,p.z-z)<210&&p.y<190
      const cap=winter?rgb(239,246,250):roof
      draw.box(x,0,z,32,height,32,fronts[style],cap)
      if(near){
        draw.box(x,0,z,32.2,5,32.2,shops[style%5],roof)
        draw.box(x,5,z,32.7,.38,32.7,rgb(66,72,78))
      }
      draw.box(x+3,height,z,8,3.5,10,rgb(130,135,140))
      if(tower){
        for(let k=0;k<5;k++)draw.box(x,height+k*26,z,26-k*4,26,26-k*4,fronts[2],cap)
        draw.box(x,height+130,z,3,28,3,roof)
        draw.box(x,height+158,z,1,36,1,rgb(211,206,202))
      }
    }
    if(p.y>200)return
    for(const [x,z] of trees){
      if(Math.abs(p.x-x)+Math.abs(p.z-z)>165||!draw.visible(x,3,z,6))continue
      if(tree){tree(draw,x,z,yaw);continue}
      draw.box(x,0,z,.38,4,.38,rgb(95,72,51))
      for(let i=0;i<3;i++)draw.box(x,3+i*.9,z,3.6-i*.68,1.9,3.6-i*.68,winter?rgb(205,219,223):rgb(64+i*12,107+i*16,55),undefined,i*.68)
    }
    for(const [x,z] of lamps){
      if(Math.abs(p.x-x)+Math.abs(p.z-z)>180)continue
      const side=x%96<0?(x%96<-48?1:-1):(x%96>48?1:-1)
      draw.box(x,0,z,.2,7,.2,rgb(56,63,70))
      draw.box(x+side*2,6.8,z,4,.18,.18,rgb(46,52,58))
      draw.box(x+side*4,5.6,z,.6,1.4,.5,rgb(236,169,44))
      draw.box(x+side*4,6.5,z+.26,.35,.32,.06,rgb(255,53,35))
    }
  }
  function wild(p,lunar){
    const stone=lunar?rgb(112,110,113):rgb(165,208,234)
    draw.floor(Math.round(p.x/70)*70,Math.round(p.z/70)*70,0,8960,8960,ground[lunar?0:1],128)
    for(const [ox,oz,r] of rocks){
      const x=ox+1800*Math.round((p.x-ox)/1800),z=oz+1800*Math.round((p.z-oz)/1800)
      if(!draw.visible(x,0,z,r*3))continue
      const size=r*(lunar?.51:1)
      draw.box(x,-size*.7,z,size*2,size,size*1.65,stone,undefined,x)
      draw.box(x,-size*.3,z,size,size*.91,size,shade(stone,.84),undefined,z)
    }
    for(let i=0;i<80;i++){
      const a=i*.37, d=1190+Math.sin(i)*100
      const x=p.x+d*Math.sin(a),z=p.z+d*Math.cos(a),h=120+95*Math.cos(i*8)
      const top=[x,h,z]
      for(let k=0;k<6;k++){
        const base=n=>[x+245*Math.cos(n*Math.PI/3),0,z+245*Math.sin(n*Math.PI/3)]
        draw.face(base(k),base(k+1),top,top,shade(stone,.62+.12*k))
      }
    }
    draw.box(-6,0,-9,.1,4,.1,rgb(181,185,188))
    draw.box(-4.95,2.7,-9,2,1.25,.07,rgb(252,183,43))
    draw.box(-4.95,3.12,-9,2.02,.4,.08,rgb(17,39,55))
  }
  function roofAt(x,z){
    if(Math.abs(roadOffset(x))<12||Math.abs(roadOffset(z))<12)return 0
    let h=0
    for(const b of buildings){
      if(Math.abs(b.x-x)<17&&Math.abs(b.z-z)<17)h=Math.max(h,b.height+(b.tower?194:4))
    }
    return h
  }
  const roadOffset=x=>x-96*Math.round(x/96)
  return {city,wild,fronts,shops,tree,roofAt}
}
