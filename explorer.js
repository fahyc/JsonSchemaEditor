const Explorer=(()=>{
  let context,focusKey=null,shown=[],frame=0,collapsed=new Set(),selected=new Set(),map;
  function init(){
    if(EMBED_MODE)return;
    $('.zoom-controls').insertAdjacentHTML('afterbegin','<button id="toggle-map" title="Toggle minimap" aria-pressed="false">Map</button>');
    $('#canvas').insertAdjacentHTML('beforeend','<div id="graph-controls" hidden></div><canvas hidden id="minimap" width="400" height="260" aria-label="Minimap · click or drag to navigate"></canvas>');
    map=$('#minimap');
    $('#toggle-map').onclick=()=>{
      map.hidden=!map.hidden;$('#toggle-map').setAttribute('aria-pressed',String(!map.hidden));paint();
    };
    function pan(e){
      const b=map.getBoundingClientRect(),{x,y,w,t}=bounds();
      camera.x=canvas.clientWidth/2-(x+w*(e.clientX-b.left)/b.width)*zoom;
      camera.y=canvas.clientHeight/2-(y+t*(e.clientY-b.top)/b.height)*zoom;
      applyCamera();
    }
    map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);pan(e);};
    map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))pan(e);};
    new ResizeObserver(paint).observe(canvas);
  }
  function bounds(){
    const b=graphLayout.bounds,scale=Math.max(b.width/map.width,b.height/map.height);
    const w=scale*map.width,t=scale*map.height;
    return {x:b.x+(b.width-w)/2,y:b.y+(b.height-t)/2,w,t};
  }
  function paint(){
    if(!map||map.hidden||!graphLayout||frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const ctx=map.getContext('2d'),{x,y,w}=bounds(),scale=map.width/w;
      ctx.resetTransform();ctx.clearRect(0,0,map.width,map.height);ctx.scale(scale,scale);ctx.translate(-x,-y);
      for(const [key,p]of graphLayout.positions){
        ctx.fillStyle=selected.has(key)?'#ffce86':graphLayout.roots.includes(key)?'#aee6ac':'#7499ae';
        ctx.fillRect(p.x,p.y,p.width,p.height);
      }
      ctx.strokeStyle='#e6f5ff';ctx.lineWidth=3/scale;ctx.fillStyle='#92b8ff29';
      const box=[-camera.x/zoom,-camera.y/zoom,canvas.clientWidth/zoom,canvas.clientHeight/zoom];
      ctx.fillRect(...box);ctx.strokeRect(...box);
    });
  }
  function reset(){
    collapsed.clear();focusKey=null;selected.clear();$('#search').value='';drawGraph();fitGraph();
  }
  function focus(n){
    $('#search').value='';collapsed.clear();selected.clear();focusKey=n.key;drawGraph();fitGraph();
  }
  function filter(g){
    if(EMBED_MODE)return g;
    const id=JSON.stringify([state.mode,state.mode==='schema'?state.activeSchema:state.activeData]);
    if(id!==context){context=id;selected.clear();collapsed.clear();focusKey=null;}
    const keys=new Set(g.nodes.map(n=>n.key));
    if(!keys.has(focusKey))focusKey=null;
    for(const set of [selected,collapsed])for(const k of set)if(!keys.has(k))set.delete(k);
    if(focusKey===null&&!collapsed.size)return g;
    const outgoing=new Map(g.nodes.map(n=>[n.key,[]]));
    for(const e of g.edges)outgoing.get(e.from)?.push(e.to);
    const roots=focusKey===null?GraphLayout.layoutFamilies(g.nodes,g.edges).roots.filter(key=>
      state.mode==='data'||$('#all-schemas').checked||key.startsWith(state.activeSchema+'#')):[focusKey];
    const visible=new Set(roots);
    for(const k of visible)if(!collapsed.has(k))for(const child of outgoing.get(k)||[])visible.add(child);
    return {nodes:g.nodes.filter(n=>visible.has(n.key)),edges:g.edges.filter(e=>visible.has(e.from)&&visible.has(e.to)&&!collapsed.has(e.from))};
  }
  function controls(){
    const bar=$('#graph-controls');
    if(!bar)return;
    bar.hidden=!selected.size&&!collapsed.size&&focusKey===null;
    bar.innerHTML=`${focusKey!==null||collapsed.size?'<button id="show-all">Show all branches</button>':''}
      ${selected.size?`<button id="selected-nodes">${selected.size} selected</button>${state.mode==='schema'?'<button id="duplicate-selected">Duplicate</button>':''}<button id="clear-selected">Clear</button>`:''}`;
    if($('#show-all'))$('#show-all').onclick=reset;
    if($('#clear-selected'))$('#clear-selected').onclick=()=>{selected.clear();controls();};
    const group=()=>shown.filter(n=>selected.has(n.key));
    if($('#selected-nodes'))$('#selected-nodes').onclick=()=>{
      const nodes=group();
      openSmall('Selected nodes',`<p class="hint">Drag any selected card to move the group. Open a node below to edit it.</p>`+nodes.map((n,i)=>`<button class="picker-item" data-group="${i}">${h(n.name)} <small>${h(n.key||'/')}</small></button>`).join(''));
      for(const el of $$('[data-group]'))el.onclick=()=>{const n=nodes[el.dataset.group];closeSmall();state.mode==='schema'?openSchema(n):openData(n.path);};
    };
    if($('#duplicate-selected'))$('#duplicate-selected').onclick=()=>{
      try{
        const plan=Maintenance.duplicate(state.schemas,state.activeSchema,group());
        if(change(()=>{state.schemas=plan.schemas;})){reset();selected=new Set(plan.keys);controls();notify('Copies added to $defs in '+state.activeSchema);}
      }catch(e){notify(e.message);}
    };
    for(const card of $$('#nodes .node'))card.classList.toggle('picked',selected.has(shown[card.dataset.node].key));
    paint();
  }
  function decorate(nodes,errors){
    if(EMBED_MODE)return;
    shown=nodes;
    const visible=new Set(nodes.map(n=>n.key));
    for(const k of selected)if(!visible.has(k))selected.delete(k);
    const unused=state.mode==='schema'?new Set(Maintenance.unusedDefinitions(state.schemas).map(x=>x.key)):new Set();
    const counts=new Map(),lookup=new Set(currentGraph.nodes.map(n=>n.key));
    for(const e of errors){
      let p=e.path;
      while(!lookup.has(p)&&p.includes('/'))p=p.slice(0,p.lastIndexOf('/'));
      if(lookup.has(p))counts.set(p,(counts.get(p)||0)+1);
    }
    const parents=new Set(currentGraph.edges.filter(e=>e.from!==e.to).map(e=>e.from));
    for(const el of $$('#nodes .node')){
      const n=nodes[el.dataset.node],meta=el.querySelector('.node-meta'),key=n.key;
      const mark=state.mode==='schema'?state.graphMarks?.[JSON.stringify({doc:n.doc,path:n.path})]:undefined;
      meta.innerHTML=`<span title="${h(meta.textContent)}">${mark?.star?'★ ':''}${unused.has(key)?'Unused definition':h(meta.textContent)}</span>
        ${counts.has(key)?`<button class="node-issue" title="Show issues">⚠ ${counts.get(key)}</button>`:''}
        <button class="node-focus" title="Focus this node and dependencies">◎</button>
        ${parents.has(key)?`<button class="node-fold" title="${collapsed.has(key)?'Expand':'Collapse'} subtree">${collapsed.has(key)?'+':'−'}</button>`:''}`;
      if(mark?.note)meta.insertAdjacentHTML('beforebegin',`<div class="card-note" title="${h(mark.note)}">${h(mark.note)}</div>`);
      el.classList.toggle('unused',unused.has(key));
      el.classList.toggle('has-issues',counts.has(key));
      meta.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;e.stopPropagation();
        if(b.classList.contains('node-focus'))focus(n);
        else if(b.classList.contains('node-issue'))$('#validation-panel').hidden=false;
        else{
          const before=el.getBoundingClientRect();
          if(collapsed.has(key))collapsed.delete(key);else collapsed.add(key);
          drawGraph();
          const card=$$('#nodes .node')[shown.findIndex(x=>x.key===key)];
          if(card){const after=card.getBoundingClientRect();camera.x+=before.x-after.x;camera.y+=before.y-after.y;applyCamera();}
        }
      };
      el.addEventListener('click',e=>{
        if(e.shiftKey&&!e.target.closest('button')){
          e.stopImmediatePropagation();
          if(selected.has(key))selected.delete(key);else selected.add(key);controls();
        }
      },true);
    }
    controls();
  }
  return {init,filter,decorate,paint,focus,reset,selected:key=>selected.has(key)};
})();
