// Fixed parts share the workshop's instanced batches. All the moving lava,
// crust, sparks and ash on a floor use one more draw call.
import * as THREE from "../vendor/three/three.min.js";

const ink = "#2c2233", rock = "#56465a", rust = "#c46639", brass = "#ffbd55", bone = "#ffe4a3";
const glow = "+#ff7826", hot = "+#ffdd64", teal = "#31868b", tau = Math.PI * 2;

export function kilnWorks({scene, level, yOf, moving, seen, beam, wheel, group, cellAt}) {
  const streams = level.props.filter(p => p.kind === "lava");
  if (streams.length) {
    const parts = [], matrix = new THREE.Object3D();
    for (const p of streams) {
      const y = yOf(cellAt(Math.floor(p.x), Math.floor(p.z)).height) - .38;
      for (let i=0; i<Math.round(p.w*p.d*2.5); i++) {
        const u = (i*.618)%1, v = (i*.3837)%1, air = i%5 === 0;
        const crust = v < .16 || v > .84 || i%7 === 0;
        parts.push({p,y,u,v,air,crust,colour: air ? "#ffcf68" : crust ? "#862a26" : i%2 ? "#ff9b23" : "#ffda5a"});
      }
    }
    const swarm = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),parts.length);
    swarm.frustumCulled = false;
    scene.add(swarm);
    parts.forEach((q,i)=>swarm.setColorAt(i,new THREE.Color(q.colour)));
    moving.push(t=>{
      parts.forEach(({p,y,u,v,air,crust},i)=>{
        const a = (u + t * (air ? .42 : (crust ? .35 : 1.65) / p.w)) % 1;
        const wide = Math.min(1, a*10, (1-a)*10);
        if (air) {
          matrix.position.set(p.x+(u-.5)*p.w+.44*a,y+a*2.9,p.z+(v-.5)*p.d+.3*Math.sin(a*4+i));
          matrix.scale.set(.045*wide,.105*wide,.045*wide); matrix.rotation.z = i+a*4;
        } else {
          matrix.position.set(p.x+(a-.5)*p.w,y+.025+(i%4)*.012,p.z+(v-.5)*(p.d-.35));
          matrix.scale.set(wide*(crust?.64:1),.04,crust?.4:.11); matrix.rotation.z = 0;
        }
        matrix.updateMatrix(); swarm.setMatrixAt(i,matrix.matrix);
      });
      swarm.instanceMatrix.needsUpdate = true;
    });
  }
  for (const c of level.cells) if (c.latch) {
    const g = group(c.x,yOf(c.height),c.z);
    for (const s of [-1,1]) beam(g,0,1,s*.29,.2,2,.13,ink);
    for (let j=0;j<4;j++) beam(g,0,.23+j*.47,0,.25,.31,1,j%2?brass:rock);
    moving.push(()=>g.visible=!c.broken);
  }
  function rim(g,x,y,z,r,colour) {
    for (let i=0;i<12;i++) {
      const a=i*tau/12;
      beam(g,x+Math.sin(a)*r,y+Math.cos(a)*r,z,r*.56,r*.18,.09,colour,-a);
    }
  }
  return {
    lava(g,p) {
      beam(g,0,-.5,0,p.w,.24,p.d,"+#f34a18");
      for (const s of [-1,1]) for (let i=0; i<p.w*2; i++) {
        const depth=.12+.24*Math.abs(Math.sin(i*12+p.z));
        beam(g,-p.w/2+i*.5+.25,-.32,s*(p.d/2-depth/2),.5,.15,depth,i%3?ink:"#932e21");
      }
    },
    kilnEngine(g,p) {
      beam(g,0,.15,0,4.1,.3,1.38,ink);
      for (const s of [-1,1]) {
        beam(g,s*1.78,1.64,-.37,.32,3.23,.52,rock);
        for(let i=0;i<4;i++) beam(g,s*1.78,.48+i*.72,-.07,.39,.11,.23,brass);
      }
      beam(g,0,3.25,-.24,4.18,.35,.7,ink);
      beam(g,0,3.37,.15,4.2,.1,.17,rust);
      beam(g,.46,.68,0,1.94,.86,.96,rock);
      beam(g,.48,.69,.5,1.5,.51,.09,glow);
      for(let i=0;i<5;i++) beam(g,-.14+i*.31,.69,.6,.12,.6,.15,ink);
      wheel(p.x-.99,p.y+1.57,p.z+.5,.94,dt=>dt*2.4);
      const ram=group(p.x+.63,p.y,p.z+.25);
      beam(ram,0,2.73,0,.35,1.61,.42,rock);
      beam(ram,0,1.96,0,1.15,.5,.76,ink);
      beam(ram,0,1.79,.04,1.22,.15,.8,brass);
      const rod=beam(group(p.x,p.y,p.z+.83),0,0,0,1,.13,.14,rust);
      const bags=[-1,1].map(s=>beam(group(p.x+.62+s*.38,p.y+1.3,p.z),0,0,0,.61,.3,.61,teal));
      const flag=beam(group(p.x+1.55,p.y+3.5,p.z),0,0,0,.4,.5,.08,glow);
      moving.push(t=>{
        const a=t*2.4, beat=Math.pow(.5+.5*Math.cos(a),8);
        ram.position.y=p.y-.61*beat;
        flag.position.y=p.y+3.55+.4*beat;
        bags.forEach((o,i)=>o.scale.y=.34+Math.sin(a*3+i*Math.PI)*.2);
        const x=-.99+.53*Math.cos(a), y=1.57+.53*Math.sin(a), dy=1.96-.61*beat-y;
        rod.position.set((x+.63)/2,y+dy/2,0); rod.rotation.z=Math.atan2(dy,.63-x); rod.scale.x=Math.hypot(.63-x,dy);
      });
    },
    anchorRing(g,p) {
      const hoop=group(p.x,p.y+.065,p.z);
      if(p.token) {
        rim(hoop,0,.31,0,.27,hot); beam(hoop,0,.31,0,.3,.3,.12,brass,Math.PI/4);
        moving.push(t=>{hoop.visible=!seen(p.taken);hoop.rotation.y=.5*Math.sin(t*2);});
      } else {
        hoop.rotation.x=-Math.PI/2; rim(hoop,0,0,0,.73,hot);
        beam(g,0,.06,0,.35,.07,.35,brass,0);
        for(let i=0;i<6;i++) beam(g,.78,.27,-.65-i*.37,.09,.09,.4,i%2?ink:brass);
      }
    },
    hooks(g) {
      beam(g,0,1.32,0,2.86,.22,.16,ink);
      for(let i=-2;i<=2;i++) {
        beam(g,i*.58,1.2,.12,.065,.36,.08,brass);
        beam(g,i*.58,1.05,.19,.07,.08,.24,brass);
      }
      for (let i=0;i<4;i++) beam(g,-1.21+.13*i,.74,.24,.14,.65-i*.06,.07,i===1?bone:teal);
    },
    orders(g) {
      beam(g,0,.76,0,.12,1.52,.14,ink);
      beam(g,0,1.46,0,.94,.73,.1,rust);
      beam(g,0,1.46,.07,.7,.63,.04,bone,.08);
      for(let i=0;i<3;i++)beam(g,0,1.61-.12*i,.1,.44-i*.06,.04,.035,ink,.08);
      beam(g,.2,1.27,.11,.12,.12,.06,"#bb3e2e",.6);
    },
    timeBoard(g) {
      beam(g,0,1.2,0,2.32,2.38,.25,ink);
      for(let i=-2;i<=2;i++) for(let j=0;j<3;j++){
        beam(g,i*.41,.74+j*.55,.16,.34,.46,.08,rock);
        beam(g,i*.41,.85+j*.55,.24,.08,.13,.18,brass);
        if(i!==0||j!==1)beam(g,i*.41,.7+j*.55,.28,.19,.24,.08,bone);
      }
      beam(g,0,2.45,0,2.5,.2,.57,rust);
    },
    rill(g,p) {
      beam(g,0,.03,0,5.7,.06,.36,ink);
      const stream=beam(group(p.x,p.y+.067,p.z),0,0,0,5.66,.04,.22,"+#50ebeb");
      moving.push(t=>{stream.visible=cellAt(...p.plug).broken;stream.scale.z=.2+.035*Math.sin(t*5);});
    },
    valve(g,p) {
      beam(g,0,.4,0,.42,.8,.5,teal);beam(g,0,1.27,0,.23,2.54,.27,ink);
      rim(g,0,1.1,.27,.53,brass);
      for(let i=0;i<3;i++) beam(g,0,1.1,.27,1,.09,.1,rust,i*Math.PI/3);
      const flag = beam(group(p.x+.31,p.y,p.z),0,0,0,.63,.37,.09,"+#ff5532");
      const puff = beam(group(p.x,p.y,p.z),0,0,0,.2,.2,.2,bone);
      moving.push(t=>{
        const shut=seen(p.closed), a=(t*.65+p.x+p.z)%1;
        flag.position.y=shut?.33:2+.48*Math.min(1,a*3); puff.visible=!shut && a>.48;
        puff.position.set(.36*a,2.55+(a-.48)*2,0);puff.scale.setScalar(.32*Math.sin((a-.48)*6));
      });
    },
    bunk(g) {
      beam(g,0,.39,0,2.78,.53,1.4,ink);beam(g,0,.72,0,2.78,.2,1.4,bone);
      beam(g,-.44,.85,0,1.87,.12,1.44,teal);beam(g,.92,.89,0,.61,.24,1,bone);
      beam(g,0,1.29,-.67,2.81,1.54,.14,rust);
      for(const i of [-1,1]) this.handPrint(g,{dx:i*.4,dy:1.25,dz:-.55});
    },
    handPrint(g,{dx=0,dy=.95,dz=0}) {
      beam(g,dx,dy,dz,.29,.29,.08,bone);
      for(let i=0;i<4;i++)beam(g,dx-.12+i*.08,dy+.2,dz,.047,.23+(i%3)*.04,.06,bone);
      beam(g,dx-.19,dy+.05,dz,.07,.18,.07,bone,.55);
    },
    filterKit(g,p) {
      if (!p.fitted) beam(g,0,.49,0,2.4,.98,1.08,ink);
      const kit=group(p.x,p.y+(p.fitted?.43:1),p.z);
      for(let i=-3;i<=3;i++) beam(kit,i*.14,.43,0,.13,.78,.63,i%2?bone:"#c3aa8b");
      for (const s of [-1,1]) beam(kit,0,.44+s*.4,0,1.17,.12,.78,teal);
      beam(kit,0,.43,.36,.26,.26,.08,hot,Math.PI/4);
      if (p.taken || p.attach) moving.push(()=>kit.visible=p.taken ? !seen(p.taken) : seen(p.attach));
    },
    starCup(g,p) {
      const cup=group(p.x,p.y,p.z), water=group(0,0,0,cup);
      beam(cup,0,.25,0,.62,.5,.62,teal);
      beam(cup,0,.5,0,.65,.055,.65,ink);
      beam(water,0,.54,0,.58,.05,.58,"+#9cffff");
      for(let i=0;i<3;i++) beam(water,0,.29,.325,.1,.4,.04,hot,i*Math.PI/3);
      if (p.stamp && seen(p.stamp)) for (const s of [-1,1]) beam(cup,s*.27,.26,.325,.055,.27,.04,brass);
      moving.push(()=>{
        cup.visible=!p.attach || seen(p.attach);
        water.visible=!p.fill || seen(p.fill);
      });
    },
    scoop(g,p) {
      const handle=group(p.x-.36,p.y+1.77,p.z), flow=group(p.x,p.y,p.z);
      beam(handle,.36,0,0,.53,.36,.46,brass);
      beam(handle,-.22,-.08,0,.87,.1,.17,ink,.1);
      const murky=beam(handle,.36,.2,0,.46,.06,.39,"+#b48b57");
      const clear=beam(flow,0,.83,0,.105,.6,.12,"+#95f7fa");
      const grit=beam(flow,.27,1.41,-.16,.125,.55,.14,"+#d9974e",-.35);
      beam(g,.15,1.13,-.2,.18,.14,.57,teal);
      let start;
      moving.push(t=>{
        handle.visible=seen(p.attach);
        flow.visible=seen(p.pour);
        if(!flow.visible)return;
        start??=t;
        const age=t-start, tip=Math.min(1,age*3,Math.max(0,2.1-age)*3);
        handle.rotation.z=-tip*.82; murky.visible=age<1.65;
        grit.visible=age>.29 && age<1.75; clear.visible=age>.53 && age<2.76;
        clear.scale.x=.105+.02*Math.sin(t*17);
      });
    }

  };
}

// One mask hinge, a throwing arm and a fixed-size marker. The four teeth
// and the open diamond communicate timing even with sound and motion off.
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

