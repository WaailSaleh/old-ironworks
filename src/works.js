// Moving machinery for the three landings. Batch the fixed timber and metalwork
// by finish so discovering a large room doesn't cost a draw call for every bolt.
import { mineWorks } from "./mine.js";
import { kilnWorks } from "./kiln.js";
import * as THREE from "../vendor/three/three.min.js";

const ink = "#292438", steel = "#475169", plate = "#829299", rivet = "#ffd483", oak = "#905139", board = "#cb7840", deep = "#472c37", red = "#c44332", paint = "#287477", light = "#ffcd69";
const tau = 2 * Math.PI;
export function workshop({scene, level, yOf, cellAt, moving, seen}) {
  const box = new THREE.BoxGeometry(), finishes = new Map(), fixed = new Map();
  function material(colour) {
    if (!finishes.has(colour)) finishes.set(colour, colour[0] === "+" ? new THREE.MeshBasicMaterial({color:colour.slice(1)}) : new THREE.MeshLambertMaterial({color:colour}));
    return finishes.get(colour);
  }
  function group(x,y,z,parent=scene) {
    const g = new THREE.Group(); g.position.set(x,y,z); parent.add(g); return g;
  }
  function beam(g,x,y,z,w,h,d,c,angle=0) {
    const o = new THREE.Mesh(box,material(c)); o.position.set(x,y,z); o.scale.set(w,h,d); o.rotation.z=angle; o.castShadow=o.receiveShadow=true; g.add(o); return o;
  }
  function freeze(g) {
    g.updateWorldMatrix(true,true);
    g.traverse(o=>{
      if(!o.isMesh) return;
      if(!fixed.has(o.material)) fixed.set(o.material,[]);
      fixed.get(o.material).push(o.matrixWorld.clone());
    });
    g.removeFromParent();
  }
  function wheel(x,y,z,size,spin) {
    const g = group(x,y,z); g.scale.setScalar(size);
    for(let i=0;i<12;i++){
      const a=i*tau/12, s=Math.sin(a), c=Math.cos(a);
      beam(g,s*.88,c*.88,0,.49,.19,.23,board,-a);
      beam(g,s*1.04,c*1.04,0,.18,.21,.24,steel,-a);
      if(i%2===0) beam(g,s*.45,c*.45,0,.14,.78,.15,oak,-a);
    }
    beam(g,0,0,0,.46,.46,.38,steel); beam(g,0,0,.24,.24,.24,.13,rivet);
    // One mesh per finish on each rotating shaft.
    const by = new Map();
    for(const o of [...g.children]) { o.updateMatrix(); if(!by.has(o.material)) by.set(o.material,[]); by.get(o.material).push(o.matrix.clone()); g.remove(o); }
    batch(g,by);
    let last=null, elapsed=0;
    moving.push(t=>{const dt=last===null?0:Math.max(0,Math.min(.1,t-last)); last=t; elapsed+=dt; g.rotation.z+=spin(dt,elapsed);});
  }
  function batch(parent,map) {
    for(const [mat,parts] of map) {
      const mesh = new THREE.InstancedMesh(box,mat,parts.length);
      parts.forEach((m,i)=>mesh.setMatrixAt(i,m)); mesh.castShadow=mesh.receiveShadow=true; parent.add(mesh);
    }
  }
  function steam(x,y,z) {
    const vapour = new THREE.MeshBasicMaterial({color:"#fff3cd",transparent:true,opacity:.34,depthWrite:false});
    const puffs = Array.from({length:6},()=>{const o=new THREE.Mesh(box,vapour);scene.add(o);return o;});
    moving.push(t=>puffs.forEach((o,i)=>{const a=(t*.45+i/6)%1;o.position.set(x+a*.9+Math.sin(a*7+i)*.09,y+a*2.1,z);o.rotation.z=a*3;o.scale.setScalar(Math.sin(a*Math.PI)*(.1+.26*a));}));
  }
  function girder(g,x,y,z,w,h) {
    for(const s of [-1,1]) beam(g,x+s*w/2,y+h/2,z,.18,h,.25,steel);
    for(let i=0;i<=2;i++)beam(g,x,y+i*h/2,z,w+.22,.15,.27,ink);
    for(const s of [-1,1]) beam(g,x,y+h/2,z,.13,Math.hypot(w,h),.12,plate,s*Math.atan2(w,h));
  }
  function flag(g,x,y,z,c) {
    beam(g,x,y,z,.11,2.3,.12,ink);
    for(let i=0;i<5;i++) beam(g,x+.1+i*.15,y+.85-i*.04,z,.16,.63-i*.078,.07,i===1?rivet:c);
  }
  const kinds = {
    ...mineWorks({yOf, moving, seen, beam, group, cellAt}),
    ...kilnWorks({scene, level, yOf, moving, seen, beam, wheel, group, cellAt}),
    headframe(g,p) {
      for(const s of [-1,1]) {
        girder(g,s*4.6,0,0,1.25,9.1);
        beam(g,s*3.4,4.1,-1,.6,8.2,1.5,oak);
        for(const u of [1,2])beam(g,s*(2.7+.12*u),4.75,1.1,.065,9.5,.065,ink);
      }
      for(let f=0;f<3;f++){
        const y=f*2.65;
        beam(g,0,y+1.23,-.8,8.4,2.48,.45,f===1?paint:deep);
        for(let i=-3;i<=3;i++) {
          beam(g,i,y+1.4,-.5,.79,1.37,.2,ink);
          beam(g,i,y+1.41,-.385,.65,1.15,.1,i===f?steel:"+"+light);
          beam(g,i,y+1.41,-.29,.09,1.18,.1,oak);
          beam(g,i,y+1.45,-.29,.68,.08,.1,oak);
        }
        beam(g,0,y+.12,.25,10.7,.27,2.1,steel);
        beam(g,0,y+.24,1.31,10.7,.12,.08,board);
        beam(g,0,y+.88,1.23,10.2,.07,.08,ink);
        for(let i=-5;i<=5;i++)beam(g,i,y+.55,1.23,.08,.69,.08,ink);
      }
      beam(g,0,8.01,0,11,.26,2.15,ink);
      beam(g,0,9.04,0,10.6,.32,.5,oak); flag(g,4.65,10,0,red);
      wheel(p.x,p.y+8.96,p.z+.46,1.15,dt=>-dt*.65);
      for(const x of [-1.1,1.1])beam(g,x,4.5,.57,.08,8.95,.08,ink);
      const cage=group(p.x,p.y,p.z+1.4);
      for(const x of [-.9,.9])beam(cage,x,1,0,.12,2,.12,red);
      for(const y of [0,2])beam(cage,0,y,0,2,.2,1,steel);
      beam(cage,0,.43,0,1.7,.66,.23,oak);
      moving.push(t=>cage.position.y=p.y+.28+(1-Math.cos(t*.56))*2.8);
      steam(p.x-4.6,p.y+9.2,p.z);
    },
    cage(g,p) {
      beam(g,0,.04,0,2.18,.1,2.1,steel);
      for(const x of [-.97,.97]){
        beam(g,x,1.45,-.86,.16,2.9,.19,ink);
        beam(g,x,1.3,.74,.1,2.6,.11,oak);
        for(let i=0;i<5;i++)beam(g,x,.52+i*.4,-.86,.19,.19,.23,light);
        beam(g,x*.53,3.6,-.65,.055,2.3,.06,ink);
      }
      beam(g,0,2.68,-.5,2.42,.24,1,paint);
      beam(g,0,2.71,.04,.95,.69,.12,ink);
      for(const s of [-1,1])beam(g,.137*s,2.72,.13,.12,.44,.1,"+"+light,s*(p.up?1:-1)*.8);
      for(let i=-3;i<=3;i++) beam(g,i*.285,.112,.95,.17,.03,.16,i%2?light:ink);
      wheel(p.x,p.y+3.2,p.z-.8,.48,dt=>dt*.55);
    },
    flywheel(g,p) {
      const active = () => !p.still && (!p.motor || cellAt(...p.motor).broken);
      for(const x of [-.62,.62])beam(g,x,.62,0,.14,1.27,.2,steel);
      const ease=t=>.5-.5*Math.cos(Math.min(1,t/2.35)*Math.PI);
      wheel(p.x,p.y+1.24,p.z+.16,.95,(dt,t)=>p.once ? tau*(ease(t)-ease(t-dt)) : active()?dt*1.34:0);
      if(!p.once && !p.still)wheel(p.x+.95,p.y+1.89,p.z+.18,.43,dt=>active()?-dt*2.96:0);
    },
    winder(g,p) {
      beam(g,0,.13,0,2.8,.26,1.12,ink);
      for(const s of [-1,1]) {beam(g,s*1.15,.72,0,.22,1.42,.92,paint);beam(g,s*1.15,1.44,0,.43,.16,1,light);}
      for(let i=-5;i<=5;i++)beam(g,i*.17,1,0,.155,1.03,1.02,i%2?board:oak);
      beam(g,0,1.54,.15,.27,.15,1.32,red);
      const spare=group(p.x,p.y+.58,p.z+1);
      for(const x of [-.47,.47])beam(spare,x,0,0,.13,.86,.88,rivet);
      beam(spare,0,0,0,.89,.65,.62,steel);
      moving.push(()=>spare.visible=!seen(p.taken));
    },
    worksLamp(g,p) {
      beam(g,0,1.15,0,.1,2.3,.12,ink);
      for(const y of [1.62,2.1])beam(g,0,y,.14,.42,.13,.44,steel);
      beam(g,0,1.88,.14,.26,.44,.29,"+"+light);
      const halo=beam(group(p.x,p.y+1.88,p.z+.14),0,0,0,.46,.5,.45,rivet);
      halo.material=new THREE.MeshBasicMaterial({color:light,transparent:true,opacity:.2,depthWrite:false});
      moving.push(t=>halo.material.opacity=.14+.07*Math.sin(t*3+p.x));
    },
    worksWindow(g) {
      beam(g,0,1.6,0,3.4,2.9,.22,deep);
      for(let i=-2;i<=2;i++)for(let j=0;j<3;j++)beam(g,i*.61,.81+j*.79,.14,.5,.67,.12,j===2?"#ffdf96":i===1?paint:"#d37839");
      beam(g,0,3.07,.13,3.7,.2,.53,steel);
    },
    worksBench(g) {
      beam(g,0,.91,0,2.28,.18,.9,oak);
      for(const x of [-.9,.9])beam(g,x,.42,0,.17,.85,.66,deep);
      for(let i=0;i<4;i++)beam(g,-.75+i*.45,1.06,.1,.15,.13,.52,i===2?light:steel,.05);
    },
    cargo(g){ for(const [x,y] of [[-.5,0],[.5,0],[0,.83]]){beam(g,x,y+.42,0,.94,.82,.92,oak); for(const s of [-1,1]) beam(g,x+s*.32,y+.42,0,.08,.87,.96,steel);beam(g,x,y+.46,.48,.34,.21,.05,rivet);} },
    manifold(g,p){ for(let i=0;i<3;i++){const h=1.4+i*.6;beam(g,i*.47,h/2,0,.32,h,.34,board);for(const y of [.26,h-.1])beam(g,i*.47,y,0,.45,.2,.44,steel);}steam(p.x+.94,p.y+2.6,p.z); },
    kettle(g,p){beam(g,0,.4,0,.66,.79,.67,steel);beam(g,0,.82,0,.74,.14,.76,ink);beam(g,.42,.68,0,.24,.28,.21,rivet);steam(p.x+.42,p.y+.75,p.z);},
    dockFlag:g=>flag(g,0,1.17,0,red),
    swingSign(g){flag(g,0,1.14,0,paint);beam(g,.3,.94,.07,.7,.28,.1,rivet);},
    toolRoll(g){beam(g,0,.1,0,1.2,.2,.62,red);for(let i=0;i<4;i++)beam(g,i*.25-.4,.23,0,.12,.1,.7,plate);}
  };
  for(const p of level.props) if(kinds[p.kind] && (!p.appears || seen(p.appears))){
    const y=p.y??yOf(cellAt(Math.floor(p.x),Math.floor(p.z)).height),g=group(p.x,y,p.z);
    kinds[p.kind](g,{...p,y});
    if (p.kind==="toolRoll") moving.push(()=>g.visible=!seen(p.taken)); else freeze(g);
  }
  batch(scene,fixed);
  return k=>!!kinds[k];
}
