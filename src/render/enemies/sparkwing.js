// Sparkwing's drawing. A hinged pair of segmented wings. The band of chevrons is the actual dive line.
import * as THREE from "../../../vendor/three/three.min.js";

const ink = "#292438", steel = "#475169", rivet = "#ffd483", board = "#cb7840", paint = "#287477";

export function makeWing(scene, lane) {
  const root = new THREE.Group(), body = new THREE.Group(), marks = new THREE.Group();
  scene.add(root,marks); root.add(body);
  const box = new THREE.BoxGeometry(), metals=new Map();
  function piece(g,x,y,z,w,h,d,colour,angle=0) {
    if(!metals.has(colour)) metals.set(colour, colour.startsWith("+") ? new THREE.MeshBasicMaterial({color:colour.slice(1)}) : new THREE.MeshLambertMaterial({color:colour}));
    const o=new THREE.Mesh(box,metals.get(colour));o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=angle;o.castShadow=true;g.add(o);return o;
  }
  piece(body,0,0,0,.57,.54,.63,ink);piece(body,0,.26,0,.66,.23,.67,paint);
  piece(body,0,-.05,.37,.26,.13,.31,rivet);piece(body,0,-.21,.3,.14,.19,.12,board);
  const wings=[-1,1].map(s=>{
    const wing=new THREE.Group();body.add(wing);wing.position.x=.26*s;
    piece(body,s*.18,.09,.36,.13,.12,.08,"+#bfffff");
    piece(body,s*.28,.39,0,.14,.32,.28,board,-s*.45);
    piece(body,s*.18,-.35,.08,.08,.26,.11,rivet);
    piece(wing,.49*s,.04,0,1.02,.16,.35,steel,s*.18);
    for(let i=0;i<5;i++){
      const x=s*(.21+i*.17), y=.15+i*.045;
      piece(wing,x,y,0,.18,.36+i*.07,.37,i%2?board:"#e49148",-s*.37);
      piece(wing,x,y+.19+i*.035,.04,.19,.08,.4,rivet,-s*.37);
    }
    return wing;
  });
  const arrows=[];
  for(let i=0;i<Math.floor(lane.to-lane.from);i++){
    const a=new THREE.Group();a.position.set(lane.from+.5+i,0,lane.row);marks.add(a);arrows.push(a);
    for(const s of [-1,1]) {const line=piece(a,0,0,s*.15,.12,.05,.46,"+#ffea91");line.rotation.y=s*-.83;}
  }
  return (e,time,y,yaw,calm)=>{
    root.visible=e.alive;marks.visible=e.alive && e.phase==="windup";if(!e.alive)return;
    const spread=e.phase==="windup", low=["stagger","recover"].includes(e.phase);
    marks.position.y=y+.1;
    arrows.forEach((a,i)=>{a.rotation.y=e.dir.x>0?0:Math.PI;a.scale.setScalar(calm?1:.93+.2*Math.sin(time*8-i*e.dir.x));});
    root.position.set(e.x,y+(low?.42:spread?1.25:.91)+(calm||low?0:.09*Math.sin(time*5)),e.z);
    body.rotation.y=yaw+e.dir.x*.3;body.rotation.z=e.flash>0?.2:0;
    wings.forEach((o,i)=>{o.rotation.z=(i?1:-1)*(low?-1.09:spread?.86:e.phase==="charge"?-.18:-.35+(calm?0:.24*Math.sin(time*6)));});
  };
}
