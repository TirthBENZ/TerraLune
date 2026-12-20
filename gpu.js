// Hardware path. Static map batches stay on the GPU while the camera moves.
const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec2 uv;
layout(location=2) in vec3 tint;
uniform vec3 eye;
uniform vec4 angle;
uniform vec2 lens;
uniform bool sky,vehicleMode;
uniform vec4 pose;
out vec2 coords;
out vec3 color;
out vec3 world;
void main(){
  world=position;
  coords=uv;
  color=tint;
  if(vehicleMode){
    mat2 rot=mat2(cos(pose.w),sin(pose.w),-sin(pose.w),cos(pose.w));
    world=position/8000.;
    world.xz=rot*world.xz;
    world+=pose.xyz;
    color=tint/8000.;
    color.xz=rot*color.xz;
  }
  vec3 p=world-eye;
  float f=p.x*angle.y-p.z*angle.x;
  float d=f*angle.z-p.y*angle.w;
  vec2 screen=vec2(p.x*angle.x+p.z*angle.y,p.y*angle.z+f*angle.w);
  gl_Position=sky?vec4(position,1.):vec4(screen*lens,d*1.00005-.28,d);
}`
const fragment=`#version 300 es
precision highp float;
uniform sampler2D image;
uniform bool textured,sky,vehicleMode;
uniform vec4 fog;
uniform vec3 eye;
in vec3 color;
in vec2 coords;
in vec3 world;
out vec4 outputColor;
void main(){
  vec4 texel=textured?texture(image,coords):vec4(color,1.);
  vec3 base=texel.rgb;
  if(sky){outputColor=vec4(base,1.);return;}
  vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
  vec3 sun=normalize(vec3(-.39,1.,-.23));
  if(texel.a<.36)discard;
  if(vehicleMode){
    vec3 N=normalize(color);
    vec3 V=normalize(eye-world);
    vec3 R=reflect(-V,N);
    float lit=max(dot(N,sun),0.);
    float edge=pow(1.-clamp(abs(dot(N,V)),0.,1.),4.);
    float shine=pow(max(dot(R,sun),0.),160.);
    float az=atan(R.x,R.z);
    float skyline=.22+.12*sin(9.*az)+.06*cos(21.*az);
    vec3 env=mix(vec3(.09,.105,.14),vec3(.75,.86,.98),smoothstep(skyline-.04,skyline+.04,R.y));
    env*=1.-.55*max(R.y,0.);
    int kind=int(coords.x+.5);
    vec3 coat=vec3(.046,.055,.068)*(.57+lit)+env*.075;
    if(kind==1)coat=vec3(.025,.22,.46)*(.59+lit*.83)+env*(.21+.54*edge)+.98*shine;
    if(kind==2)coat+=env*.11;
    if(kind==3||kind==8)coat=vec3(.022,.04,.07)+env*(.36+.5*edge)+.8*shine;
    if(kind==4||kind==11)coat=vec3(kind==4?1.:.64,.04,.013)+env*.16;
    if(kind==5)coat=vec3(.76,.22,.025)+env*.1;
    if(kind==6)coat=vec3(.89,.97,1.);
    if(kind==7||kind==10)coat=vec3(.23)*(lit+.45)+env*.53+shine;
    outputColor=vec4(coat,1.);return;
  }
  float light=max(0.,dot(normal,sun));
  vec3 lighting=vec3(.73,.8,.91)+light*vec3(.52,.43,.33);
  float distanceToEye=length(eye-world);
  if(textured && abs(normal.y)<.2){
    float glare=pow(max(0.,dot(reflect(normalize(world-eye),normal),sun)),9.);
    base+=vec3(.39,.36,.28)*glare*step(base.r,base.b);
    lighting*=mix(.67,1.,smoothstep(0.,20.,world.y));
  }
  if(world.y<.01){
    float grit=fract(sin(dot(floor(world.xz*44.),vec2(13.264,78.214)))*13759.73);
    base+=(grit-.5)*.061*(1.-smoothstep(5.,40.,distanceToEye));
  }
  float haze=1.-exp(-distanceToEye*fog.a*.83);
  outputColor=vec4(mix(base*lighting,fog.rgb,haze),1.);
}`
export function hardware(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:true})
  if(!gl)return null
  const program=gl.createProgram()
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const s=gl.createShader(type)
    gl.shaderSource(s,source);gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program,s)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const loc=name=>gl.getUniformLocation(program,name)
  const uniform=Object.fromEntries(['eye','angle','lens','sky','fog','textured','vehicleMode','pose'].map(n=>[n,loc(n)]))
  const textures=new Map(), dynamic=gl.createBuffer()
  let batches=new Map(),fixed=[],key
  const sky={size:1024,pixels:new Uint32Array(1024*1024)}
  let coupe,pose,skyChanged=true,previousSky
  fetch('coupe.bin').then(res=>{
    if(!res.ok)throw Error('No vehicle mesh')
    return res.arrayBuffer()
  }).then(data=>{
    const bytes=new DataView(data).getUint32(0,true)
    const vertices=gl.createBuffer(),indices=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices)
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data,4,bytes),gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(data,4+bytes),gl.STATIC_DRAW)
    coupe={vertices,indices,count:(data.byteLength-4-bytes)/4}
  }).catch(()=>{})
  function vehicle(player,yaw){
    if(!coupe)return false
    pose=[player.x,player.y,player.z,yaw]
    return true
  }
  let local
  const ext=gl.getExtension('EXT_texture_filter_anisotropic')
  function texture(map){
    if(map.local&&local!==map){
      if(local){gl.deleteTexture(textures.get(local)??null);textures.delete(local)}
      local=map
    }
    let handle=textures.get(map)
    if(!handle){
      handle=gl.createTexture();textures.set(map,handle)
      gl.bindTexture(gl.TEXTURE_2D,handle)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,map.size,map.size,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(map.pixels.buffer))
      if(map!==sky){
        gl.generateMipmap(gl.TEXTURE_2D)
        if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
      }
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,map===sky?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR)
    }else{
      gl.bindTexture(gl.TEXTURE_2D,handle)
      if(map===sky&&skyChanged)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1024,1024,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(sky.pixels.buffer))
    }
  }
  function face(a,b,c,d,mat,u=1,v=1){
    const map=mat.pixels?mat:null
    if(!batches.has(map))batches.set(map,[])
    const out=batches.get(map)
    const r=(mat&255)/255,g=(mat>>8&255)/255,blue=(mat>>16&255)/255
    function add(p,x,y){out.push(p[0],p[1],p[2],x,y,r,g,blue)}
    add(a,0,0);add(b,u,0);add(c,u,v)
    if(c!==d){add(a,0,0);add(c,u,v);add(d,0,v)}
  }
  function cache(id,build){
    if(key===id)return
    for(const batch of fixed)gl.deleteBuffer(batch.buffer)
    if(key){gl.deleteTexture(textures.get(key)??null);textures.delete(key)}
    fixed=[];key=id
    const previous=batches
    batches=new Map()
    build()
    for(const [map,values] of batches){
      const buffer=gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW)
      fixed.push({buffer,map,count:values.length/8})
    }
    batches=previous
  }
  function submit(buffer,map,count){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,32,0)
    gl.vertexAttribPointer(1,2,gl.FLOAT,false,32,12)
    gl.vertexAttribPointer(2,3,gl.FLOAT,false,32,20)
    gl.uniform1i(uniform.textured,map?1:0)
    if(map)texture(map)
    gl.drawArrays(gl.TRIANGLES,0,count)
  }
  for(let i=0;i<3;i++)gl.enableVertexAttribArray(i)
  function flush(){
    for(const [map,values] of batches){
      gl.bindBuffer(gl.ARRAY_BUFFER,dynamic)
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STREAM_DRAW)
      submit(dynamic,map,values.length/8)
    }
    batches.clear()
  }
  function begin(x,y,z,c,s,cp,sp,f,background,yaw,pitch){
    const w=canvas.width,h=canvas.height
    gl.viewport(0,0,w,h)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform3f(uniform.eye,x,y,z)
    gl.uniform4f(uniform.angle,c,s,cp,sp)
    gl.uniform2f(uniform.lens,2*f/w,2*f/h)
    gl.disable(gl.DEPTH_TEST)
    gl.uniform1i(uniform.sky,1)
    const height=Math.min(1024,Math.round(1024*h/w))
    const params=[background,yaw,pitch,w,h]
    skyChanged=!background.fixed||!previousSky||params.some((v,i)=>v!==previousSky[i])
    previousSky=params
    if(skyChanged)background(sky.pixels,1024,height,(h/2-f*Math.tan(pitch))*height/h,yaw)
    face([-1,1,0],[1,1,0],[1,-1,0],[-1,-1,0],sky,1,height/1024)
    flush()
    gl.uniform1i(uniform.sky,0)
    gl.enable(gl.DEPTH_TEST)
  }
  function end(fog,density){
    gl.uniform4f(uniform.fog,(fog&255)/255,(fog>>8&255)/255,(fog>>16&255)/255,density)
    for(const {buffer,map,count} of fixed)submit(buffer,map,count)
    flush()
    if(pose){
      gl.uniform1i(uniform.vehicleMode,1)
      gl.uniform1i(uniform.textured,0)
      gl.uniform4fv(uniform.pose,pose)
      gl.bindBuffer(gl.ARRAY_BUFFER,coupe.vertices)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,coupe.indices)
      gl.vertexAttribPointer(0,3,gl.SHORT,false,16,0)
      gl.vertexAttribPointer(1,1,gl.SHORT,false,16,12)
      gl.vertexAttribPointer(2,3,gl.SHORT,false,16,6)
      gl.drawElements(gl.TRIANGLES,coupe.count,gl.UNSIGNED_INT,0)
      gl.uniform1i(uniform.vehicleMode,0)
      pose=null
    }
  }
  return {face,cache,begin,end,vehicle}
}
