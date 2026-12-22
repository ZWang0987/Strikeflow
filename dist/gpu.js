'use strict';
// ── WEBGL   /   Player rendering ──
// The main canvas draws the pitch. The shader strings below must begin with their version
// directive. Keep attribute offsets aligned with models.js.
// Transparent WebGL 2 player pass. The pitch, ball FX and labels remain on
// the game canvas. One indexed draw call per visible player, with no readback.
const PitchPlayers = (() => {
  // ── Vertex shader ──
  // Joint matrices drive the pose. Enlargement is for distant visibility. Keep the feet anchored
  // when scaling.
  const vs=`#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec4 material;
    layout(location=3) in vec2 coords;
    layout(location=4) in float joint;
    uniform mat4 bone[13];
    uniform vec3 foot;
    uniform vec2 lens;
    uniform float height, enlarge;
    out vec3 vColor, vN, vPos;
    out float gloss;
    out vec2 uv;
    void main() {
      mat4 m=bone[int(joint)];
      vec3 p=foot+height*(m*vec4(position,1.)).xyz;
      vPos=p;
      vec2 projected=p.xy*lens;
      // Maintain screen legibility at the furthest zoom without changing depth.
      if(enlarge>1.0) projected=mix(foot.xy*lens*(p.z/foot.z),projected,enlarge);
      gl_Position=vec4(projected,p.z-.16,p.z);
      vColor=material.rgb/255.;
      gloss=material.a;
      uv=(coords+.5)/512.;
      vN=normalize(mat3(m)*normal);
    }`;
  // ── Fragment shader ──
  // Light direction, surface gloss and sky tint affect the kit and skin. Preserve ball occlusion
  // at the boots.
  const fs=`#version 300 es
    precision highp float;
    uniform sampler2D atlas;
    uniform vec3 keyLight, rimLight, sky;
    uniform vec4 ball;
    in vec3 vColor,vN,vPos;
    in vec2 uv;
    in float gloss;
    out vec4 fragColor;
    void main(){
      // Let the canvas ball show in front of a boot only over the projected
      // sphere, and only if the sphere is closer than this fragment.
      vec3 view=normalize(vPos);
      float hit=dot(view,ball.xyz);
      vec3 gap=ball.xyz-hit*view;
      float delta=ball.w*ball.w-dot(gap,gap);
      if(hit>0. && delta>0. && hit-sqrt(delta)<length(vPos))discard;
      vec3 n=normalize(vN);
      vec3 base=vColor;
      vec3 texel=texture(atlas,uv).rgb;
      if(uv.x>=0.)base*=texel;
      float mainLight=max(0.,dot(n,keyLight)), edge=max(0.,dot(n,rimLight));
      float up=dot(n,sky), facing=max(0.,dot(n,-view));
      float fresnel=pow(max(0.,1.-facing),3.);
      vec3 ambient=vec3(.53,.55,.61)+.112*up;
      vec3 light=ambient + vec3(.57,.55,.51)*mainLight + vec3(.29,.34,.43)*edge + .087*facing;
      float spec=gloss*pow(max(0.,dot(n,normalize(keyLight-view))),24.);
      vec3 rim=vec3(.32,.47,.64)*fresnel*max(.0,.46+.42*up+.18*edge);
      fragColor=vec4(base*light+spec+rim,1.);
    }`;
  let pass=null, disabled=false,slowFrames=0;
  // Some browsers provide WebGL through very slow software emulation.
  // When blits consistently stall, switch Auto to the smaller native crops.
  // ── Frame budget ──
  // Observe slow frames before switching rendering paths. Compare a full 11v11 scene with a
  // close-up.
  function observe(ms,view){
    if(!pass || disabled || view.quality==='high')return;
    slowFrames=ms>52?slowFrames+1:Math.max(0,slowFrames-1);
    if(slowFrames>=5){
      pass.clear();disabled=true;
      if(view.quality==='auto') view.fastMode=true;
    }
  }
  // ── Resource setup ──
  // Program compilation, textures and vertex buffers must agree with the shader layout above.
  function initialize() {
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true});
    if(!gl||typeof gl.createVertexArray!=='function')return null;
    const program=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const locations={};
    for(const k of ['bone[0]','foot','lens','height','enlarge','keyLight','rimLight','sky','ball','atlas'])
      locations[k]=gl.getUniformLocation(program,k);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    gl.uniform1i(locations.atlas,0);
    const meshes=new Map(),textures=new Map(),matrix=new Float32Array(16*13);
    function upload(source) {
      const vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
      gl.bufferData(gl.ARRAY_BUFFER,source.vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,source.indices,gl.STATIC_DRAW);
      let offset=0;
      [3,3,4,2,1].forEach((size,slot)=>{
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot,size,gl.FLOAT,false,52,offset);
        offset+=size*4;
      });
      return {vao,vbo,ibo,count:source.indices.length};
    }
    function texture(source){
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      const size=source?512:1;
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,
        source?new Uint8Array(source.buffer,source.byteOffset,source.byteLength):new Uint8Array([255,255,255,255]));
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }
    function clear() {
      for(const mesh of meshes.values()){
        gl.deleteVertexArray(mesh.vao);gl.deleteBuffer(mesh.vbo);gl.deleteBuffer(mesh.ibo);
      }
      for(const tex of textures.values())gl.deleteTexture(tex);
      meshes.clear();textures.clear();
    }
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();disabled=true;});
    canvas.addEventListener('webglcontextrestored',()=>{pass=null;disabled=false;});
    let match=null;
    function render(view,g) {
      if(gl.isContextLost())return null;
      if(match!==g||meshes.size>96){clear();match=g;}
      const {ct,st,cos,sin,focal,w,h,el}=view;
      if(canvas.width!==el.width||canvas.height!==el.height){canvas.width=el.width;canvas.height=el.height;}
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const U=locations;
      gl.uniform2f(U.lens,2*focal/w,2*focal/h);
      const lamp=(key,x,y,z)=>{
        const front=sin*x+cos*z;
        gl.uniform3f(key,cos*x-sin*z,ct*y+st*front,ct*front-st*y);
      };
      lamp(U.keyLight,-.45,.725,-.52);lamp(U.rimLight,.65,.62,.43);lamp(U.sky,0,1,0);
      const b=g.ball,[bx,by,bz]=view.relative(b.x,b.y,b.z);
      gl.uniform4f(U.ball,bx,-by,bz,Math.max(BALL,4.5*view.unit*bz/focal));
      for(const p of g.players){
        const f=view.project(p.x,p.jumpY || 0,p.z),s=f.s;
        if(f.d<1.1||f.x< -2*s||f.x>w+2*s||f.y< -s||f.y>h+2.55*s)continue;
        const high=view.quality==='high',fast=view.fastMode;
        const level=(!fast&&s>(high?79:127))?3:(p===g.me||s>(fast?79:44))?2:
          (s>(fast?27:13)||g.owner===p)?1:0;
        const {pose,key,mesh,tex,textureKey}=Player3D.prepare(view,p,g,level,false);
        if(!meshes.has(key))meshes.set(key,upload(mesh));
        const object=meshes.get(key);
        if(!textures.has(textureKey))textures.set(textureKey,texture(tex));
        gl.bindTexture(gl.TEXTURE_2D,textures.get(textureKey));
        gl.bindVertexArray(object.vao);
        const yaw=pose.yaw-view.cam.yaw,C=Math.cos(yaw),S=Math.sin(yaw);
        let k=0;
        for(const frame of Player3D.skeleton(pose)){
          for(let i=0;i<4;i++){
            const v=frame[(i+1)%4],z=C*v[2]-S*v[0];
            matrix[k++]=C*v[0]+S*v[2];
            matrix[k++]=ct*v[1]+st*z;
            matrix[k++]=ct*z-st*v[1];
            matrix[k++]=i===3?1:0;
          }
        }
        const [x,y,z]=view.relative(p.x,p.jumpY || 0,p.z);
        gl.uniform3f(U.foot,x,-y,z);gl.uniform1f(U.height,pose.stature);
        gl.uniform1f(U.enlarge,Math.max(1,(p===g.me?23:14)*view.unit/(1.8*s)));
        gl.uniformMatrix4fv(U['bone[0]'],false,matrix);
        gl.drawElements(gl.TRIANGLES,object.count,gl.UNSIGNED_INT,0);
      }
      return canvas;
    }
    return {render,clear};
  }
  // ── Match drawing ──
  // Check the software path in models.js too when changing apparent player size or shading.
  function render(view,g){
    if(disabled||typeof document==='undefined'||!view.el?.getContext)return null;
    try {
      if(!pass){pass=initialize();if(!pass){disabled=true;return null;}}
      return pass.render(view,g);
    } catch(error) {
      disabled=true;
      console.warn('Using software 3D player rendering.',error);
      return null;
    }
  }
  return {render,observe,clear:()=>pass?.clear()};
})();
