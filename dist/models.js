'use strict';
// ── PLAYER MESHES   /   Shape, material and detail ──
// For motion start in rig.js. For colors and saved style names start in stats.js. Here
// dimensions are local to a joint. Check the rotating editor and a full match after editing.
// Strikeflow • Procedural player meshes. Everything, including the textures,
// is built locally. The renderer needs no external assets or network access.
const V3 = {
  add: (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]],
  sub: (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  mul: (a,s) => [a[0]*s,a[1]*s,a[2]*s],
  mix: (a,b,t) => [lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)],
  length: a => Math.hypot(a[0],a[1],a[2]),
  unit(a){return this.mul(a,1/(this.length(a)||1));},
  cross: (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
};

const Player3D = (() => {
  const {sin,cos,abs,sqrt,exp,pow,max,min,round,floor,ceil,PI} = Math, TAU=2*PI;
  const {add,sub,mul,mix,cross}=V3, unit=a=>V3.unit(a), UP=[0,1,0], FRONT=[0,0,1];
  const rgb=h=>{const i=parseInt(h.slice(1),16);return [i>>16,i>>8&255,i&255];};
  const blend=(a,b,t)=>'#'+mix(rgb(a),rgb(b),t).map(n=>round(n).toString(16).padStart(2,'0')).join('');
  const cache=new Map(), atlasCache=new Map();
  // Bones contain a local origin and three basis vectors. Each limb stretches
  // longitudinally to meet its neighbouring joints, never radially.
  // ── Skeleton ──
  // Keep joint indices aligned with the mesh and the shader bone array in gpu.js.
  function skeleton(r) {
    const bone=[], root=r.body(0,0,0);
    const frame=(a,b,rest,front=FRONT)=>{
      let y=sub(b,a), x=unit(cross(front,y));
      if(V3.length(x)<0.01) x=[1,0,0];
      return [a,x,mul(y,1/rest),unit(cross(y,x))];
    };
    function rotation(a,yaw,lean,bank=0) {
      const c=cos(yaw),s=sin(yaw),l=cos(lean),k=sin(lean),u=cos(bank),v=sin(bank);
      return [a,[c*u+s*k*v,-c*v+s*k*u,-s*l],[v*l,u*l,k],[s*u-c*k*v,-s*v-c*k*u,c*l]];
    }
    bone.push([root,sub(r.body(1,0,0),root),sub(r.body(0,1,0),root),sub(r.body(0,0,1),root)]);
    bone.push(rotation(r.head,r.look,r.neckLean,r.bank));
    bone.push(rotation(r.hips,0,0,r.pelvisRoll));
    for(let i=0;i<2;i++) {
      const l=r.legs[i], a=r.arms[i];
      bone.push(frame(l.root,l.knee,.439),frame(l.knee,l.ankle,.439),rotation(l.ankle,l.footYaw,l.footPitch,l.roll));
      bone.push(frame(a.shoulder,a.elbow,.31),frame(a.elbow,a.hand,.258));
    }
    return bone;
  }
  // Each vertex has position, unit normal, base color, gloss, atlas coordinates
  // and bone index. All the winding and normals are calculated at build time.
  // ── Vertex layout ──
  // Stride counts components per vertex. Changing this layout requires matching readers in both
  // drawing paths.
  const stride=13;
  class Shape {
    constructor(level) {
      this.v=[];this.i=[];this.bone=0;this.level=level;
      this.n=[6,9,14,24][level];
    }
    grid(rows,cols,make,shade,gloss=0.08,wrap=true) {
      const verts=this.v, first=verts.length/stride, w=wrap?cols:cols+1;
      const points=[];
      for(let j=0;j<=rows;j++) for(let i=0;i<w;i++) points.push(make(i/cols,j/rows,i,j));
      const flat=typeof shade==='string'?rgb(shade):null;
      for(let j=0;j<=rows;j++) for(let i=0;i<w;i++) {
        const k=j*w+i, p=points[k], before=i? k-1:wrap?k+w-1:k, after=i<w-1?k+1:wrap?k-w+1:k;
        const across=sub(points[after],points[before]);
        const up=sub(points[j===rows?k:k+w],points[j?k-w:k]);
        let normal=unit(cross(across,up));
        if (p[6]) normal=mul(normal,-1);
        const col=p[3]>=0?[255,255,255]:flat||shade(p,i/cols,j/rows,i,j), shadeAO=p[5]??1;
        verts.push(p[0],p[1],p[2],...normal,col[0]*shadeAO,col[1]*shadeAO,col[2]*shadeAO,gloss,p[3]??-1,p[4]??-1,this.bone);
        if(j<rows&&(wrap||i<cols)) {
          const a=first+k,b=first+after;
          this.i.push(a,b,a+w,b,b+w,a+w);
        }
      }
    }
    // Cross sections [height, half width, half depth, centre Z, centre X, occlusion].
    loft(rows,col,n=this.n,gloss=0.08,warp=null) {
      this.grid(rows.length-1,n,(u,v,i,j)=>{
        const [y,rx,rz=rx,z=0,x=0,ao=1]=rows[j], t=u*TAU;
        const p=[x+sin(t)*rx,y,z+cos(t)*rz,-1,-1,ao];
        return warp?warp(p,t,j,v):p;
      },col,gloss);
    }
    ball(c,r,col,n=this.n,m=max(4,round(n*.58)),gloss=.09) {
      this.grid(m,n,(u,v)=>{
        const a=u*TAU,t=(v-.5)*3.13;
        return [c[0]+r[0]*sin(a)*cos(t),c[1]+r[1]*sin(t),c[2]+r[2]*cos(a)*cos(t)];
      },col,gloss);
    }
    // Sweep a rounded elliptical section down a quadratic curve. Used for
    // individual locks, braids, raised piping, laces and small accessories.
    sweep(a,b,c,widths,col,thickness=1,n=6,gloss=.16,prefer=null) {
      let last;
      const basis=widths.map((r,i)=>{
        const t=i/(widths.length-1),aa=mix(a,b,t),bb=mix(b,c,t),y=unit(sub(bb,aa));
        let x=unit(cross(y,prefer||FRONT));
        if (V3.length(x)<.3) x=[1,0,0];
        if(last&&last[0]*x[0]+last[1]*x[1]+last[2]*x[2]<0) x=mul(x,-1);
        last=x;
        return [mix(aa,bb,t),x,unit(cross(x,y)),r];
      });
      this.grid(widths.length-1,n,(u,v,i,j)=>{
        const [p,x,z,r]=basis[j];
        const pos=add(p,add(mul(x,sin(u*TAU)*r),mul(z,cos(u*TAU)*r*thickness)));
        pos[5]=j===0?.85:1;
        return pos;
      },col,gloss);
    }
    line(a,b,r,col,n=5,gloss=.09) {this.sweep(a,mix(a,b,.5),b,[r,r],col,1,n,gloss);}
    finish() {return {vertices:new Float32Array(this.v),indices:new Uint32Array(this.i)};}
  }

  // ── Appearance ──
  // Resolve kit, hair and gear before building the texture. Include any new visual options in
  // the cache identity.
  function appearance(p,active) {
    const q=p.profile, id=p.id, red=!!p.team, keeper=!!p.keeper;
    const skin=MATERIALS.skin[q?.skin??[2,4,0,5,3,4,1,3][id%8]];
    const hair=MATERIALS.hair[q?.hair??[0,0,1,0,11][id%5]];
    const boots=MATERIALS.boots[q?.boots??(active?0:id%3?1:2)];
    const style=q?max(0,HAIRSTYLES.indexOf(q.style)):[8,11,0,10,1,5,13,4,16,9,7,12][id%12];
    const kit=keeper?(red?'#ff9515':'#873ff2'):(red?'#ef183d':'#1355e7');
    const trim=keeper?'#ffefa1':red?'#ffdfb1':'#71eeff';
    const shorts=keeper?'#241735':red?'#330f23':'#0c193a', socks=keeper?kit:red?'#f1f4ff':'#1043bd';
    const accent=ACCENTS[q?.accent] || (red?'#ffcb80':'#77eeff');
    const gear=new Set(q?.gear||[]);
    return {name:p.name||q?.name||'',num:p.num,style,hair,boots,skin,kit,shorts,socks,trim,accent,keeper,red,gear,
      key:[q?.name,p.name,p.num,style,hair[1],skin[1],boots[1],kit,accent,q?.build,...gear].join('/')};
  }
  // Paint one small UV atlas per shirt. Numerical names and arbitrary local
  // roster names are drawn as text only. The lower two quadrants are the back
  // and front of the shirt. The upper left is the sculpted facial surface.
  // ── Surface painting ──
  // Pixel coordinates map to the texture atlas. Check both the front and back of the shirt after
  // moving artwork.
  function paint(a) {
    if(typeof document==='undefined') return null;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const c=canvas.getContext('2d',{willReadFrequently:true});
    const {kit,trim,skin,gear,keeper,red}=a, base=skin[1], dark=skin[0];
    const shape=(color,...points)=>{
      c.fillStyle=color;c.beginPath();c.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
      c.closePath();c.fill();
    };
    const rect=(color,...args)=>{c.fillStyle=color;c.fillRect(...args);};
    const path=(color,width,...args)=>{
      c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(args[0],args[1]);
      for(let i=2;i<args.length;i+=4)c.quadraticCurveTo(...args.slice(i,i+4));
      c.stroke();
    };
    const dot=(color,x,y,rx,ry=rx)=>{
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();
    };
    const wash=(x,y,rx,ry,color)=>{
      const r=c.createRadialGradient(x,y,0,x,y,rx);r.addColorStop(0,color);r.addColorStop(1,color.slice(0,7)+'00');
      c.save();c.translate(x,y);c.scale(1,ry/rx);c.translate(-x,-y);
      rect(r,x-rx,y-rx,rx*2,rx*2);c.restore();
    };
    rect(base,0,0,256,256);
    wash(128,161,96,109,skin[2]+'62');
    wash(128,224,80,26,dark+'c0');
    wash(128,101,29,36,skin[2]+'77');
    const brow=blend(a.hair[0],'#241b21',.63);
    // Eye sockets, lids, irises, brows and cheek colour follow the face UVs.
    for(const sign of [-1,1]){
      c.save();
      c.translate(128,128);c.scale(sign,1);
      wash(35,-5,30,21,dark+'e6');
      wash(39,24,32,24,'#cb505342');
      wash(40,12,27,9,skin[2]+'8b');
      wash(12,18,11,28,dark+'92');
      path('#4c252956',1.5,18,-4,31,-14,53,-8);
      c.save();c.beginPath();c.moveTo(18,0);c.quadraticCurveTo(31,-9.8,52,-5);
      c.quadraticCurveTo(44,7.7,18,0);c.clip();
      rect('#ede3d8',14,-10,42,18);dot('#19141d',34,-2,7.3);
      dot('#775343',34,-1.3,5.9);dot('#181625',34,-2,4.4);
      rect('#2e162363',13,-9,42,7);dot('#ffffff',31.5,-3.9,1.9);dot('#dccdb7',37,1,.8);
      c.restore();
      path('#682d31a0',1.1,18,0,39,7.3,53,-5);
      path('#28171d',2.7,17,0,32,-10,54,-5);
      path('#382329',1.4,46,-6,52,-5,55,-7);
      path('#7b413751',1,26,6,38,9,48,3);
      // Angled, tapered eyebrows made of several swept strokes.
      shape(brow,14,-11,14,-17,38,-24,48,-23,59,-17,42,-19,20,-11);
      for(let i=0;i<5;i++) path(brow+'b9',1.1,15+i,-11-i,27,-21-i,45+i,-20-i);
      wash(11,35,9,6,'#63342d78');
      dot('#422222bf',9,34.6,3.3,1.45);
      path(dark+'96',1.4,13,29,19,34,11,37);
      path(skin[2]+'8b',1.6,15,29,18,24,14,23);
      if(gear.has('paint')) shape('#202337',21,11,55,6,51,14,25,17);
      c.restore();
    }
    wash(128,155,8,16,skin[2]+'cb');
    wash(128,165,11,5,dark+'a8');wash(128,200,20,7,dark+'9e');
    const lip=blend(dark,'#a54a50',.46);
    shape(lip,104,188,122,183,128,184,134,183,151,188,134,190,119,190);
    shape(blend(base,'#c76b67',.51),105,188,150,188,135,195,120,195);
    path('#4a2428d9',1.75,104,188,119,186,128,188,136,186,152,188);
    path(skin[2]+'88',1.35,118,191,127,192,138,191);
    if(gear.has('nose')) {rect('#ede0d0',112,145,32,8);rect('#ffffff',113,145,30,3);}
    const shade=blend(kit,'#070e21',.56), bright=blend(kit,'#ffffff',.22);
    for (const front of [false,true]) {
      c.save();c.translate(front?256:0,256);
      c.beginPath();c.rect(0,0,256,256);c.clip();
      const f=c.createLinearGradient(0,0,0,256);
      f.addColorStop(0,shade);f.addColorStop(.34,kit);f.addColorStop(.72,kit);f.addColorStop(1,shade);
      rect(f,0,0,256,256);
      // Sublimated chevrons, micro-stripes, contrasting side inserts and yoke.
      for(let i=-4;i<13;i++){
        const h=i*25;
        shape(keeper?'#ffffff19':'#ffffff0c',0,h,128,h+36,256,h,256,h+7,128,h+42,0,h+7);
        if(red) shape('#56062320',0,h,256,h-95,256,h-80,0,h+8);
      }
      for(let x=0;x<256;x+=5)rect('#ffffff09',x,0,1,256);
      for(const side of [-1,1]){
        c.save();if(side===1){c.translate(256,0);c.scale(-1,1);}
        shape(shade,0,44,38,89,52,210,32,252,0,256);
        shape(trim,18,70,34,84,49,209,42,218);
        shape('#10173399',0,0,128,0,128,front?53:37,0,24);
        shape(trim,0,29,128,front?55:40,128,front?58:43,0,35);
        shape(bright,0,32,99,front?52:39,0,42);
        for(let j=0;j<3;j++)shape('#ffffffbf',26,13+j*5,81,18+j*4,84,21+j*4,28,16+j*5);
        c.restore();
      }
      if(front) {
        shape('#081332',166,65,190,62,188,79,178,85,168,79);
        shape(trim,168,66,188,65,186,77,178,82,170,78);
        shape(shade,171,69,185,67,174,79,177,73);
        shape('#ffffff',63,71,83,63,73,72,82,70,62,77);
        for(let i=0;i<3;i++) dot('#ffea91',172+i*6,59,1.6);
      }
      c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
      if(!front){
        c.font='700 21px Barlow, sans-serif';
        c.fillStyle='white';c.fillText(String(a.name).toUpperCase(),128,64,140);
      }
      c.font='700 '+(front?75:133)+'px Barlow, sans-serif';
      c.strokeStyle='#071126';c.lineWidth=front?4.2:6;
      c.strokeText(a.num,128,front?142:143,135);
      c.fillStyle='#f8feff';c.fillText(a.num,128,front?141:142,135);
      rect(trim,49,234,158,3);
      if(front){rect('#0e1934',164,212,27,9);rect('#cbcfd6',166,214,14,5);}
      c.restore();
    }
    const pixels=c.getImageData(0,0,512,512).data;
    if(a.style===BUZZ)paintBuzz(pixels,a);
    return pixels;
  }
  // Sculpt a head from horizontal sections and local changes in depth.
  // Eyes are recessed into the orbital bones. The bridge, nostrils,
  // lips, chin and cheeks are continuous with the rest of the surface.
  // ── Head geometry ──
  // Cross sections control face width and depth. Check the hairline, glasses and mask after
  // changing the skull.
  function head(m,a) {
    const {skin,accent,gear}=a, level=m.level, n=m.n;
    const dark='#162037', s=skin[1];
    m.bone=1;
    let scalp;
    if(level<2){
      m.ball([0,.002,0],[.092,.122,.104],s,n,5);
    }else{
      const rows=[[-.121,.016,.027,.046],[-.116,.034,.052,.033],[-.1,.055,.07,.016],
        [-.078,.072,.087,.006],[-.046,.083,.098,.001],[-.022,.09,.104,-.003],
        [.006,.09,.108,-.006],[.035,.09,.108,-.006],[.074,.086,.099,-.008],
        [.105,.064,.076,-.012],[.12,.038,.047,-.012],[.126,.004,.008,-.014]];
      const expanded=[];
      for(let i=0;i<rows.length-1;i++){
        const count=level===3?max(1,round((rows[i+1][0]-rows[i][0])/.005)):1;
        // Smooth the transition between jaw, cheek and brow cross sections.
        // Linear interpolation leaves visible horizontal lighting bands.
        for(let k=0;k<count;k++){
          const t=k/count, prev=rows[max(0,i-1)], next=rows[min(i+2,rows.length-1)];
          const a=rows[i], b=rows[i+1], dy=b[0]-a[0];
          expanded.push(a.map((v,j)=>{
            const m0=(b[j]-prev[j])*dy/(b[0]-prev[0]);
            const m1=(next[j]-v)*dy/(next[0]-a[0]);
            return lerp(v,b[j],t*t*(3-2*t))+t*(1-t)*((1-t)*m0-t*m1);
          }));
        }
      }
      expanded.push(rows.at(-1));
      scalp=expanded;
      m.loft(expanded,s,level===3?72:26,.10,(p,t)=>{
        const x=p[0],y=p[1],z=cos(t);
        if(z>0){
          const bulge=(xx,yy,w,h)=>exp(-(((abs(x)-xx)/w)**2+((y-yy)/h)**2));
          p[2]+=(.008*bulge(.047,-.022,.026,.023)-.009*bulge(.033,.001,.020,.011)
            +.006*bulge(.033,.018,.031,.011)+.015*bulge(0,-.014,.009,.036)
            +.014*bulge(0,-.029,.012,.013)+.009*bulge(.012,-.031,.007,.007)
            +.0045*bulge(0,-.052,.022,.01)+.005*bulge(0,-.063,.018,.006)
            +.009*bulge(0,-.100,.026,.017))*z;
          p[3]=128+x*1030;p[4]=clamp(128-y*1030,2,253);
        } else {
          p[3]=x>=0?228:28;
          p[4]=z>-.15?clamp(128-y*1030,2,253):12;
        }
        p[5]=1-.22*max(0,-y/.12-.52)-.1*max(0,y/.12);
        return p;
      });
      // Fill the small opening underneath the mandible.
      m.ball([0,-.108,.051],[.032,.013,.03],s,10,6);
    }
    if(level) for(const d of [-1,1]){
      m.ball([.09*d,-.012,-.016],[.017,.033,.019],skin[1],level===3?14:7);
      if(level>1){
        m.ball([.101*d,-.011,-.011],[.006,.022,.013],blend(s,skin[0],.62),10,6);
        m.sweep([.104*d,-.026,-.009],[.112*d,.025,-.008],[.094*d,.009,-.026],[.003,.004,.005,.004],skin[1]);
      }
      if(gear.has('stud'))m.ball([.102*d,-.033,-.003],[.006,.006,.006],accent,8,6,.7);
    }
    if(gear.has('mask')&&level){
      for(const d of [-1,1]){
        m.sweep([.013*d,-.018,.112],[.065*d,-.029,.089],[.093*d,.014,.019],[.009,.016,.02,.019,.011],dark,.49);
        m.sweep([.008*d,.024,.111],[.058*d,.034,.099],[.093*d,.013,.019],[.011,.012,.013,.013],dark,.52);
      }
      m.sweep([0,.023,.111],[0,.006,.128],[0,-.027,.139],[.015,.011,.009],dark,.5);
    }
    if(gear.has('visor')){
      for(const d of [-1,1]){
        m.ball([d*.039,.001,.103],[.039,.023,.012],accent,12,8,.34);
        m.ball([d*.039,.002,.107],[.036,.02,.012],'#12253d',12,8,.61);
        m.line([d*.064,.004,.103],[d*.104,.01,-.03],.005,dark);
        m.line([d*.038,-.006,.119],[d*.046,.011,.118],.0018,'#a0ebff');
      }
      m.line([-.012,.002,.116],[.012,.002,.116],.004,dark);
    }
    haircut(m,a,scalp);
  }

  // The buzz cut uses the empty upper-right quadrant of the existing player
  // atlas. Map it like a disk, with the crown at the center and no rear seam.
  // Seed the short stubble locally so rebuilding a player never changes play.
  // ── Buzz cut ──
  // Tweak the palette, shading and fitted cap together. Keep the style name aligned with
  // HAIRSTYLES.
  const BUZZ = HAIRSTYLES.indexOf('Buzz cut');
  function smooth(a,b,x) {
    const t=clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  }
  function buzzPalette(a) {
    const skin=rgb(a.skin[1]), root=rgb(a.hair[0]), mid=rgb(a.hair[1]);
    const accent=a.gear.has('streak')?rgb(a.accent):null;
    return (x,z,grain=0)=>{
      const r=sqrt(x*x+z*z), front=z/(r||1);
      // A dense, lined-up front blends into a shorter taper over the ears.
      const brow=smooth(.46,.77,front);
      const fade=smooth(0,.38-.33*brow,1-r+grain*.009);
      const coverage=lerp(.09+.58*brow,1,fade);
      const shade=.63+.29*smooth(.96,.46,r);
      const stripe=accent ? smooth(.095,.04,abs(x-.37-.09*z))*smooth(.83,.57,r) : 0;
      const col=[];
      for(let k=0;k<3;k++){
        let base=lerp(root[k],mid[k],shade);
        if(stripe)base=lerp(base,accent[k],stripe*.88);
        col.push(lerp(skin[k]*.87,base,coverage)+grain*(7+base*.08));
      }
      return col;
    };
  }
  function paintBuzz(pixels,a) {
    const color=buzzPalette(a), random=randomSeed(8401);
    for(let y=0;y<256;y++)for(let x=256;x<512;x++){
      const grain=random()+random()-1;
      const col=color((x-384)/124,(y-128)/124,grain);
      const offset=(y*512+x)*4;
      pixels[offset]=col[0];pixels[offset+1]=col[1];pixels[offset+2]=col[2];pixels[offset+3]=255;
    }
  }
  // Horizontal sections follow the broad temples of the actual head. The
  // old spherical base intersected them. Close the crown and tuck the edge
  // into the forehead so neither grazing views nor a top-down view see gaps.
  function buzzCut(m,a,scalp) {
    const level=m.level, detailed=level>=2, color=buzzPalette(a);
    const textured=detailed && typeof document!=='undefined';
    const sides=[12,20,40,72][level];
    const crown=[
      // height, half-width, half-depth, center Z, atlas radius
      [.074,.091,.105,-.008,.62], [.089,.085,.098,-.009,.53],
      [.102,.076,.089,-.010,.44], [.113,.064,.076,-.011,.35],
      [.122,.049,.059,-.012,.26], [.128,.032,.039,-.013,.17],
      [.131,.016,.020,-.013,.085]
    ];
    const rows=level===3?[0,1,2,3,4,5,6]:level===0?[0,3,5]:[0,2,4,5,6];
    const steps=level===0?[.05,.52]:level===1?[0,.20,.52]:[0,.025,.21,.46,.72];
    m.grid(steps.length+rows.length-1,sides,(u,v,i,j)=>{
      const t=TAU*u, x=sin(t), z=cos(t);
      let y,w,d,cz,r;
      if(j<steps.length){
        const edge=.063+.003*(1-z)-.042*smooth(.69,.48,z)
          -.02*exp(-(((z-.30)/.107)**2))-.077*smooth(-.13,-.91,z);
        const h=steps[j];
        y=lerp(edge,.074,h);
        r=1-.38*h;
        if(detailed){
          // Follow the same interpolated sections as the skin, including the
          // back of the head where the neck curves inward below the ears.
          const k=scalp.findIndex(row=>row[0]>=y);
          const lo=scalp[k-1], hi=scalp[k], f=(y-lo[0])/(hi[0]-lo[0]);
          const thickness=j===0?-.002:(level===2?.0034:.002)+.003*h;
          w=lerp(lo[1],hi[1],f)+thickness;
          d=lerp(lo[2],hi[2],f)+thickness;
          cz=lerp(lo[3],hi[3],f);
        }else if(level===1){
          const f=sqrt(1-((y-.002)/.13)**2);
          w=.098*f-(j?0:.014);d=.112*f-(j?0:.014);cz=0;
        }else{
          w=j?.100:.094;d=j?.112:.104;cz=0;
        }
      }else{
        [y,w,d,cz,r]=crown[rows[j-steps.length]];
        if(level===1){w*=.92;d*=.93;cz=0;}
        else if(!level){w*=1.07;d*=1.06;cz=0;}
      }
      const p=[x*w,y,cz+z*d];
      if(textured){p[3]=384+124*x*r;p[4]=128+124*z*r;}
      else p.tint=color(x*r,z*r);
      return p;
    },p=>p.tint,.035);
    // A single top vertex avoids collapsed triangles and zero-length normals.
    const apex=m.v.length/stride, ring=apex-sides;
    const top=textured?[255,255,255]:color(0,0);
    m.v.push(0,.132,detailed?-.013:0,0,1,0,...top,.035,textured?384:-1,textured?128:-1,m.bone);
    for(let i=0;i<sides;i++)m.i.push(ring+i,ring+(i+1)%sides,apex);
  }

  // Close a ring with one shared pole. This avoids pinholes, collapsed
  // triangles and undefined lighting at the crown and at the ends of locks.
  function hairPole(m,ring,n,p,normal,color,reverse=false){
    const apex=m.v.length/stride;
    m.v.push(...p,...normal,...color,.08,-1,-1,m.bone);
    for(let i=0;i<n;i++){
      const a=ring+i,b=ring+(i+1)%n;
      m.i.push(reverse?b:a,reverse?a:b,apex);
    }
  }
  // The scalp follows the same horizontal sections as the cranium. Embed
  // the bottom edge in the skin, round the temples and cover the nape.
  // ── Scalp and hairline ──
  // Adjust the crown before moving individual locks. Compare all four detail levels with the
  // headband equipped.
  function hairBase(m,a,scalp){
    const {style:s,hair}=a, l=m.level, n=[8,16,32,56][l];
    const shaved=[8,9,10,16].includes(s), puff=s===11;
    const thickness=shaved?.005:[4,6,14].includes(s)?.007:.012;
    const dark=rgb(hair[0]),mid=rgb(hair[1]),skin=rgb(a.skin[1]);
    const low=[0,.025,.56], steps=l===3?[0,.018,.15,.4,.7]:l===2?low:[0,.06,.54];
    const crown=[[.074,.086,.099,-.008],[.091,.078,.092,-.010],[.109,.061,.074,-.012],
      [.121,.041,.050,-.013],[.126,.019,.024,-.014]];
    const top=l===3?crown:[crown[0],crown[2],crown[4]];
    const edge=z=>.060-.042*smooth(.72,.43,z)-.019*exp(-(((z-.3)/.13)**2))-
      (shaved?.056:.086)*smooth(.04,-.88,z);
    m.grid(steps.length+top.length-1,n,(u,v,i,j)=>{
      const t=u*TAU,x=sin(t),z=cos(t);
      let y,w,d,cz;
      if(j<steps.length){
        const h=steps[j];
        y=lerp(edge(z)+.002*sin(t*4),.074,h);
        if(l>=2){
          const k=scalp.findIndex(row=>row[0]>=y),lo=scalp[k-1],hi=scalp[k],f=(y-lo[0])/(hi[0]-lo[0]);
          w=lerp(lo[1],hi[1],f); d=lerp(lo[2],hi[2],f); cz=lerp(lo[3],hi[3],f);
        }else{
          const r=l?sqrt(1-((y-.002)/.126)**2):1;
          w=(l?.094:.098)*r;d=(l?.106:.109)*r;cz=0;
        }
        const grow=j===0?-.004:thickness+.003+(l<2?.003:0);
        w+=grow;d+=grow;
      }else{
        const k=j-steps.length;
        [y,w,d,cz]=top[k];
        const h=k/(top.length-1);
        w+=thickness*(1-.36*h)+.003;
        d+=thickness*(1-.36*h)+.003;
        y+=h*thickness;
        if(l<2){cz*=.45;d+=.004;}
      }
      if(puff){
        const f=smooth(.001,.104,y);
        w*=1+.36*f;d*=1+.19*f;y+=.047*f;
      }
      const pos=[x*w,y,z*d+cz];
      let tint=mix(dark,mid,.48+.38*v+.06*cos(t*19+y*55));
      if(!l && a.gear.has('streak') && i===1 && y>.035)tint=mix(tint,rgb(a.accent),.8);
      pos.tint=shaved?mix(skin,tint,.22+.78*smooth(.004,.075,y)):tint;
      return pos;
    },p=>p.tint,.08);
    hairPole(m,m.v.length/stride-n,n,[0,.133+thickness+(puff?.047:0),-.012],UP,mid);
  }

  // A continuous, tapered strand follows four control points. Transport its
  // frame along the bend so the highlight cannot flip at a vertical tangent.
  // ── Strand geometry ──
  // The path runs from root to tip. Width and depth control thickness. More rows or columns
  // increase the triangle count per lock.
  function hairStrand(m,points,width,depth,tint,roundLock=false){
    const [a,b,c,d]=points;
    const rows=[2,4,6,9][m.level], cols=[4,5,6,9][m.level];
    const start=m.v.length/stride, sections=[];
    let prev;
    for(let j=0;j<=rows;j++){
      const t=j/rows, ab=mix(a,b,t),bc=mix(b,c,t),cd=mix(c,d,t);
      const left=mix(ab,bc,t), right=mix(bc,cd,t);
      const p=mix(left,right,t), axis=unit(sub(right,left));
      let wide;
      if(!prev){
        wide=unit(cross(axis,[p[0],p[1]-.018,p[2]+.008]));
        if(V3.length(wide)<.5)wide=unit(cross(axis,abs(axis[2])<.9?FRONT:UP));
      }else wide=unit(cross(axis,cross(prev,axis)));
      prev=wide;
      const out=unit(cross(wide,axis));
      const r=roundLock?.81+.16*sin(t*PI)-.31*t*t*t:
        (.38+.76*sin(PI*pow(t,.76)))*(.98-.18*t)*sqrt(1.005-t*t);
      sections.push({p,axis,wide,out,r});
    }
    m.grid(rows,cols,(u,v,i,j)=>{
      const {p,wide,out,r}=sections[j];
      const f=u*TAU, pos=add(p,add(mul(wide,sin(f)*width*r),mul(out,cos(f)*depth*r)));
      pos[5]=.72+.24*sin(PI*v*.83)+.085*cos(3*f+.8*v);
      return pos;
    },tint,.115);
    const color=rgb(tint);
    hairPole(m,start,cols,a,mul(sections[0].axis,-1),mul(color,.68),true);
    hairPole(m,start+rows*cols,cols,d,sections[rows].axis,color);
  }

  // ── Hair style index ──
  // 0 Swept, 1 Buzz cut, 2 Spikes, 3 Curls, 4 Top knot, 5 Locs, 6 Ponytail, 7 Curtains, 8 Taper
  // fade, 9 Mohawk, 10 Braids, 11 Afro, 12 Wolf cut, 13 Side part, 14 Twin buns, 15 Mullet, 16
  // Textured crop, 17 Long waves, 18 Quiff.
  // Level 0 draws the distant silhouette. Check it alongside levels 1–3. Streak uses the accent
  // color. Keep strand roots inside the cap.
  function haircut(m,a,scalp){
    const {style:s,hair,accent,gear}=a,l=m.level;
    const [root,mid,light]=hair, band=gear.has('band'),streak=gear.has('streak');
    if(s===BUZZ)buzzCut(m,a,scalp);
    else hairBase(m,a,scalp);
    // Keep the same part, tip lengths and placement when detail changes.
    const tone=(i,mark=false)=>mark&&streak?blend(mid,accent,.84):
      [mid,blend(mid,light,.12),blend(root,mid,.72),blend(mid,light,.06)][abs(i)%4];
    const strand=(pts,r,i,depth=.59,mark=false,round=false)=>
      hairStrand(m,pts,r,r*depth,tone(i,mark),round);
    const pebble=(c,r,color)=>m.ball(c,r,color,l===3?10:l===2?7:5,l===3?7:4,.10);
    const tied=[4,6,14].includes(s), long=[7,12,15,17].includes(s);
    // The far mesh uses the same hairline plus a few defining shapes.
    if(!l){
      if([0,2,8,9,13,18].includes(s)){
        const shift=s===0?-.027:s===18?.022:0;
        const h=s===9?.207:s===2?.19:s===8?.135:s===18?.17:.15;
        pebble([shift,h-.046,s===9?-.011:.02],[s===9?.029:.088,.057,s===9?.103:.085],tone(0));
      }
      if([3,16].includes(s))pebble([0,.093,0],[s===3?.115:.099,s===3?.074:.060,.111],tone(0));
      if(long||s===5||s===10){
        const length=s===17?.23:s===7?.073:s===10?.111:s===12?.126:.16;
        const fall=s===17?.111:s===12?.103:s===15?.072:s===7?.085:s===10?.06:.09;
        m.loft([[-length,.008,.004,-.107],[-length+.025,fall,.042,-.094],
          [.025,fall+.012,.061,-.066],[.107,.066,.048,-.043]],mid,7);
      }
    }else if([3,11,16].includes(s)){
      // Curls grow in overlapping staggered rings, including the lower back.
      const afro=s===11, crop=s===16, rim=afro?.135:crop?.085:.102;
      const count=l===1?3:l===2?5:7;
      for(let j=0;j<count;j++){
        const h=j/(count-1), theta=h*1.55;
        const n=max(1,round((l===1?13:l===2?19:25)*cos(theta)));
        for(let i=0;i<n;i++){
          const t=TAU*(i+.41*j+.15*sin(i*13+j))/n, f=cos(t),x=sin(t), w=1+.16*cos(5*i+17*j);
          const ripple=.18*sin(1.7*i+5.7*j)/count;
          const angle=clamp(theta+ripple*PI,0,1.56);
          const side=cos(angle)*rim;
          const base=afro?.037:crop?.082:.039;
          const y=base+(.036*max(f,0)-(crop?.016:.054)*max(-f,0))*(1-h)+sin(angle)*(afro?.143:crop?.076:.100);
          const r=(afro?.031:crop?.019:.023)*w*(l===1?1.28:l===2?1.08:1);
          const center=[x*side,y+.006*sin(i*13+j),f*side*1.08-.009];
          const color=tone(i+j,abs(x-.4)<.17&&f>.2);
          pebble(center,[r*1.04,r*.99,r],color);
          if(l===3){
            const tip=add(center,mul(unit([x*cos(theta),sin(theta),f*cos(theta)]),r*.73));
            pebble(tip,[r*.44,r*.41,r*.47],blend(color,light,.12));
          }
        }
      }
    }else if(s===5||s===10){
      const braid=s===10, n=braid?9:14;
      if(braid){
        // Cornrows lie on the head instead of dangling in front of the eyes.
        for(let j=-4;j<=4;j++){
          const k=j/4,x=k*.089, z=.09-.049*k*k,y=.059-.045*k*k;
          const r=.0085;
          strand([[x*.89,y,z],[x*1.1,.17-.079*k*k,z*.68],[x*1.12,.184-.077*k*k,-.086],[x*.94,.026,-.105+.038*k*k]],
            r*1.28,j,.88,j===1,true);
        }
      }
      for(let i=0;i<n;i++){
        const t=braid?1.21+3.86*i/(n-1):TAU*i/n;
        const x=sin(t),z=cos(t),front=z>.59;
        const r=braid?.010:.0155;
        const endY=front?.034+.011*sin(i*3):-.091-.029*cos(i*4)+.039*z;
        const anchor=[.092*x,braid?.056:.044+.025*z,.109*z-.008];
        if(!braid)strand([[.019*x,.123,.025*z],[.066*x,.176,.082*z],
          [.112*x,.127,.133*z],anchor],r*1.13,i,.94,i===1,true);
        const end=[.109*x+.008*sin(i*6),endY,.125*z-.009];
        const path=[anchor,[.106*x,.032+.026*z,.119*z-.009],[.119*x,endY+.028,.125*z-.01],end];
        strand(path,r,i,.96,i===1,true);
        if(braid && l>=2)for(let j=1;j<=9;j++){
          const u=j/10;
          const k=mix(mix(path[0],path[1],u),mix(path[1],path[2],u),u);
          const q=mix(mix(path[1],path[2],u),mix(path[2],path[3],u),u);
          pebble(add(mix(k,q,u),[.0024*(j%2?1:-1),0,0]),[.010,.012,.010],tone(i+j,j===7));
        }
      }
    }else if(!tied && s!==BUZZ){
      // Layers fall along the sides and nape, with a separate length and
      // wave pattern for each cut. Tapers and the mohawk keep shaved sides.
      if(s!==8 && s!==9){
        const n=l===1?10:19;
        for(let i=0;i<n;i++){
          const t=1.22+3.84*i/(n-1),x=sin(t),z=cos(t),back=max(0,-z);
          const len=s===17?.171:s===15?.013+.151*back:s===12?.068+.045*back:
            s===7?.022+.024*back:.005+.053*back;
          const w=long?.020:.006, wave=sin(i*13.21);
          strand([[x*.052,.095,z*.071],[x*(.118+w)+(s===17?.028*wave:0),.104,z*.151-.012],
            [x*(.100+w*.42)-(s===17?.026*wave:0),.058-len*.71,z*(.116+w)-.015],
            [x*(.091+w)+wave*(long?.023:.009),-len+.017*sin(i*13.7),z*(.104+w)-.013]],
            l===1?.031:.021,i,.67,i===3);
        }
      }
      if(s===9){
        for(let i=0;i<11;i++){
          const t=i*.276-1.27;
          strand([[0,.044+.062*cos(t),.083*sin(t)],[0,.052+.123*cos(t),.127*sin(t)],
            [.004*sin(i),.051+.152*cos(t),.161*sin(t)-.023],
            [.008*sin(i*9),.030+.184*cos(t),.158*sin(t)-.046]],.027,i,.88,i===7);
        }
      }else if([7,13,17].includes(s)){
        // A central or offset part. Sweep away from the brow and leave the
        // middle of the face open even in the long style.
        const part=s===13?-.041:0;
        for(const d of [-1,1])for(let i=0;i<8;i++){
          const z=.095-.020*i, j=i+(d>0?8:0);
          strand([[part,.094+.026*sin(i*.39),z*.75],
            [part+d*.051,.188-.008*cos(i),z+.039],
            [d*.111,.131,z+.009],
            [d*(.079+.035*i/8),s===17?-.043+.033*sin(i):s===13?.045+.018*sin(i):.016+.023*sin(i),z]],
            .023,j,.63,d>0&&i===1);
        }
      }else{
        const spiky=s===2, fade=s===8, shag=s===12, mullet=s===15, quiff=s===18;
        const n=l===1?7:10;
        for(let row=0;row<(l===1?2:3);row++)for(let i=0;i<n;i++){
          const j=i+row*11,k=2*i/(n-1)-1, x=k*(fade?.065:.076)+.004*sin(j*11);
          const z=.072-row*.052-.024*k*k, y=.091-.031*k*k+.011*row;
          const noise=sin(i*17+row*27);
          let A=[x*.77,y,z*.78],B,C,D;
          if(spiky){
            B=[x,.123,z+.037];C=[1.28*x,.169+.018*noise,z+.01];
            D=[x*1.51+.012*noise,.196+.027*noise-.024*k*k-.012*row,z-.024-.023*row];
          }else if(shag||mullet){
            B=[x,.173-.013*k*k,z+.072];C=[x*1.26,.103+.009*noise,z+.056];
            D=[x*1.18-.013+(mullet?.031:0),(shag?.039:.068)+.016*noise-.025*k*k+.031*row,z+.032];
          }else{
            const shift=fade?.014:quiff?-.072:-.058, rise=fade?.142:quiff?.197:.167;
            B=[x*1.2,y+.046,z+.051];C=[x+shift*.46,rise+.012*noise-.024*k*k,z+(quiff?.066:.019)];
            D=[x+shift,rise-.024+.012*noise-.028*k*k-.009*row,z-(quiff?.017:.036)];
          }
          strand([A,B,C,D],l===1?.026:.021,j,spiky?.91:.69,i===6);
        }
      }
    }
    // Partial fringe softens the straight edge of short styles.
    if(l && [0,2,8,13,18].includes(s)){
      for(let j=0;j<8;j++){
        const x=.016*j-.055,k=x/.07, shift=s===13?.029:s===2?-.008:-.013;
        strand([[x*.70,.082,.047],[x,.112,.109-.025*k*k],
          [x+shift,.073,.118-.021*k*k],[x+shift*.97,.049+.012*sin(j*4)-.009*k*k,.104-.018*k*k]],
          .012,j,.43,j===6);
      }
    }
    if(tied){
      const pony=s===6,twin=s===14;
      if(l)for(let i=0;i<14;i++){
        const u=i/13,x=(2*u-1)*.082;
        strand([[x,.058-.017*abs(x)/.082,.082-.049*(x/.082)**2],[x*1.29,.158,.060],
          [x*.82,.156,-.055],[x*.34,.096,-.086]],.012,i,.51,i===9);
      }
      for(const d of twin?[-1,1]:[0]){
        const base=[d*.064,pony?.069:.117,pony?-.100:-.045];
        pebble(base,[.041,.030,.045],accent);
        if(pony){
          for(let i=l?-3:0;i<=(l?3:0);i++){
            const x=i*.012;
            strand([base,[x*1.7,.100,-.195],[x*1.38,-.073,-.215],[x,-.142+.016*sin(i*4),-.164]],
              l?.023:.055,i,.86,i===1);
          }
        }else{
          const center=add(base,[d*.015,.036,-.014]);
          pebble(center,[.057,.055,.058],mid);
          if(l)for(let i=0;i<9;i++){
            const t=i*TAU/9, x=.076*sin(t),z=.076*cos(t);
            strand([base,add(center,[x,-.026,z]),add(center,[x,.056,z]),add(center,[0,.048,-.005])],
              .023,i,.61,i===1);
          }
        }
      }
    }
    if(band){
      const size=l?24:8;
      m.loft([[.024,.102,.122,-.006],[.028,.112,.127,-.006],[.048,.112,.127,-.006],[.052,.102,.119,-.006]],accent,size);
      if(l){
        m.loft([[.030,.1125,.1275,-.006],[.033,.1125,.1275,-.006]],'#f3f7ff',size);
        for(const d of [-1,1])m.sweep([0,.039,-.131],[d*.034,.018,-.166],[.085*d,-.046,-.179],
          [.012,.016,.008,.001],accent,.23,5);
      }
    }
  }
  // Beyond the detailed kit range, keep a complete 13-joint silhouette with
  // a fitted hair silhouette. Omit fine strands and invisible kit detail.
  // ── Distant players ──
  // Use a few broad shapes that remain recognizable at maximum zoom. Check the outline from both
  // goals.
  function distant(m,a,g){
    const {kit,skin,boots,shorts,hair,socks,keeper,style,gear}=a;
    const s=skin[1],shade=gear.has('tights')?shorts:s;
    m.loft([[-.055,.18*g,.125],[.21,.17*g,.12],[.46,.231*g,.128],[.57,.142*g,.088]],kit,6);
    m.loft([[.542,.075],[.695,.066]],s,5);
    m.bone=1;
    m.loft([[-.117,.053,.071],[-.04,.097,.108],[.06,.094,.106],[.107,.055]],s,6);
    haircut(m,a);
    m.bone=2;m.loft([[-.133,.174*g,.122],[.011,.184*g,.12]],shorts,6);
    for(const d of [3,8]){
      m.bone=d;
      m.loft([[-.016,.104*g,.115],[.22,.105*g,.121]],shorts,5);
      m.loft([[.205,.094,.093],[.469,.066,.072]],shade,5);
      m.bone=d+1;
      m.loft([[0,.065],[.095,.063]],shade,5);
      m.loft([[.07,.065],[.16,.076],[.442,.045]],socks,5);
      m.bone=d+2;
      m.loft([[-.083,.057,.134,.066],[-.032,.063,.135,.069],[.025,.046,.06]],boots[1],6);
      const fore=keeper||gear.has('sleeves')?shorts:s;
      m.bone=d+3;
      m.loft([[-.04,.068],[.057,.078],[.171,.071]],kit,5);
      m.loft([[.15,.061],[.34,.051]],fore,5);
      m.bone=d+4;
      m.loft([[-.02,.05],[.264,.034]],fore,5);
      m.loft([[.24,.037],[.34,.051],[.37,.027]],keeper?'#edfcff':s,5);
    }
    return m.finish();
  }
  // ── Body and kit ──
  // Loft rows start with height, width radius and depth radius, followed by offsets. Match
  // adjacent rings to avoid gaps at joints. Gear keys come from stats.js.
  function makeModel(a,girth,level,portraitOnly=false){
    const m=new Shape(level), {skin,kit,red,keeper,trim,shorts,boots,socks,gear,accent}=a;
    if(level===0)return distant(m,a,girth);
    const s=skin[1], dark='#101930', white='#f3f9ff', n=m.n, g=girth;
    const sleeve=blend(kit,'#0b1434',.76);
    const ring=(y0,y1,r,col,z=0,x=0,depth=r)=>m.loft([[y0,r,depth,z,x],[y1,r,depth,z,x]],col);
    const fine=level>1;
    m.bone=0;
    // Neck, trapezius, rib cage, compressed waist and a loose hem. The change
    // in cross section at the pecs and shoulders carries the garment's folds.
    m.loft([[.476,.092,.076,0,0,.64],[.556,.079,.069,.006,0,.79],[.613,.062,.061,.014,0,.72],
      [.699,.065,.063,.019,0,.55],[.736,.069,.057,.013,0,.57]],s);
    const torso=[[-.036,.199,.146,.001,0,.78],[-.019,.197,.143,.002,0,.92],[.002,.19,.138,.003],
      [.028,.174,.122,.002,0,.93],[.049,.18,.124,.003],[.073,.166,.115,0,0,.92],[.107,.161,.115],
      [.18,.165,.116],[.245,.176,.12],[.319,.191,.126,.001],[.377,.204,.137,.004],
      [.419,.213,.141,.003],[.475,.231,.128,-.004],[.503,.234,.115,-.007],[.532,.213,.101,-.007],
      [.552,.165,.091,-.005],[.579,.105,.086,.002],[.585,.078,.073,.005]];
    const rings=level>=2?torso:torso.filter((_,i)=>[0,2,7,11,14,17].includes(i));
    m.loft(rings,kit,n,.07,(p,t,i)=>{
      const x=sin(t),z=cos(t),y=p[1];
      const fold=fine?(.004*sin(t*12+y*22)+.002*sin(t*19-y*35))*max(.14,1-y*2.45):0;
      // A wider, less elliptical hem sits over the shorts. Fabric follows
      // the hip contour instead of narrowing between the two thighs.
      const hem=clamp((.093-y)*10);
      p[0]=(p[0]*(1+.16*z*z*hem)+fold*x)*g;
      p[2]+=.17*x*x*p[2]*hem+fold*z;
      if(fine)p[2]+=.008*max(0,z)*exp(-(((abs(p[0])-.094)/.071)**2+((y-.399)/.076)**2));
      p[5]*=1-.095*x*x;
      // UVs meet at the underarm. Compress the side seams so neither panel
      // interpolates through the other across a triangle.
      return p;
    });
    const end=m.v.length/stride,first=end-rings.length*n;
    if(level>0){
      const copies=new Map();
      function mapped(j,front){
        const key=j*2+Number(front);
        if (copies.has(key))return copies.get(key);
        const offset=m.v.length/stride;
        const data=m.v.slice(j*stride,j*stride+stride);
        const u=sin((j-first)%n/n*TAU);
        data[6]=data[7]=data[8]=255*(data[6]/rgb(kit)[0]);
        data[10]=(front?384:128)+(front?-1:1)*u*115;
        data[11]=257+clamp((.59-data[1])/.64)*252;
        m.v.push(...data);copies.set(key,offset);
        return offset;
      }
      for(let j=m.i.length-6*(rings.length-1)*n;j<m.i.length;j+=3){
        const front=cos(((m.i[j]-first)%n+.5)/n*TAU)>0;
        for(let k=0;k<3;k++)m.i[j+k]=mapped(m.i[j+k],front);
      }
    }
    m.loft([[.563,.119,.097,.006],[.588,.093,.084,.005],[.591,.070,.068,.007]],dark,n,.11,
      (p,t)=>{p[1]-=.043*max(0,cos(t))**6;return p;});
    if(level)m.loft([[.572,.111,.096,.007],[.579,.106,.094,.007]],trim,n,.14,
      (p,t)=>{p[1]-=.044*max(0,cos(t))**6;return p;});
    if(gear.has('collar'))m.loft([[.54,.126,.108],[.57,.111,.105],[.59,.084,.094],[.63,.085,.085],[.646,.084,.085]],dark);
    const firstHead=m.v.length;
    head(m,a);
    // Small proportional allowance for readable faces at play distance.
    for(let k=firstHead;k<m.v.length;k+=stride){
      m.v[k]*=1.068; m.v[k+1]*=1.044; m.v[k+2]*=1.035;
    }
    if(portraitOnly && level<3)return m.finish();
    if(!portraitOnly){
      m.bone=2;
      // A continuous upper panel joins both short legs at the waistband.
      m.loft([[-.161,.141*g,.062,-.009,0,.66],[-.127,.189*g,.119,-.006,0,.95],
        [-.096,.201*g,.135,-.004],[-.061,.196*g,.135,-.002],
        [-.026,.184*g,.128,-.001,0,.71],[.035,.147*g,.094,-.002,0,.63]],shorts,n,.045,(p,t)=>{
          p[0]*=1+.21*cos(t)**2;
          p[2]*=1+.23*sin(t)**2;
          return p;
        });
    }
    for(const d of [-1,1]){
      const index=d===-1?3:8;
      if(!portraitOnly) {
        m.bone=index;
        // Thigh, kneecap and two loose short legs. Shadows at the hem
        // and under the kneecap are baked into the vertex colours.
        const thigh=gear.has('tights')?dark:s;
        m.loft([[.142,.092*g,.105,0,0,.62],[.231,.085*g,.096,.006,0,.62],
          [.274,.081*g,.089,.005,0,.88],[.341,.071*g,.079,.002],[.398,.058*g,.063,.002],
          [.439,.059*g,.064,.003],[.471,.055*g,.052,.003,0,.96],[.493,.017,.02]],thigh);
        m.loft([[-.022,.046*g,.055,0,0,.78],[.022,.071*g,.080,-.001],[.076,.096*g,.113,-.003],
          [.119,.105*g,.128,-.003],
          [.184,.105*g,.119,.006],[.217,.106*g,.118,.007],[.239,.106*g,.115,.008],
          [.242,.085*g,.099,.006,0,.59]],shorts,n,.09,(p,t)=>{
          p[0]+=.003*sin(7*t)*g;p[1]-=.009*sin(t)*d;return p;
        });
        if(level){
          ring(.212,.229,.112*g,kit,.008,0,.121);
          ring(.201,.206,.112*g,trim,.008,0,.121);
          m.line([d*.096*g,.062,-.01],[d*.106*g,.218,.004],.012,kit);
          if(fine)m.line([d*.104*g,.066,.001],[d*.113*g,.215,.008],.004,trim);
        }
        if(gear.has('knee')&&d<0){
          ring(.35,.467,.073,dark,0,0,.083);
          ring(.357,.372,.074,accent,0,0,.084);
          m.ball([0,.424,.061],[.052,.053,.027],'#253556',10);
        }
        m.bone=index+1;
        m.loft([[-.016,.058,.058],[.025,.058,.057],[.075,.058,.062,-.009],
          [.107,.06,.065,-.011]],thigh);
        m.loft([[.075,.062,.065,-.008],[.115,.066,.074,-.014],[.167,.065,.075,-.017],
          [.225,.06,.065,-.018],[.315,.043,.046,-.01],[.37,.036,.041,-.007],
          [.415,.04,.046,-.002],[.457,.044,.053]],socks,n,.057);
        if(level){
          ring(.072,.101,.065,red&&!keeper?kit:shorts,-.008,0,.071);
          ring(.097,.107,.066,trim,-.01,0,.075);
          ring(.116,.123,.067,white,-.013,0,.076);
          if(gear.has('sock'))ring(.31,.356,.045,accent,-.01,0,.049);
          if(fine)for(let i=0;i<3;i++)ring(.379+.011*i,.385+.011*i,.041,socks,-.002,0,.05);
        }
        // Sculpted football boot with toe box, heel counter, sole, laces and studs.
        m.bone=index+2;
        m.loft([[-.076,.052,.123,.064],[-.062,.058,.136,.07],[-.041,.059,.138,.07],
          [-.025,.056,.123,.058],[-.012,.051,.101,.044],[.009,.045,.064,.013],[.026,.043,.054,.002]],
          boots[1],n,.34,(p,t,j)=>{p[1]-=max(0,p[2]-.064)*.093*(j>1?1:0);return p;});
        m.loft([[-.081,.039,.114,.065],[-.076,.055,.131,.069],[-.062,.06,.137,.07]],
          boots[0],n,.23);
        if(level){
          m.line([d*.049,-.011,.022],[d*.052,-.05,.118],.009,dark);
          if(fine)for(let i=0;i<4;i++){
            m.line([-.023,.011-.011*i,.041+i*.022],[.023,.011-.011*i,.046+i*.022],.0035,gear.has('laces')?accent:white);
          }
          if(level===3)for(const q of [-1,1])for(const z of [-.02,.092,.144])
            m.ball([q*.026,-.081,z],[.009,.010,.011],dark,6,4);
        }
      }
      // Deltoids, biceps, forearms, wrist and fingers.
      m.bone=index+3;
      const compression=keeper||gear.has('sleeves')||(d<0&&gear.has('oneSleeve'));
      const arm=compression?sleeve:s;
      m.loft([[-.036,.028,.038],[-.021,.059*g,.067],[.014,.077*g,.087],[.053,.079*g,.086],
        [.109,.072*g,.079],[.178,.071*g,.073],[.184,.059*g,.063,0,0,.71]],kit,n,.11);
      if(level){
        ring(.149,.176,.074*g,shorts,0,0,.079);
        ring(.155,.163,.075*g,trim,0,0,.081);
        if(gear.has('armband')&&d<0){
          ring(.062,.142,.08*g,accent,0,0,.086);
          ring(.09,.102,.081*g,dark,0,0,.088);
        }
      }
      if(portraitOnly)continue;
      m.loft([[.139,.051*g,.061,.001,0,.58],[.189,.058*g,.068,.005,0,.86],[.225,.056*g,.067,.003],
        [.259,.048*g,.056],[.307,.044*g,.05,-.007],[.34,.028,.033,-.006]],arm);
      m.bone=index+4;
      m.loft([[-.017,.038,.044],[.027,.05*g,.055],[.067,.049*g,.056,.004],
        [.16,.036,.042,.003],[.227,.029,.034],[.27,.031,.034]],arm);
      if(gear.has('wrap')&&d>0){
        ring(.064,.165,.049,accent,.003,0,.057);
        if(fine)for(let i=0;i<4;i++)ring(.074+i*.02,.078+i*.02,.05,white,.003,0,.058);
      }
      const gloves=keeper||gear.has('gloves'),hand=keeper?'#e7f1ff':gloves?dark:s,sz=keeper?1.3:gloves?1.09:1;
      if(gloves||gear.has('tape'))ring(.202,.264,.036*sz,gloves?shorts:accent,0,0,.042*sz);
      if(gloves)ring(.21,.223,.038*sz,accent,0,0,.044*sz);
      m.ball([0,.296,0],[.029*sz,.064*sz,.046*sz],hand,level===3?12:7,6,.13);
      if(level>0){
        m.ball([-.014*d,.303,.042*sz],[.016*sz,.04*sz,.016*sz],hand,7,5);
        if(fine) for(let j=0;j<4;j++){
          const z=(j-1.5)*.021*sz;
          m.sweep([0,.322,z],[0,.365,z],[-.021*d,.383-abs(j-2)*.012,z+.001],[.012*sz,.012*sz,.010*sz,.005],hand,1,6);
        }
        if(gloves)m.ball([.026*sz*d,.294,0],[.007,.042,.034],accent,8,5);
      }
    }
    return m.finish();
  }

  // Triangle renderer with a per-pixel depth buffer. It renders into a tight
  // crop around each actor, then composites the crop into the pitch in the
  // existing ball / player order. The same path works offline without WebGL.
  // ── Software drawing ──
  // Scratch buffers and depth testing are shared across draws. Check portraits as well as the
  // match if changing sampling or texture lookup.
  const scratch={};
  function buffer(w,h) {
    const size=w*h;
    if(!scratch.depth || size>scratch.depth.length){
      const cap=2**ceil(Math.log2(max(256,size)));
      scratch.depth=new Float32Array(cap);
      scratch.pixel=new Uint8ClampedArray(cap*4);
      scratch.packed=new Uint32Array(scratch.pixel.buffer);
    }
    scratch.depth.fill(Infinity,0,size);
    scratch.packed.fill(0,0,size);
    return scratch;
  }
  function rasterize(screen,ids,w,h,texture) {
    const {depth,pixel}=buffer(w,h);
    for(let j=0;j<ids.length;j+=3){
      const a=ids[j]*9,b=ids[j+1]*9,c=ids[j+2]*9;
      const x=screen[a],y=screen[a+1],x1=screen[b],y1=screen[b+1],x2=screen[c],y2=screen[c+1];
      const dx=x1-x,dy=y1-y,ex=x2-x,ey=y2-y,area=dx*ey-dy*ex;
      if(abs(area)<.012)continue;
      const left=max(0,ceil(min(x,x1,x2))),right=min(w-1,floor(max(x,x1,x2)));
      const top=max(0,ceil(min(y,y1,y2))),bottom=min(h-1,floor(max(y,y1,y2)));
      if(right<left||bottom<top)continue;
      const bx=ey/area,by=-ex/area,cx=-dy/area,cy=dx/area;
      const uv=texture&&screen[a+6]>=0&&screen[b+6]>=0&&screen[c+6]>=0;
      for(let i=top;i<=bottom;i++){
        let v=bx*(left-x)+by*(i-y),t=cx*(left-x)+cy*(i-y);
        for(let k=i*w+left,end=i*w+right;k<=end;k++,v+=bx,t+=cx){
          const u=1-v-t;
          if(u<-.00001 || v<-.00001 || t<-.00001)continue;
          const d=screen[a+2]*u+screen[b+2]*v+screen[c+2]*t;
          if(d>=depth[k])continue;
          depth[k]=d;
          let red=screen[a+3]*u+screen[b+3]*v+screen[c+3]*t;
          let green=screen[a+4]*u+screen[b+4]*v+screen[c+4]*t;
          let blue=screen[a+5]*u+screen[b+5]*v+screen[c+5]*t;
          const spec=screen[a+8]*u+screen[b+8]*v+screen[c+8]*t;
          if(uv) {
            const uu=round(screen[a+6]*u+screen[b+6]*v+screen[c+6]*t);
            const vv=round(screen[a+7]*u+screen[b+7]*v+screen[c+7]*t);
            const index=(vv*512+uu)*4;
            red*=texture[index];green*=texture[index+1];blue*=texture[index+2];
          }
          const off=k*4;
          pixel[off]=red+spec;pixel[off+1]=green+spec*1.07;pixel[off+2]=blue+spec*1.22;pixel[off+3]=255;
        }
      }
    }
    return pixel;
  }
  // Transform each joint once, then light its vertices with a key, fill,
  // overhead stadium wash and two cool grazing lights. Lights stay in world
  // space during an orbit. Workshop lighting stays fixed as the player turns.
  function projectMesh(view,p,base,model,pose,ss,studio,tex){
    const bones=skeleton(pose);
    const yaw=pose.yaw-view.cam.yaw,ct=studio?1:view.ct,st=studio?0:view.st;
    const C=cos(yaw),S=sin(yaw),height=pose.stature;
    const slope=studio?(base.y-view.project(0,0,1).y)/base.s:0;
    const scale=studio?base.s:view.focal;
    const camera=bones.map(frame=>frame.flatMap(v=>{
      const right=C*v[0]+S*v[2],forward=C*v[2]-S*v[0];
      return [right,ct*v[1]+st*forward,ct*forward-st*v[1]];
    }));
    const v=model.vertices,count=v.length/stride;
    if(!scratch.screen || scratch.screen.length<count*9)scratch.screen=new Float32Array(count*12);
    const screen=scratch.screen;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const yawC=studio?1:view.cos,yawS=studio?0:view.sin;
    const mainX=-.45*yawC+.52*yawS, mainZ=-.52*yawC-.45*yawS;
    const sideX=.65*yawC-.43*yawS,sideZ=.43*yawC+.65*yawS;
    const width=view.w, h=view.h;
    for(let k=0,i=0;i<count;i++,k+=stride){
      const f=camera[v[k+12]],x=v[k],y=v[k+1],z=v[k+2];
      const X=(f[0]+x*f[3]+y*f[6]+z*f[9])*height;
      const Y=(f[1]+x*f[4]+y*f[7]+z*f[10])*height;
      const Z=(f[2]+x*f[5]+y*f[8]+z*f[11])*height;
      const distance=max(.05,base.d+Z);
      const px=studio?base.x+X*scale:width/2+((base.x-width/2)*base.d+X*scale)/distance;
      const py=studio?base.y-(Y+slope*Z)*scale:h/2+((base.y-h/2)*base.d-Y*scale)/distance;
      x0=min(x0,px);x1=max(x1,px);y0=min(y0,py);y1=max(y1,py);
      const u=v[k+3],w=v[k+4],t=v[k+5];
      const nx=f[3]*u+f[6]*w+f[9]*t,ny=f[4]*u+f[7]*w+f[10]*t,nz=f[5]*u+f[8]*w+f[11]*t;
      const up=ny*ct-nz*st,front=nz*ct+ny*st;
      const lit=max(0,nx*mainX+up*.725+front*mainZ);
      const fill=max(0,nx*sideX+up*.62+front*sideZ);
      const rim=max(0,1-abs(nz)),edge=rim*rim*max(0,up*.4+.6);
      const light=(studio?.55:.58)+.11*up+.54*lit+.31*fill+.09*max(0,-nz);
      const shine=max(0,.32*nx+.56*ny-.764*nz),sp=shine*shine*shine*shine;
      const ao=v[k+10]>=0&&tex?v[k+6]/255:0;
      const j=9*i;
      screen[j]=px;screen[j+1]=py;screen[j+2]=distance;
      screen[j+3]=(ao||v[k+6])*light;
      screen[j+4]=(ao||v[k+7])*(light+.04*fill);
      screen[j+5]=(ao||v[k+8])*(light+.1*fill+.085*(1-lit));
      screen[j+6]=v[k+10];screen[j+7]=v[k+11];
      screen[j+8]=edge*(studio?48:66)+v[k+9]*225*sp*sp*sp*sp;
    }
    x0=max(0,floor(x0)-1);y0=max(0,floor(y0)-1);
    x1=min(width,ceil(x1)+1);y1=min(h,ceil(y1)+1);
    if(x1<=x0||y1<=y0)return null;
    ss=min(ss,1050/max(x1-x0,y1-y0));
    const w=ceil((x1-x0)*ss),hh=ceil((y1-y0)*ss);
    for(let i=0;i<count*9;i+=9){
      screen[i]=(screen[i]-x0)*ss-.5;
      screen[i+1]=(screen[i+1]-y0)*ss-.5;
    }
    return {screen,w,h:hh,left:x0,top:y0,scale:ss};
  }
  // ── Caching and detail ──
  // Larger cache limits use more memory. Reload after changing appearance logic so old meshes
  // are rebuilt.
  function cached(map,key,limit,fn){
    if(map.has(key)){
      const item=map.get(key);map.delete(key);map.set(key,item);
      return item;
    }
    if(map.size>=limit)map.delete(map.keys().next().value);
    const value=fn();map.set(key,value);return value;
  }
  function prepare(view,p,g,level,portrait) {
    const pose=playerPose(p,g,view.cam.yaw);
    const look=appearance(p,g.me===p);
    const key=look.key+'#'+pose.girth+'/'+level+'/'+portrait;
    const mesh=cached(cache,key,74,()=>makeModel(look,pose.girth,level,portrait));
    const tex=level>0?cached(atlasCache,look.key,32,()=>paint(look)):null;
    return {pose,key,mesh,tex,textureKey:tex?look.key:''};
  }
  function draw(view,p,g,base) {
    const studio=view.cam.range==null, large=studio&&view.w>=500;
    const active=g.me===p, s=base.s, high=view.quality==='high', fast=view.fastMode;
    const level=studio?(large?3:2):active||s>(fast?130:high?54:89)?2:
      s>(fast?50:high?22:38)||g.owner===p?1:0;
    const {pose,mesh,tex}=prepare(view,p,g,level,studio&&!large);
    const samples=studio?(large?1.72:1.2):fast?(active?1.47:1.05):high?2:active?1.8:1.5;
    const crop=projectMesh(view,p,base,mesh,pose,samples,studio,tex);
    if(!crop)return;
    const {screen,w,h,left,top,scale}=crop;
    const pixels=rasterize(screen,mesh.indices,w,h,tex);
    if(typeof document!=='undefined'){
      if(!scratch.canvas){
        scratch.canvas=document.createElement('canvas');scratch.ctx=scratch.canvas.getContext('2d');
      }
      const c=scratch.canvas;
      if(c.width<w)c.width=ceil(w/128)*128;
      if(c.height<h)c.height=ceil(h/128)*128;
      scratch.ctx.putImageData(new ImageData(pixels.subarray(0,w*h*4),w,h),0,0);
      view.c.drawImage(c,0,0,w,h,left,top,w/scale,h/scale);
    }
    return {crop,mesh,pixels};
  }
  return {draw,prepare,skeleton,appearance,makeModel,reset(){cache.clear();atlasCache.clear();}};
})();
