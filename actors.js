import {rgb,shade} from './render.js'
const navy=rgb(22,35,54), black=rgb(21,24,30),white=rgb(236,239,241),amber=rgb(255,175,23)
function local(draw,p,angle){
  const c=Math.cos(angle),s=Math.sin(angle)
  return (x,y,z,w,h,d,mat)=>draw.box(p.x+x*c-z*s,p.y+y,p.z+x*s+z*c,w,h,d,mat,undefined,angle)
}
function coordinates(p,angle){
  const c=Math.cos(angle),s=Math.sin(angle)
  return (x,y,z)=>[p.x+x*c-z*s,p.y+y,p.z+x*s+z*c]
}
// Connect cross-sections along the length of the car.
function coupe(draw,p,angle,paint){
  const part=local(draw,p,angle), point=coordinates(p,angle)
  const sections=[
    [-2.24,.82,.28,.56],[-2.05,.95,.19,.73],[-1.51,.99,.17,.81],
    [-1.04,.97,.17,.84],[-.35,.96,.17,.84],[.57,.97,.17,.87],
    [1.44,1.01,.18,.92],[2.02,.97,.22,.91],[2.23,.88,.29,.77]
  ]
  const body=sections.map(([z,w,b,t])=>[[-w*.9,b],[-w,b+.17],[-w,t-.09],[-w*.89,t],[0,t+.045],[w*.89,t],[w,t-.09],[w,b+.17],[w*.9,b]].map(([x,y])=>point(x,y,z)))
  const gains=[.52,.78,1.1,1.31,1.24,1,.68,.48]
  for(let i=1;i<body.length;i++)for(let j=0;j<8;j++){
    draw.face(body[i-1][j],body[i-1][j+1],body[i][j+1],body[i][j],shade(paint,gains[j]))
  }
  for(const end of [body[0],body.at(-1)]){
    for(let i=0;i<4;i++)draw.face(end[i],end[i+1],end[7-i],end[8-i],paint)
  }
  const glass=rgb(32,55,74)
  const top=[[-1.15,.88,.88],[-.43,1.34,.72],[-.2,1.4,.71],[.58,1.39,.7],[1.5,.935,.86]]
  for(let i=1;i<top.length;i++){
    const [z,h,w]=top[i-1],[Z,H,W]=top[i]
    draw.face(point(-w,h,z),point(w,h,z),point(W,H,Z),point(-W,H,Z),i===1||i===4?glass:shade(paint,1.3))
    for(const s of [-1,1]){
      draw.face(point(s*w,h,z),point(s*W,H,Z),point(s*.9,.84,Z),point(s*.9,.84,z),shade(glass,.85))
      if(i===4)draw.face(point(s*w,h,z),point(s*W,H,Z),point(s*(W-.14),H,Z),point(s*(w-.06),h,z),paint)
    }
  }
  part(0,.36,2.23,1.65,.26,.04,shade(paint,.64))
  part(0,.62,2.24,1.73,.13,.035,black)
  part(0,.45,2.27,.46,.18,.035,white)
  part(0,.69,2.265,.16,.035,.015,white)
  part(0,.28,2.24,1.51,.11,.06,navy)
  part(0,.932,1.99,1.75,.044,.19,navy)
  part(0,.96,1.995,1.82,.033,.16,paint)
  for(const side of [-1,1]){
    part(side*.599,.665,2.272,.47,.062,.025,rgb(255,44,36))
    part(side*.76,.625,2.272,.15,.075,.025,rgb(255,102,56))
    part(side*.61,.305,2.289,.17,.073,.033,rgb(157,171,180))
    part(side*1.015,1,-.64,.225,.113,.23,paint)
    for(const z of [-1.47,1.46]){
      for(let j=0;j<14;j++){
        const wheel=(n,x,r)=>point(side*x,.347+r*Math.sin(n*Math.PI/7),z+r*Math.cos(n*Math.PI/7))
        draw.face(wheel(j,.78,.342),wheel(j+1,.78,.342),wheel(j+1,1.016,.342),wheel(j,1.016,.342),black)
        draw.face(wheel(j,1.016,.342),wheel(j+1,1.016,.342),wheel(j+1,1.016,.218),wheel(j,1.016,.218),black)
        const hub=wheel(j,1.016,0)
        draw.face(wheel(j,1.016,.218),wheel(j+1,1.016,.218),hub,hub,j%2?rgb(158,171,182):navy)
      }
    }
  }
}
export function car(draw,p,angle,paint,taxi=false,hero=false){
  if(hero)return coupe(draw,p,angle,paint)
  const part=local(draw,p,angle)
  part(0,.025,0,2.1,.01,4.6,rgb(40,43,48))
  part(0,.22,0,1.93,.48,4.32,paint)
  part(0,.64,-.04,1.88,.23,4.12,paint)
  part(0,.87,.1,1.72,.19,2.6,navy)
  part(0,1,.13,1.64,.22,2.1,rgb(50,75,92))
  part(0,1.22,.16,1.55,.17,1.79,paint)
  part(0,.59,2.17,1.83,.16,.05,black)
  part(0,.27,2.17,1.76,.13,.09,navy)
  part(0,.41,2.19,.54,.21,.05,white)
  part(0,.37,-2.18,1.02,.24,.04,navy)
  if(taxi)part(0,1.4,0,.67,.24,.4,white)
  for(const side of [-1,1]){
    part(side*.65,.59,2.21,.51,.13,.04,rgb(255,44,28))
    part(side*.68,.58,-2.18,.45,.16,.07,white)
    part(side*.81,.87,.13,.08,.37,.1,black)
    part(side*1.01,.9,-.9,.23,.14,.23,paint)
    for(const z of [-1.4,1.4]){
      part(side*.92,.05,z,.26,.62,.66,black)
      part(side*1.06,.15,z,.035,.38,.4,rgb(154,161,173))
    }
  }
}
function helmet(draw,p,angle,y,z){
  const point=coordinates(p,angle)
  const vertex=(i,j)=>{
    const a=i*Math.PI/7,b=j*Math.PI/8
    const r=.245*Math.sin(b)
    return point(r*Math.sin(a),y+.255*Math.cos(b),z+r*Math.cos(a))
  }
  for(let i=0;i<14;i++)for(let j=0;j<8;j++){
    const visor=i>=3&&i<=10&&j>1&&j<5
    const paint=visor?rgb(34,71,90):j===5?amber:white
    draw.face(vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1),shade(paint,1.2-j*.09+.09*Math.sin(i*.45)))
  }
}
export function person(draw,p,angle,mode,stride){
  const part=local(draw,p,angle)
  const diving=mode==='Free fall'||mode==='Fly'
  const chute=mode==='Parachute'
  if(diving){
    part(0,.75,0,.54,.36,.97,amber)
    part(0,1,0,.47,.21,.66,navy)
    helmet(draw,p,angle,.92,-.64)
    part(0,1.115,0,.3,.12,.46,rgb(43,60,77))
    part(0,1.235,0,.3,.01,.075,white)
    for(const side of [-1,1]){
      part(side*.57,.82,-.22,.71,.19,.21,amber)
      part(side*.96,.87,-.21,.2,.17,.22,navy)
      part(side*.23,.76,.76,.22,.25,.74,navy)
      part(side*.25,.81,1.15,.22,.32,.25,white)
    }
    return
  }
  part(0,.72,0,.49,.66,.34,amber)
  part(0,1.36,0,.31,.15,.29,navy)
  helmet(draw,p,angle,1.65,0)
  part(0,.84,.23,.43,.51,.21,navy)
  part(0,1.04,.34,.3,.095,.02,white)
  for(const side of [-1,1]){
    const step=side*stride
    part(side*.14,.16+Math.max(step,0)*.13,step*.18,.224,.62,.26,navy)
    part(side*.14,.034+Math.max(step,0)*.13,step*.2-.05,.24,.17,.36,white)
    part(side*.33,chute?1.18:.81,-step*.17,.16,.55,.24,amber)
    part(side*.33,chute?1.66:.71,-step*.17,.17,.17,.26,navy)
  }
  if(!chute)return
  const c=Math.cos(angle),s=Math.sin(angle)
  const point=(x,y,z)=>[p.x+x*c-z*s,p.y+y,p.z+x*s+z*c]
  const arc=(i,z)=>{
    const a=Math.PI*(i/14-.5)
    return point(Math.sin(a)*3.9,4.36+Math.cos(a)*1.95,z)
  }
  for(let i=0;i<14;i++){
    const mat=shade(i%5<2?navy:amber,.8+.2*Math.sin(i*.9))
    draw.face(arc(i,-1.3),arc(i+1,-1.3),arc(i+1,1.3),arc(i,1.3),mat)
    const low=j=>arc(j,1.3).map((v,k)=>k===1?v-.27:v)
    draw.face(arc(i,1.3),arc(i+1,1.3),low(i+1),low(i),shade(mat,.68))
    if(i%2===0){
      const hand=i<7?-.34:.34
      draw.face(point(hand,1.65,0),point(hand+.022,1.65,0),arc(i+.03,.6),arc(i,.6),white)
    }
  }
}
