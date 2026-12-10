/* The scene uses millimetres, +Y toward the rear turntable and +Z upward. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const manualLink=document.querySelector('.doc-link');
  manualLink.href=URL.createObjectURL(new Blob([window.bomText],{type:'text/markdown;charset=utf-8'}));
  try { start(); } catch (error) {
    console.error(error);
    $('error').hidden = false;
    $('error').textContent = '三维视图加载失败。请使用支持 WebGL 的浏览器，并保持网页与配套文件位于同一目录。' + error.message;
  }
  function start() {
    const T = window.THREE, rad = Math.PI / 180;
    const groups = {
      frame: ['主架与对侧托架', '#76b3ad'],
      links: ['平行四边形连杆', '#f4ad50'],
      optics: ['镜头载架与夹座', '#b5c97a'],
      stand: ['承台与控制板托盘', '#9faed2'],
      hardware: ['配套五金与隔件示意', '#bec6c7']
    };
    const name = {
      '01':'主架','02':'对侧托架','03':'驱动连杆','04':'从动连杆','05':'传递连杆','06':'平行保持连杆',
      '07':'镜头载架','08':'六角下座','09':'六角上盖','11':'尾夹下座','12':'尾夹上盖',
      'S01':'前端口环','S10':'可拆对准十字靶','M01':'后壳接缝连接片 1','M02':'后壳接缝连接片 2',
      'C01':'圆弧承台','C02':'控制板托盘'
    };
    for (let n=2;n<=9;n++) name['S0'+n] = (n<=5?'前':'后')+'壳第'+((n-2)%4+1)+'象限';
    const role={
      '01':'连接方位内盘，承载极角舵机和固定关节。','02':'从另一侧支撑驱动轴，后端与主架共用内盘连接孔。',
      '03':'四孔直装在金属舵盘上，随极角舵机转动。','04':'绕另一固定轴转动，与驱动连杆保持平行。',
      '05':'通过三个关节传递运动，连接驱动连杆、从动连杆和载架。','06':'连接驱动连杆和载架，保持第二组平行关系。',
      '07':'由两处关节定位，承载镜头的六角夹座和尾夹。','08':'以六角面止转，前挡肩给出镜头轴向基准。',
      '09':'配合六角下座压紧镜头，保留夹紧分缝。','11':'支撑 Ø7 mm 尾杆，并提供轴向后限位。','12':'在尾杆直段闭合，避开接头和护套。',
      'C01':'弧面承托 Ø120 mm 固定外圈，底脚落在桌面。','C02':'安装 USB 调试板，随承台保持静止。',
      'S01':'连接四片前壳，在前端容纳对准靶。','S10':'装调时标出测点，可从前端拆下。','M01':'跨接后壳接缝。','M02':'第二片接缝片的装位待核，仅在爆炸视图中单列。'
    };
    const partGroup = id => /^[SM]/.test(id) ? 'shell' : id[0]==='C' ? 'stand' :
      +id<=2 ? 'frame' : +id<=6 ? 'links' : 'optics';
    const modeInfo = {
      assembly:['装配总览','装配观察','切换外壳与组件图层，点选打印件查看其编号和源文件。'],
      motion:['双轴运动','运动控制','极角改变镜头指向，方位带动主架绕转台轴旋转。虚线从固定测点指向镜头金属前端，名义半径 100 mm。'],
      explode:['分层爆炸图','爆炸控制','拖动滑块分开壳片、连杆与镜头夹座。分解方向用于查看各件的相对位置。']
    };
    const state = {mode:'assembly', shell:'ghost', polar:24, azimuth:0, explosion:65, selected:'',
      playing:false, elapsed:0, visible:Object.fromEntries(Object.keys(groups).map(k=>[k,true]))};
    const shellModes={assembly:'ghost',motion:'off',explode:'solid'};
    const gl = new T.WebGLRenderer({alpha:true, antialias:true, powerPreference:'high-performance'});
    gl.setPixelRatio(Math.min(devicePixelRatio||1,2));
    gl.setClearColor(0,0); gl.outputColorSpace=T.SRGBColorSpace;
    stage.appendChild(gl.domElement);
    const scene=new T.Scene(), rotor=new T.Group();
    scene.add(rotor);
    scene.add(new T.HemisphereLight(0xf4fff7,0x81988f,1.85));
    const sun=new T.DirectionalLight(0xfff6df,2.4);sun.position.set(120,-200,500);scene.add(sun);
    const rim=new T.DirectionalLight(0xc6e9ff,1.15);rim.position.set(-300,320,180);scene.add(rim);
    const camera = new T.OrthographicCamera(-1,1,1,-1,1,5000);
    camera.up.set(0,0,1);
    const meshes={}, edges={}, table=window.printParts;
    const list=$('part-list');
    function decode(value, ArrayType) {
      const raw=atob(value), bytes=new Uint8Array(raw.length);
      for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
      return new ArrayType(bytes.buffer);
    }
    for (const id of Object.keys(table).sort()) {
      const group = partGroup(id), shell=group==='shell', source=table[id];
      const geo = new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(decode(source.vertices,Float32Array),3));
      geo.setIndex(new T.BufferAttribute(decode(source.indices,Uint16Array),1));
      geo.computeVertexNormals(); geo.computeBoundingBox();
      const mat=new T.MeshStandardMaterial({color:shell?'#97a99b':groups[group][1],metalness:.13,roughness:.65,flatShading:true});
      const mesh=new T.Mesh(geo,mat);
      mesh.name=id; mesh.userData.layer=group;
      (group==='shell'||group==='stand'?scene:rotor).add(mesh); meshes[id]=mesh;
      const edge=new T.LineSegments(new T.EdgesGeometry(geo,36),new T.LineBasicMaterial({
        color:shell?0xa3bbaa:0x132923,transparent:true,opacity:shell?.20:.26,depthWrite:false}));
      mesh.add(edge);edges[id]=edge;
      list.add(new Option(id+' · '+name[id],id));
    }
    const turntable=RCMHousing.makeTurntable(); scene.add(turntable);
    // The mechanism module places the print meshes and optional purchased-part envelopes.
    const hardware=RCM.createHardware();rotor.add(hardware);
    const mechanismParts={...meshes,hardware};
    const opticalLine=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,100,0)]),
      new T.LineDashedMaterial({color:0xdaed8b,dashSize:3,gapSize:2,transparent:true,opacity:.96,depthTest:false}));
    opticalLine.renderOrder=5;rotor.add(opticalLine);
    const marker=new T.Group();
    for(const axis of [new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)]){
      const mark=new T.Line(new T.BufferGeometry().setFromPoints([axis.clone().multiplyScalar(-6),axis.clone().multiplyScalar(6)]),new T.LineBasicMaterial({color:0xe7f4a1,depthTest:false}));
      mark.renderOrder=6;marker.add(mark);
    }
    scene.add(marker);
    const target=new T.Vector3(0,115,0);
    let longitude=-0.56, latitude=.52, height=440, aspect=1, dirty=true;
    const viewButtons=[...document.querySelectorAll('[data-view]')];
    function pressed(elements,field,value) {for(const el of elements) el.setAttribute('aria-pressed',String(el.dataset[field]===value));}
    function cameraUpdate(){
      const radius=1200, c=Math.cos(latitude);
      camera.position.set(c*Math.cos(longitude)*radius,c*Math.sin(longitude)*radius,Math.sin(latitude)*radius).add(target);
      camera.lookAt(target); camera.left=-height*aspect/2;camera.right=-camera.left;
      camera.top=height/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();camera.updateMatrixWorld();dirty=true;
    }
    function fit(){
      scene.updateMatrixWorld(true);cameraUpdate();
      const bounds=new T.Box2(), world=new T.Vector3();
      // Fit projected vertices rather than empty corners of each print orientation's bounding box.
      for (const mesh of Object.values(meshes)) if(mesh.visible){
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          world.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
          bounds.expandByPoint(world);
        }
      }
      if(marker.visible) bounds.expandByPoint(world.set(0,0,0).applyMatrix4(camera.matrixWorldInverse));
      for(const assembly of [turntable,hardware]) if(assembly.visible){
        assembly.traverse(object=>{
          if(!object.isMesh) return;
          const geometry=object.geometry;
          if(!geometry.boundingBox) geometry.computeBoundingBox();
          const {min,max}=geometry.boundingBox;
          for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
            bounds.expandByPoint(world.set(x,y,z).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
          }
        });
      }
      if(bounds.isEmpty()) return;
      const center=bounds.getCenter(new T.Vector2()), span=bounds.getSize(new T.Vector2());
      target.add(new T.Vector3(center.x,center.y,0).applyQuaternion(camera.quaternion));
      height=Math.max(span.y/.82,span.x/(.91*aspect),70);cameraUpdate();
    }
    function setView(view) {
      [longitude,latitude]=view==='front'?[-Math.PI/2,0]:view==='side'?[0,0]:view==='top'?[-Math.PI/2,Math.PI/2-.00001]:[-.42,.54];
      pressed(viewButtons,'view',view);fit();
    }
    function updatePose(){
      const ex=state.mode==='explode'?state.explosion/100:0, p=state.polar*rad, a=state.azimuth*rad;
      rotor.rotation.y=a;
      RCMHousing.place(meshes,ex);RCMHousing.poseTurntable(turntable,a,ex);
      const pose=RCM.update(mechanismParts,p,ex);
      const pos=opticalLine.geometry.attributes.position;
      pos.setXYZ(1,pose.lensFront.x,pose.lensFront.y,pose.lensFront.z);pos.needsUpdate=true;
      if(meshes.M02.userData.unplaced)meshes.M02.visible=ex>0&&state.shell!=='off';
      opticalLine.geometry.computeBoundingSphere();opticalLine.computeLineDistances();
      marker.visible=$('show-axis').checked && !ex;opticalLine.visible=marker.visible;
      $('rcm-label').hidden=!marker.visible;
      $('pv').textContent=state.polar+'°';$('av').textContent=state.azimuth+'°';$('ev').textContent=state.explosion+'%';
      $('pose').textContent=state.mode==='explode'?'分解 '+state.explosion+'%':'θ '+state.polar+'°　φ '+state.azimuth+'°';
      dirty=true;
    }
    function applyLayers(){
      for(const [id,mesh] of Object.entries(meshes)){
        const group=partGroup(id),shell=group==='shell',ghost=shell&&state.shell==='ghost',sel=id===state.selected;
        mesh.visible=shell?state.shell!=='off'&&(!mesh.userData.unplaced||(state.mode==='explode'&&state.explosion>0)):state.visible[group];
        const mat=mesh.material;mat.transparent=ghost;mat.opacity=ghost?(sel?.43:.055):1;
        mat.depthWrite=!ghost;mat.emissive.set(sel?0x625929:0);
        mesh.renderOrder=ghost?2:0;edges[id].renderOrder=ghost?3:1;
        edges[id].material.color.set(sel?0xffed97:shell?0xa5c4b4:0x182e25);
        edges[id].material.opacity=sel?.95:ghost?.17:shell?.27:.22;
      }
      turntable.visible=state.visible.hardware;hardware.visible=state.visible.hardware;
      pressed(document.querySelectorAll('[data-shell]'),'shell',state.shell);dirty=true;
    }
    function select(id){
      state.selected=id;list.value=id;
      const info=$('part-note');info.replaceChildren();
      if(id){
        const description=document.createElement('div'),file=document.createElement('code');
        description.textContent=role[id]||'与相邻象限壳片拼合，形成固定外壳。';
        file.textContent=table[id].file;info.append(description,file);
      }
      if(id){
        const group=partGroup(id);
        if(group==='shell' && state.shell==='off') state.shell='ghost';
        if(group!=='shell'){state.visible[group]=true;$('layer-'+group).checked=true;}
      }
      applyLayers();
    }
    for(const [key,[label,color]] of Object.entries(groups)){
      const row=document.createElement('label');row.className='layer';
      const dot=document.createElement('i');dot.className='swatch'; dot.style.background=color;
      const caption=document.createElement('span');caption.textContent=label;
      const box=document.createElement('input');box.type='checkbox';box.id='layer-'+key;box.checked=true;
      box.onchange=()=>{state.visible[key]=box.checked;if(partGroup(state.selected)===key&&!box.checked)select('');applyLayers();};
      row.append(dot,caption,box);$('layers').append(row);
    }
    function pause(){
      state.playing=false;$('play').setAttribute('aria-pressed','false');$('play').textContent='播放往返运动';
    }
    function modeChange(mode) {
      pause();
      shellModes[state.mode]=state.shell;state.mode=mode;state.shell=shellModes[mode];
      const [title,control,note]=modeInfo[mode];$('scene-name').textContent=title;$('control-title').textContent=control;$('mode-note').textContent=note;
      $('motion-controls').hidden=mode!=='motion';$('explosion-controls').hidden=mode!=='explode';
      pressed(document.querySelectorAll('[data-mode]'),'mode',mode);applyLayers();updatePose();fit();
    }
    list.onchange=()=>select(list.value);
    document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>modeChange(b.dataset.mode));
    document.querySelectorAll('[data-shell]').forEach(b=>b.onclick=()=>{state.shell=b.dataset.shell;if(state.shell==='off'&&partGroup(state.selected)==='shell')select('');applyLayers();fit();});
    viewButtons.forEach(b=>b.onclick=()=>setView(b.dataset.view));
    for(const [id,k] of [['polar','polar'],['azimuth','azimuth'],['explosion','explosion']]){
      $(id).oninput=()=>{pause();state[k]=+$(id).value;updatePose();if(k==='explosion')fit();};
    }
    $('show-axis').onchange=updatePose;
    $('play').onclick=()=>{
      if(state.playing) return pause();
      state.playing=true;state.elapsed=0;
      state.startPolar=state.polar;state.startAzimuth=state.azimuth;
      $('play').setAttribute('aria-pressed','true');$('play').textContent='暂停运动';
    };
    $('reset').onclick=()=>{
      state.polar=24;state.azimuth=0;state.explosion=65;state.shell={assembly:'ghost',motion:'off',explode:'solid'}[state.mode];
      for(const key in groups){state.visible[key]=true;$('layer-'+key).checked=true;}
      $('polar').value=24;$('azimuth').value=0;$('explosion').value=65;$('show-axis').checked=true;
      select('');modeChange(state.mode);setView('iso');
    };
    const pointers=new Map();let dragged=false, previousPinch=0;
    stage.onpointerdown=e=>{
      stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
      if(pointers.size===1)dragged=false;
      if(pointers.size===2){dragged=true;const [a,b]=pointers.values();previousPinch=Math.hypot(a.x-b.x,a.y-b.y);}
    };
    function zoom(factor){height=T.MathUtils.clamp(height*factor,22,2600);cameraUpdate();}
    stage.onpointermove=e=>{
      const prev=pointers.get(e.pointerId);if(!prev)return;
      const dx=e.clientX-prev.x,dy=e.clientY-prev.y;prev.x=e.clientX;prev.y=e.clientY;
      if(Math.hypot(prev.x-prev.startX,prev.y-prev.startY)>4)dragged=true;
      if(pointers.size===2){
        const [a,b]=pointers.values(),dist=Math.hypot(a.x-b.x,a.y-b.y);
        if(previousPinch>1&&dist>1)zoom(previousPinch/dist);previousPinch=dist;
      }else if(e.shiftKey||e.buttons===2){
        target.add(new T.Vector3(-dx,dy,0).multiplyScalar(height/stage.clientHeight).applyQuaternion(camera.quaternion));cameraUpdate();
      }else if(dragged){
        longitude-=dx*.008;latitude=T.MathUtils.clamp(latitude+dy*.008,-1.54,1.54);
        pressed(viewButtons,'view','');cameraUpdate();
      }
    };
    const ray=new T.Raycaster();
    stage.onpointerup=e=>{
      pointers.delete(e.pointerId);
      if(dragged||e.button!==0)return;
      const r=stage.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
      const hits=ray.intersectObjects(Object.values(meshes).filter(m=>m.visible),false);
      const hit=state.shell==='ghost'?(hits.find(h=>partGroup(h.object.name)!=='shell')||hits[0]):hits[0];
      select(hit?hit.object.name:'');
    };
    stage.onpointercancel=e=>{pointers.delete(e.pointerId);dragged=true;};
    stage.oncontextmenu=e=>e.preventDefault();
    stage.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(T.MathUtils.clamp(e.deltaY,-400,400)*.001));},{passive:false});
    stage.onkeydown=e=>{
      if(e.key==='+'||e.key==='=')zoom(.86);else if(e.key==='-')zoom(1.16);
      else if(e.key.startsWith('Arrow')){
        longitude+=({'ArrowLeft':-.12,'ArrowRight':.12}[e.key]||0);
        latitude=T.MathUtils.clamp(latitude+({'ArrowUp':.1,'ArrowDown':-.1}[e.key]||0),-1.54,1.54);
        pressed(viewButtons,'view','');cameraUpdate();
      }else return;e.preventDefault();
    };
    function resize(){
      const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
      aspect=w/h;gl.setSize(w,h,false);fit();
    }
    let last=0;
    function render(time){
      if(state.playing&&!document.hidden){
        state.elapsed+=Math.min((time-last)/1000,.08);
        const t=state.elapsed;
        // Ease from the manual pose into a signed scan; never wrap from +180 to -180.
        const mix=Math.min(t/2,1),ease=mix*mix*(3-2*mix);
        state.polar=Math.round(2*T.MathUtils.lerp(state.startPolar,30-30*Math.cos(t*Math.PI/4),ease))/2;
        state.azimuth=Math.round(T.MathUtils.lerp(state.startAzimuth,180*Math.sin(t*Math.PI/12),ease));
        $('polar').value=state.polar;$('azimuth').value=state.azimuth;updatePose();
      }
      last=time;
      if(dirty){
        const projected=new T.Vector3().project(camera),tag=$('rcm-label');
        tag.style.left=(projected.x+1)*50+'%';tag.style.top=(1-projected.y)*50+'%';
        gl.render(scene,camera);dirty=false;
      }
      requestAnimationFrame(render);
    }
    modeChange('assembly');resize();setView('iso');new ResizeObserver(resize).observe(stage);requestAnimationFrame(render);
  }
})();
