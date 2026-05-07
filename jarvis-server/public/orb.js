import * as THREE from "three";

export function createOrb(canvas) {
  let destroyed = false;
  const N = 2000;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x050508, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, 1000);
  camera.position.z = 80;

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const phase = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = Math.pow(Math.random(), 0.5) * 25;
    pos[i*3]   = r * Math.sin(phi) * Math.cos(theta);
    pos[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i*3+2] = r * Math.cos(phi);
    phase[i] = Math.random() * 1000;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));

  const mat = new THREE.PointsMaterial({ color: 0x4ca8e8, size: 0.4, transparent: true, opacity: 0.6, sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  scene.add(points);

  const MAX_LINES = 8000;
  const linePos = new Float32Array(MAX_LINES * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  lineGeo.setDrawRange(0, 0);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x4ca8e8, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  scene.add(lines);

  const MAX_ELECTRONS = 200;
  const electronGeo = new THREE.BufferGeometry();
  const electronPos = new Float32Array(MAX_ELECTRONS * 3);
  electronGeo.setAttribute("position", new THREE.BufferAttribute(electronPos, 3));
  electronGeo.setDrawRange(0, 0);
  const electronMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.8, transparent: true, opacity: 1.0, sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const electronPoints = new THREE.Points(electronGeo, electronMat);
  scene.add(electronPoints);

  const activeElectrons = [];
  let electronSpawnRate = 0, targetElectronRate = 0, lastElectronSpawn = 0;
  let activeConnections = [];

  let state = "idle";
  let targetRadius = 25, currentRadius = 25;
  let targetSpeed = 0.3, currentSpeed = 0.3;
  let targetBright = 0.6, currentBright = 0.6;
  let targetSize = 0.4, currentSize = 0.4;
  let lineAmount = 0, targetLineAmount = 0;
  const lineDistance = 8;
  let spinX = 0, spinY = 0, spinZ = 0;
  let transitionEnergy = 0, lastState = "idle";
  let cloudZ = 0, cloudZVel = 0;
  let vortexStrength = 0, targetVortex = 0;
  let breathAmp = 0, targetBreathAmp = 0;
  let shockwave = 0, prevBass = 0, burstCooldown = 1.5;
  let prevT = 0;
  let analyser = null, externalVolume = 0;
  let freqData = new Uint8Array(64);
  let bass = 0, mid = 0, treble = 0;

  const clock = new THREE.Clock();
  const COL_BASE  = new THREE.Color(0x4ca8e8);
  const COL_THINK = new THREE.Color(0x6ec4ff);
  const COL_SPEAK = new THREE.Color(0x5ab8f0);
  const COL_BRIGHT = new THREE.Color(0xb8eeff);
  const COL_FLASH = new THREE.Color(0xffffff);
  const _tmpColor = new THREE.Color();
  const _rainbowCol = new THREE.Color();

  let demoActive = false, demoStartTime = 0, demoBurstNextAt = 0;
  const DEMO_DURATION = 10.0;

  function animate() {
    if (destroyed) return;
    requestAnimationFrame(animate);

    const t = clock.getElapsedTime();
    const dt = Math.min(t - prevT, 0.05);
    prevT = t;

    if (demoActive && t - demoStartTime >= DEMO_DURATION) demoActive = false;

    const demoElapsed = demoActive ? (t - demoStartTime) : -1;
    const demoBigBang  = demoActive && demoElapsed < 2.0;
    const demoVortex   = demoActive && demoElapsed >= 2.0 && demoElapsed < 5.0;
    const demoPulse    = demoActive && demoElapsed >= 5.0 && demoElapsed < 7.5;
    const demoCollapse = demoActive && demoElapsed >= 7.5;

    if (demoActive) {
      if (demoBigBang)       { targetRadius=40; targetSpeed=1.0; targetBright=1.0; targetSize=0.75; targetLineAmount=1.0; targetElectronRate=0.04; targetVortex=0.5;  targetBreathAmp=2.5; }
      else if (demoVortex)   { targetRadius=32; targetSpeed=0.9; targetBright=1.0; targetSize=0.65; targetLineAmount=1.0; targetElectronRate=0.04; targetVortex=4.5;  targetBreathAmp=2.0; }
      else if (demoPulse)    { targetRadius=28; targetSpeed=0.7; targetBright=0.95;targetSize=0.55; targetLineAmount=0.9; targetElectronRate=0.03; targetVortex=2.0;  targetBreathAmp=3.0; }
      else                   { targetRadius=10; targetSpeed=0.5; targetBright=0.85;targetSize=0.5;  targetLineAmount=0.7; targetElectronRate=0.015;targetVortex=1.0;  targetBreathAmp=0.5; }
    } else {
      switch (state) {
        case "idle":      targetRadius=28; targetSpeed=0.2; targetBright=0.5;  targetSize=0.35; targetLineAmount=0.15; targetElectronRate=0;     targetVortex=0; targetBreathAmp=0; break;
        case "listening": targetRadius=22; targetSpeed=0.3; targetBright=0.65; targetSize=0.4;  targetLineAmount=0.4;  targetElectronRate=0;     targetVortex=0; targetBreathAmp=0; break;
        case "thinking":  targetRadius=16; targetSpeed=0.5; targetBright=0.7;  targetSize=0.3;  targetLineAmount=1.0;  targetElectronRate=0.015; targetVortex=0; targetBreathAmp=0; break;
        case "speaking":  targetRadius=20; targetSpeed=0.45;targetBright=0.78; targetSize=0.46; targetLineAmount=0.92; targetElectronRate=0.01;  targetVortex=1.4;targetBreathAmp=1.0; break;
      }
    }

    const L = demoActive ? 0.06 : 0.022;
    currentRadius  += (targetRadius  - currentRadius)  * L;
    currentSpeed   += (targetSpeed   - currentSpeed)   * L;
    currentBright  += (targetBright  - currentBright)  * L;
    currentSize    += (targetSize    - currentSize)    * L;
    lineAmount     += (targetLineAmount - lineAmount)  * L;
    electronSpawnRate += (targetElectronRate - electronSpawnRate) * L;
    vortexStrength += (targetVortex   - vortexStrength) * (demoActive ? 0.08 : 0.025);
    breathAmp      += (targetBreathAmp - breathAmp)     * (demoActive ? 0.08 : 0.025);

    if (state !== lastState) { transitionEnergy = 1.0; lastState = state; }
    transitionEnergy *= 0.985;
    if (transitionEnergy > 0.05) {
      spinX += transitionEnergy * 0.012 * Math.sin(t * 1.7);
      spinY += transitionEnergy * 0.015;
      spinZ += transitionEnergy * 0.008 * Math.cos(t * 1.3);
    }
    if (demoActive) { spinY += 0.008 * (demoVortex ? 3.0 : 1.0); spinX += Math.sin(t*0.7)*0.003; }

    bass = 0; mid = 0; treble = 0;
    if (analyser) {
      analyser.getByteFrequencyData(freqData);
      let bS=0,mS=0,tS=0;
      for(let i=0;i<8;i++)  bS+=freqData[i];
      for(let i=8;i<24;i++) mS+=freqData[i];
      for(let i=24;i<48;i++) tS+=freqData[i];
      bass=bS/(8*255); mid=mS/(16*255); treble=tS/(24*255);
    } else if (state === "speaking") {
      bass=externalVolume*0.6; mid=externalVolume*0.3; treble=externalVolume*0.1;
    }

    const bassJump = Math.max(0, bass - prevBass - 0.04) * 5.0;
    shockwave = Math.max(shockwave * 0.82, bassJump);
    prevBass = bass;

    if (demoActive) {
      if (t >= demoBurstNextAt) {
        const intensity = demoBigBang?0.9:demoVortex?0.6:demoPulse?0.75:0.4;
        shockwave = Math.max(shockwave, intensity);
        if (demoBigBang && demoElapsed < 0.05) shockwave = 1.0;
        demoBurstNextAt = t + (demoBigBang?0.5:demoVortex?0.7:demoPulse?0.9:1.5) + Math.random()*0.3;
      }
    } else if (state === "speaking") {
      burstCooldown -= dt;
      if (burstCooldown <= 0) { shockwave=Math.max(shockwave,0.28); burstCooldown=1.3+Math.random()*0.5; }
    } else { burstCooldown = 1.5; }

    let zTarget = Math.sin(t*0.12)*8;
    if (state==="thinking") zTarget=Math.sin(t*0.3)*15+Math.sin(t*0.9)*6;
    else if (state==="speaking") zTarget=Math.sin(t*0.18)*7-bass*8;
    else if (demoActive) zTarget=Math.sin(t*0.4)*12;
    cloudZVel += (zTarget-cloudZ)*0.008; cloudZVel*=0.94; cloudZ+=cloudZVel;

    [points,lines].forEach(o=>{o.rotation.set(spinX,spinY,spinZ);o.position.z=cloudZ;});

    const p = geo.getAttribute("position");
    const a = p.array;
    const speaking = state==="speaking" && !demoActive;

    for (let i=0;i<N;i++) {
      const i3=i*3, x=a[i3],y=a[i3+1],z=a[i3+2],px=phase[i];
      vel[i3]   += Math.sin(t*0.05+px)*0.001*currentSpeed + Math.sin(t*0.02+px*2.1+y*0.1)*0.0008*currentSpeed;
      vel[i3+1] += Math.cos(t*0.06+px*1.3)*0.001*currentSpeed + Math.cos(t*0.025+px*1.7+z*0.1)*0.0008*currentSpeed;
      vel[i3+2] += Math.sin(t*0.055+px*0.7)*0.001*currentSpeed + Math.sin(t*0.022+px*0.9+x*0.1)*0.0008*currentSpeed;

      const dist = Math.sqrt(x*x+y*y+z*z)||0.01;
      const radiusTarget = (speaking||demoActive)?currentRadius*(1+Math.sin(t*3.5+px*0.2)*0.15*breathAmp):currentRadius;
      const pullBase = demoCollapse?Math.max(0,dist-radiusTarget)*0.015+0.002:Math.max(0,dist-radiusTarget)*0.002+0.0003;
      vel[i3]-=(x/dist)*pullBase; vel[i3+1]-=(y/dist)*pullBase; vel[i3+2]-=(z/dist)*pullBase;

      if (bass>0.05){const bf=(speaking||demoActive)?bass*0.032:bass*0.02; vel[i3]+=(x/dist)*bf; vel[i3+1]+=(y/dist)*bf; vel[i3+2]+=(z/dist)*bf;}
      if (mid>0.1){const pulse=Math.sin(t*8+px),mf=(speaking||demoActive)?mid*0.022:mid*0.012; vel[i3]+=(x/dist)*mf*pulse; vel[i3+1]+=(y/dist)*mf*pulse;}

      if (speaking) {
        if(vortexStrength>0.01){const xzL=Math.sqrt(x*x+z*z)||0.01; vel[i3]+=(-z/xzL)*vortexStrength*0.0022; vel[i3+2]+=(x/xzL)*vortexStrength*0.0022; vel[i3+1]+=Math.sin(px)*vortexStrength*0.0005;}
        if(shockwave>0.005){vel[i3]+=(x/dist)*shockwave*0.10; vel[i3+1]+=(y/dist)*shockwave*0.05; vel[i3+2]+=(z/dist)*shockwave*0.10;}
        if(breathAmp>0.005){const bp=Math.sin(t*7.5+px*0.4)*breathAmp*0.0018; vel[i3]+=(x/dist)*bp; vel[i3+1]+=(y/dist)*bp; vel[i3+2]+=(z/dist)*bp;}
        if(treble>0.08){const j=(Math.random()-0.5)*treble*0.04; vel[i3]+=j; vel[i3+1]+=j*0.5; vel[i3+2]+=j;}
      }
      if (demoActive) {
        if(vortexStrength>0.01){const xzL=Math.sqrt(x*x+z*z)||0.01; vel[i3]+=(-z/xzL)*vortexStrength*0.004; vel[i3+2]+=(x/xzL)*vortexStrength*0.004; if(demoVortex){const xyL=Math.sqrt(x*x+y*y)||0.01; vel[i3]+=(-y/xyL)*vortexStrength*0.0015; vel[i3+1]+=(x/xyL)*vortexStrength*0.0015;} vel[i3+1]+=Math.sin(px*2.3+t)*vortexStrength*0.001;}
        if(shockwave>0.005){vel[i3]+=(x/dist)*shockwave*0.18; vel[i3+1]+=(y/dist)*shockwave*0.18; vel[i3+2]+=(z/dist)*shockwave*0.18;}
        if(breathAmp>0.005){const bp=Math.sin(t*9+px*0.5)*breathAmp*0.0035; vel[i3]+=(x/dist)*bp; vel[i3+1]+=(y/dist)*bp; vel[i3+2]+=(z/dist)*bp;}
        if(demoPulse){const ring=Math.sin(dist*5-t*12+px)*0.003; vel[i3]+=(x/dist)*ring; vel[i3+1]+=(y/dist)*ring; vel[i3+2]+=(z/dist)*ring;}
        if(demoBigBang){const c=(Math.random()-0.5)*0.04; vel[i3]+=c; vel[i3+1]+=c*0.7; vel[i3+2]+=c;}
      }

      const damp=demoActive?0.988:0.992;
      vel[i3]*=damp; vel[i3+1]*=damp; vel[i3+2]*=damp;
      a[i3]+=vel[i3]; a[i3+1]+=vel[i3+1]; a[i3+2]+=vel[i3+2];
    }
    p.needsUpdate=true;

    if (lineAmount>0.01) {
      const lp=lineGeo.getAttribute("position"),la=lp.array;
      let lineCount=0;
      const maxDistSq=(lineDistance*(1+bass*((speaking||demoActive)?0.8:0.5)))**2;
      const step=Math.max(1,Math.floor(N/600));
      for(let i=0;i<N&&lineCount<MAX_LINES;i+=step){
        const i3=i*3,x1=a[i3],y1=a[i3+1],z1=a[i3+2];
        for(let j=i+step;j<N&&lineCount<MAX_LINES;j+=step){
          const j3=j*3,dx=a[j3]-x1,dy=a[j3+1]-y1,dz=a[j3+2]-z1;
          if(dx*dx+dy*dy+dz*dz<maxDistSq){const idx=lineCount*6;la[idx]=x1;la[idx+1]=y1;la[idx+2]=z1;la[idx+3]=a[j3];la[idx+4]=a[j3+1];la[idx+5]=a[j3+2];lineCount++;}
        }
      }
      lineGeo.setDrawRange(0,lineCount*2); lp.needsUpdate=true;
      lineMat.opacity=lineAmount*0.12+shockwave*0.15;
      activeConnections=[];
      for(let c=0;c<Math.min(lineCount,500);c++){const ci=c*6;activeConnections.push({x1:la[ci],y1:la[ci+1],z1:la[ci+2],x2:la[ci+3],y2:la[ci+4],z2:la[ci+5]});}
    } else { lineGeo.setDrawRange(0,0); activeConnections=[]; }

    const maxElec=demoActive?25:speaking?10:3;
    const spawnGap=demoActive?0.06:speaking?0.18:1.0;
    const eSpeed=demoActive?0.014+Math.random()*0.012:speaking?0.009+Math.random()*0.009:0.003+Math.random()*0.003;
    if(activeConnections.length>0&&electronSpawnRate>0.005&&activeElectrons.length<maxElec&&(t-lastElectronSpawn)>spawnGap){
      const conn=activeConnections[Math.floor(Math.random()*activeConnections.length)];
      activeElectrons.push({sx:conn.x1,sy:conn.y1,sz:conn.z1,ex:conn.x2,ey:conn.y2,ez:conn.z2,t:0,speed:eSpeed});
      lastElectronSpawn=t;
    }
    const ep=electronGeo.getAttribute("position"),ea=ep.array;
    let aliveCount=0;
    for(let e=activeElectrons.length-1;e>=0;e--){const el=activeElectrons[e];el.t+=el.speed;if(el.t>=1){activeElectrons.splice(e,1);continue;}const ei=aliveCount*3;ea[ei]=el.sx+(el.ex-el.sx)*el.t;ea[ei+1]=el.sy+(el.ey-el.sy)*el.t;ea[ei+2]=el.sz+(el.ez-el.sz)*el.t;aliveCount++;}
    electronGeo.setDrawRange(0,aliveCount); ep.needsUpdate=true;
    electronPoints.rotation.set(spinX,spinY,spinZ); electronPoints.position.z=cloudZ;
    electronMat.size=demoActive?1.4+shockwave*1.2:speaking?1.0+shockwave*0.8:0.8;

    if (demoActive) {
      const hue=((t-demoStartTime)*0.2)%1.0;
      _rainbowCol.setHSL(hue,1.0,0.6);
      if(shockwave>0.4) _rainbowCol.lerp(COL_FLASH,Math.min(1,(shockwave-0.4)*2.0));
      mat.opacity=Math.min(1.4,currentBright+shockwave*0.3); mat.size=currentSize+shockwave*0.5;
      mat.color.lerp(_rainbowCol,0.12); lineMat.color.lerp(_rainbowCol,0.12);
      lineMat.opacity=lineAmount*0.18+shockwave*0.25; electronMat.color.lerp(_rainbowCol,0.15);
    } else if (speaking) {
      mat.opacity=Math.min(1.2,currentBright+bass*0.18+shockwave*0.25); mat.size=currentSize+bass*0.20+shockwave*0.30;
      const w=0.5+0.5*Math.sin(t*12+bass*8);
      _tmpColor.lerpColors(COL_SPEAK,COL_BRIGHT,Math.min(1,(bass*0.7+mid*0.2+shockwave*0.5)*w));
      if(shockwave>0.18) _tmpColor.lerp(COL_FLASH,(shockwave-0.18)*3.0);
      mat.color.lerp(_tmpColor,0.14); lineMat.color.lerp(_tmpColor,0.14); electronMat.color.set(0xffffff);
    } else {
      mat.opacity=currentBright+bass*0.08; mat.size=currentSize+bass*0.05;
      const c=state==="thinking"?COL_THINK:COL_BASE;
      mat.color.lerp(c,0.015); lineMat.color.lerp(c,0.015); electronMat.color.set(0xffffff);
    }

    if (demoActive) {
      camera.position.x=Math.sin(demoElapsed*0.5)*12; camera.position.y=Math.cos(demoElapsed*0.35)*8; camera.position.z=80+Math.sin(demoElapsed*0.6)*15;
    } else { camera.position.x=Math.sin(t*0.02)*5; camera.position.y=Math.cos(t*0.03)*3; camera.position.z=80; }
    camera.lookAt(0,0,cloudZ*0.2);
    renderer.render(scene,camera);
  }

  function onResize() { camera.aspect=window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth,window.innerHeight); }
  window.addEventListener("resize", onResize);
  animate();

  return {
    setState(s) { state=s; if(s!=="speaking") externalVolume=0; },
    setVolume(v) { externalVolume=v; if(v>0.4) shockwave=Math.max(shockwave,v*0.5); },
    setAnalyser(a) { analyser=a; if(a) freqData=new Uint8Array(a.frequencyBinCount); },
    triggerDemo() { demoActive=true; demoStartTime=clock.getElapsedTime(); demoBurstNextAt=demoStartTime; shockwave=1.0; transitionEnergy=1.0; },
    destroy() { destroyed=true; window.removeEventListener("resize",onResize); renderer.dispose(); },
  };
}
