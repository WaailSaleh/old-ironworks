// The pitcher's drawing. One mask hinge, a throwing arm and a fixed-size marker. The four teeth
// and the open diamond communicate timing even with sound and motion off.
import * as THREE from "../../../vendor/three/three.min.js";

const ink = "#2c2233", rock = "#56465a", brass = "#ffbd55", glow = "+#ff7826", hot = "+#ffdd64", tau = Math.PI * 2;

export function makePitcher(scene, yOf, radius) {
  const box=new THREE.BoxGeometry(), materials=new Map();
  function group(parent) { const g=new THREE.Group();parent.add(g);return g; }
  function piece(parent,x,y,z,w,h,d,colour,angle=0) {
    if(!materials.has(colour)) materials.set(colour,colour.startsWith("+")
      ? new THREE.MeshBasicMaterial({color:colour.slice(1)})
      : new THREE.MeshLambertMaterial({color:colour}));
    const o=new THREE.Mesh(box,materials.get(colour));
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=angle;parent.add(o);return o;
  }
  const body=group(scene), mask=group(body), arm=group(body), aim=group(scene), teeth=group(aim);
  piece(body,0,.86,0,1.12,1.18,.85,ink);
  piece(body,0,1.46,0,1.21,.21,.98,rock);
  piece(body,0,.88,.45,.49,.49,.1,hot,Math.PI/4);
  const weak = piece(body,0,1,.71,.56,.56,.12,"+#fff4ad",Math.PI/4);
  piece(weak,0,0,.6,.62,.62,.36,glow);
  piece(body,0,.88,.52,.31,.31,.08,glow,Math.PI/4);
  for(const s of [-1,1]) {
    piece(body,s*.43,.22,0,.53,.43,.85,rock);
    piece(body,s*.43,.18,.43,.54,.1,.09,brass);
    piece(body,s*.56,1.54,0,.18,.44,.35,"#c46639",s*-.28);
    piece(mask,s*.275,0,0,.55,.79,.21,rock,s*.11);
    piece(mask,s*.245,.1,.113,.32,.09,.04,hot,s*.25);
    piece(mask,s*.35,-.33,.08,.14,.28,.22,"#c46639");
  }
  piece(body,-.79,.77,0,.47,.89,.7,rock,-.25);
  piece(body,-.9,.46,0,.52,.43,.73,ink);
  piece(mask,0,-.14,.14,.33,.42,.23,ink,Math.PI/4);
  arm.position.set(.65,1.15,0);
  piece(arm,.27,.12,0,.57,.6,.71,rock);
  piece(arm,.49,.5,0,.47,.67,.59,ink);
  piece(arm,.48,.82,0,.74,.23,.67,"#c46639");
  const ember=piece(scene,0,0,0,.39,.39,.39,hot,.7);
  const heart=piece(ember,0,0,0,.84,1.3,.84,glow,.65);
  for(let i=0;i<16;i++) {
    const a=i*tau/16;
    const dash=piece(aim,Math.sin(a)*radius,0,Math.cos(a)*radius,.29,.056,.105,i%2?hot:"+#ff7433");
    dash.rotation.y=a;
    if(i%4===0) {
      const tooth=piece(teeth,Math.sin(a)*radius*.74,0,Math.cos(a)*radius*.74,.18,.105,.44,"+#fff5e1");
      tooth.rotation.y=a;
    }
  }
  return (e,t,y,yaw,calm)=>{
    const flying=e.phase==="flight", tracking=e.phase==="track", open=["recover","stagger"].includes(e.phase);
    weak.visible=open; body.visible=e.alive; aim.visible=e.alive && (tracking||flying); ember.visible=aim.visible;
    if(!e.alive) return;
    const a=flying?Math.max(0,Math.min(1,1-e.t/e.duration)):0;
    body.position.set(e.x,y,e.z);body.rotation.y=yaw+e.dir.x*.21;
    body.rotation.z=e.flash>0?.13:0;body.scale.y=open?.83:1;
    mask.position.set(0,open?1.97:1,open?.03:.65);mask.rotation.x=open?-1.2:0;
    arm.rotation.z=open?-2.48:tracking?-.16:-1.3;
    arm.rotation.x=flying?1.28:0;
    if(!aim.visible)return;
    teeth.visible=flying;
    aim.position.set(e.target.x,yOf(e.target.y)+.08,e.target.z);
    aim.scale.setScalar(tracking&&!calm?1+.08*Math.sin(t*7):1);
    aim.rotation.y=tracking&&!calm?t*.72:0;
    arm.updateWorldMatrix(true,false); ember.position.set(.48,1.12,0).applyMatrix4(arm.matrixWorld);
    if(flying) {
      ember.position.set(e.x+(e.target.x-e.x)*a,y+1.6+(aim.position.y-y-1.6)*a+2.2*Math.sin(a*Math.PI),e.z+(e.target.z-e.z)*a);
    }
    heart.rotation.x=calm?0:t*5;
  };
}
