'use strict'
function workspaceControls(){
 const grid=$('#grid'),side=$('aside'),sideGrip=$('#sideGrip')
 const handles=new Map()
 const bellQueue=new Set()
 const bells=$('#bells')
 let resizing,model
 const paint=(node,box)=>{
  for(const key of ['left','top','width','height'])node.style[key]=box[key]+'px'
 }
 function arrange(){
  // Preserve fractional CSS pixels at non-integer display scales.
  const {width,height}=grid.getBoundingClientRect()
  if(!width||!height)return
  model=PaneLayout.compute(s.layout,width,height,s.geometry.splits[s.layout])
  model.panes.forEach((rect,i)=>{
   const node=panes.get(s.slots[i])
   if(!node)return
   paint(node,rect)
   // Match xterm's default cells to the surface even after swaps and zoom.
   const surface=rect.left?'#1e1e1e':'#191919'
   if(node.dataset.surface!==surface){
    node.dataset.surface=surface
    node.style.backgroundColor=surface
   }
   const term=live.get(s.slots[i])?.term
   if(term&&term.options.theme.background!==surface)term.options.theme={...term.options.theme,background:surface}
  })
  for(const [key,h] of handles)h.hidden=!model.handles.some(part=>part.key===key)
  for(const part of model.handles){
   const {key,vertical,pos,min,total,track}=part
   let h=handles.get(key)
   if(!h){
    h=el('div','divider '+(vertical?'vertical':'horizontal'))
    h.tabIndex=0;h.setAttribute('role','separator')
    h.setAttribute('aria-orientation',vertical?'vertical':'horizontal')
    h.setAttribute('aria-label',!vertical?'Row height':key==='bottom'?'Lower pane width':'Pane width')
    bind(h,key)
    handles.set(key,h);grid.append(h)
   }
   h.hidden=false;paint(h,track)
   range(h,pos,min,part.max)
  }
 }
 function range(h,current,min,max){
  h.setAttribute('aria-valuemin',min)
  h.setAttribute('aria-valuemax',max)
  h.setAttribute('aria-valuenow',current)
 }
 function layout(){
  const width=PaneLayout.sidebar(innerWidth,s.geometry.side)
  side.style.width=width+'px'
  sideGrip.hidden=s.collapsed
  range(sideGrip,width,158,innerWidth-568)
  arrange()
 }
 function metric(key){
  if(key==='side')return {pos:side.offsetWidth,vertical:true}
  return model.handles.find(h=>h.key===key)
 }
 function adjust(key,pos,linked=false){
  if(key==='side'){
   s.geometry.side=PaneLayout.sidebar(innerWidth,pos)
   layout()
  }else{
   const {total,min,max}=metric(key)
   const splits=s.geometry.splits[s.layout]
   splits[key]=Math.max(min,Math.min(max,pos))/total
   if(s.layout===6&&key!=='y'){
    const other=key==='x'?'bottom':'x'
    if(linked)splits[other]=splits[key]
    else if(Math.abs(splits[other]-splits[key])*total<6)splits[key]=splits[other]
   }
   arrange()
  }
 }
 function finish(cancel=false){
  if(!resizing)return
  const {handle,before}=resizing
  resizing=null
  document.body.classList.remove('sizing-x','sizing-y')
  handle.classList.remove('held')
  if(cancel){s.geometry=before;layout()}
  else save()
  s.slots.forEach(fit)
  finishGesture()
 }
 function bind(handle,key){
  handle.setAttribute('aria-description','Drag to resize. Double-click or press Enter to reset.')
  handle.onpointerdown=e=>{
   if(e.button||resizing)return
   e.preventDefault();e.stopPropagation()
   const {vertical,pos}=metric(key)
   resizing={handle,key,before:structuredClone(s.geometry),pos,vertical,origin:vertical?e.clientX:e.clientY}
   handle.setPointerCapture(e.pointerId)
   handle.classList.add('held')
   document.body.classList.add(vertical?'sizing-x':'sizing-y')
  }
  handle.onpointermove=e=>{
   if(resizing?.handle!==handle)return
   const {pos,origin,vertical}=resizing
   adjust(key,pos+(vertical?e.clientX:e.clientY)-origin,e.shiftKey)
  }
  handle.onpointerup=()=>finish()
  handle.onlostpointercapture=()=>finish()
  handle.onpointercancel=()=>finish(true)
  handle.ondblclick=e=>{
   adjust(key,key==='side'?215:metric(key).total*PaneLayout.defaults(s.layout)[key],e.shiftKey);save()
  }
  handle.onkeydown=e=>{
   const {vertical,pos}=metric(key)
   const keys=vertical?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown']
   if(!keys.includes(e.key)&&e.key!=='Enter')return
   e.preventDefault();e.stopPropagation()
   if(e.key==='Enter')handle.ondblclick(e)
   else {adjust(key,pos+(keys.indexOf(e.key)?12:-12),e.shiftKey);save()}
  }
 }
 bind(sideGrip,'side')
 new ResizeObserver(arrange).observe(grid)
 window.addEventListener('resize',layout)
 function indicators(){
  for(const id of bellQueue)if(!live.has(id))bellQueue.delete(id)
  if(document.hasFocus()&&!minimized.has(s.active))bellQueue.delete(s.active)
  for(const [id,node] of panes)node.classList.toggle('ring',bellQueue.has(id))
  bells.hidden=!bellQueue.size
  bells.querySelector('span').textContent=String(bellQueue.size)
 }
 function jump(){
  const id=bellQueue.values().next().value
  if(id){bellQueue.delete(id);select(id)}
 }
 function bell(id){
  if(id===s.active&&!minimized.has(id)&&document.hasFocus())return
  bellQueue.add(id)
  indicators();nav()
 }
 function shortcuts(e){
  if(e.key==='Escape'&&resizing){
   finish(true);return true
  }
  if(!(local==='mac'?e.metaKey:e.ctrlKey))return false
  if(e.altKey&&/^Arrow(Up|Down|Left|Right)$/.test(e.key)){
   const i=PaneLayout.neighbor(model.panes,s.slots.indexOf(s.active),e.key)
   if(i>=0)select(s.slots[i])
   return true
  }
  if(e.shiftKey&&e.key==='Enter'&&(s.layout||restore)){focusPane(s.active);return true}
  if(e.shiftKey&&e.key.toLowerCase()==='j'){jump();return true}
  return false
 }
 bells.onclick=jump
 window.addEventListener('blur',()=>{finish()})
 window.addEventListener('focus',()=>{if(bellQueue.has(s.active))nav()})
 return {isSizing:()=>!!resizing,layout,bell,indicators,shortcuts,ringing:id=>bellQueue.has(id)}
}
