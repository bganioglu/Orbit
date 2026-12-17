'use strict'
async function setupTodos(){
 const M=TodoModel, deck=$('#todoList'),editor=$('#todoEditor'),dialog=$('#todoDialog'),toast=$('#todoAlert')
 const collapsed=new Set(['completed'])
 let data,selected,toastTimer,busy=false
 const add=$('#todoAdd'),settings=$('#todoSettings')
 add.disabled=settings.disabled=true
 try{data=await api.readTodos()}catch{deck.textContent='Unable to load reminders.';return}
 add.disabled=settings.disabled=false
 function dateLabel(item){
  const now=new Date(),date=new Date(item.date+'T12:00')
  const label=item.date===M.day(now)?'Today':item.date===M.day(M.plus(now,1))?'Tomorrow':
   date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:date.getFullYear()===now.getFullYear()?undefined:'numeric'})
  return label+(item.time?' · '+new Date(M.due(item)).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):'')
 }
 function reveal(id){
  const item=data.items.find(t=>t.id===id)
  if(!item)return
  collapsed.delete(item.done?'completed':M.groupFor(item,data))
  selected=id;draw()
  deck.querySelector('.chosen')?.scrollIntoView({block:'nearest'})
 }
 async function save(next){
  if(busy)return false
  busy=true
  try{
   const validated=M.validate(next)
   await api.saveTodos(validated)
   data=validated;Studio.todos(data);draw();return true
  }catch(e){
   alert(e.message.includes('Invalid reminder')?'Check the date, time and category names.':'Could not save reminders. Please try again.')
   return false
  }finally{busy=false}
 }
 function row(item){
  const node=el('div','todo-row'+(selected===item.id?' chosen':'')+(item.done?' done':''))
  const circle=button(item.done?'check':'',item.done?'Mark incomplete':'Complete reminder',async()=>{
   const next={...item,done:!item.done}
   if(item.done)collapsed.delete(M.groupFor(next,data))
   selected=null
   await save({...data,items:data.items.map(t=>t.id===item.id?next:t)})
  })
  circle.className='todo-circle';circle.setAttribute('role','checkbox');circle.setAttribute('aria-checked',String(item.done))
  circle.setAttribute('aria-label',item.title)
  const linked=Studio.linked(item.id)
  const text=button('',linked?'Open task terminal':'Select reminder',()=>{
   if(linked){Studio.jump(item.id);return}
   const active=selected!==item.id
   selected=active?item.id:null
   deck.querySelector('.chosen')?.classList.remove('chosen')
   node.classList.toggle('chosen',active)
  })
  text.className='todo-text';text.setAttribute('aria-label',item.title)
  text.append(el('span','todo-title',item.title))
  if(linked){
   node.classList.add('linked')
   text.setAttribute('aria-label','Open task terminal · '+item.title)
   text.querySelector('.todo-title').append(icon('arrow-up-right','#a5d7c7'))
  }
  if(item.date)text.append(el('span','when'+(M.overdue(item)?' late':''),dateLabel(item)))
  const info=button('info','Reminder details',()=>details(item))
  info.className='todo-info'
  node.append(circle,text,info)
  if(!item.done&&!linked){
   const assign=button('sparkles','Assign Agent',()=>Studio.open(item.id,true),'Assign Agent')
   assign.className='assignTask';node.append(assign)
  }
  return node
 }
 function group(id,name,items){
  const section=el('div','todo-group')
  const toggle=button('',name,()=>{
   if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id)
   draw()
  })
  toggle.className='group-name'
  toggle.setAttribute('aria-expanded',String(!collapsed.has(id)))
  toggle.append(icon(collapsed.has(id)?'chevron-right':'chevron-down'),el('span','name',name),el('span','count',String(items.length)))
  const head=el('div','row')
  head.append(toggle)
  if(id!=='completed'){
   const plus=button('plus','Add to '+name,()=>compose(id))
   plus.className='group-add';head.append(plus)
  }
  section.append(head)
  if(!collapsed.has(id))for(const t of items)section.append(row(t))
  deck.append(section)
 }
 function draw(){
  const position=deck.scrollTop
  deck.replaceChildren()
  const visible=data.items.filter(Studio.belongs),active=visible.filter(t=>!t.done),done=visible.filter(t=>t.done)
  const sections=new Map(data.groups.map(g=>[g.id,[]]))
  sections.set('',[])
  const now=new Date()
  for(const item of active)sections.get(M.groupFor(item,data,now)).push(item)
  const sort=(a,b)=>(a.date||'9999-12-31').localeCompare(b.date||'9999-12-31')||(a.time||'23:59').localeCompare(b.time||'23:59')
  for(const {id,name} of data.groups)group(id,name,sections.get(id).sort(sort))
  const inbox=sections.get('').sort(sort)
  if(data.groups.length&&inbox.length)group('','Other',inbox)
  else for(const t of inbox)deck.append(row(t))
  if(!active.length&&!data.groups.length&&editor.hidden){
   const empty=button('', 'New reminder',()=>compose(),'New reminder')
   empty.prepend(el('span','empty-circle'));empty.className='todo-empty';deck.append(empty)
  }
  if(done.length)group('completed','Completed',done)
  deck.scrollTop=position
 }
 function blank(group=''){
  return {title:'',date:'',time:'',done:false,id:crypto.randomUUID(),group}
 }
 function upsert(item){
  const items=data.items.filter(t=>t.id!==item.id)
  return save({...data,items:[...items,item]})
 }
 function closeEditor(){editor.hidden=true;editor.replaceChildren();draw()}
 function compose(group=''){
  if(!editor.hidden){editor.querySelector('input').focus();return}
  const draft=blank(group)
  editor.hidden=false
  const text=el('input')
  text.placeholder='New reminder';text.maxLength=300;text.setAttribute('aria-label','New reminder title')
  const actions=el('div','row')
  const category=data.groups.find(g=>g.id===group)
  const status=el('span','name',category?.name||'')
  const accept=async()=>{
   draft.title=text.value.trim()
   if(!draft.title){text.focus();return}
   if(await upsert(draft)){closeEditor();reveal(draft.id)}
  }
  const more=button('info','Set date, time and category',()=>{draft.title=text.value;details(draft,true)})
  const ok=button('check','Save reminder',accept)
  ok.className='todo-confirm'
  actions.append(status,more,button('x','Cancel',closeEditor),ok)
  text.onkeydown=e=>{
   if(e.isComposing)return
   if(e.key==='Enter')accept()
   if(e.key==='Escape')closeEditor()
  }
  editor.append(text,actions);draw();text.focus()
 }
 function open(title){
  dialog.replaceChildren()
  const form=el('form')
  const head=el('div','row')
  const heading=el('h3','',title);heading.id='todoHeading'
  head.append(heading,el('div','grow'),button('x','Close',()=>dialog.close()))
  form.append(head);dialog.append(form)
  return form
 }
 function field(parent,name,control){
  const label=el('label','todo-field',name)
  label.append(control);parent.append(label)
 }
 function submit(form,fn,text='Save'){
  const actions=el('div','row actions')
  const ok=el('button','primary',text);ok.type='submit'
  actions.append(el('div','grow'),button('','Cancel',()=>dialog.close(),'Cancel'),ok)
  form.append(actions)
  form.onsubmit=e=>{e.preventDefault();fn()}
  return actions
 }
 async function deleteTask(id){
  const item=data.items.find(t=>t.id===id)
  if(!item||!confirm('Delete “'+item.title+'” from Tasks and TODO? Terminals, runs and schedules will continue.'))return false
  return save({...data,items:data.items.filter(t=>t.id!==id)})
 }
 function details(item,isNew=false){
  const form=open(isNew?'New reminder':'Reminder details')
  const title=el('input')
  title.required=true;title.maxLength=300;title.value=item.title;title.placeholder='What do you need to do?'
  field(form,'Reminder',title)
  const group=el('select')
  if(data.groups.length){
   group.append(new Option(['days','plan'].includes(data.preset)?'Automatic by date':'Other',''))
   for(const g of data.groups)group.append(new Option(g.name,g.id))
   group.value=item.group;field(form,'Category',group)
  }
  const dates=el('div','todo-dates'),date=el('input'),time=el('input')
  date.type='date';date.value=item.date
  time.type='time';time.value=item.time
  time.oninput=()=>{if(time.value&&!date.value)date.value=M.day()}
  date.oninput=()=>{if(!date.value)time.value=''}
  field(dates,'Date',date);field(dates,'Time',time);form.append(dates)
  const shortcuts=el('div','row todo-quick')
  for(const [name,offset] of [['Today',0],['Tomorrow',1],['Clear',null]]){
   shortcuts.append(button('',name,()=>{
    if(offset===null){date.value='';time.value=''}
    else date.value=M.day(M.plus(new Date(),offset))
   },name))
  }
  form.append(shortcuts,el('p','','Set a time for a local alert while Orbit is running.'))
  const actions=submit(form,async()=>{
   if(!title.value.trim()){title.focus();return}
   const next={...item,title:title.value.trim(),date:date.value,time:time.value,group:group.value}
   if(await upsert(next)){
    dialog.close()
    if(isNew)closeEditor()
    reveal(item.id)
   }
  },isNew?'Add':'Save')
  if(!isNew){
   const remove=button('trash-2','Delete reminder',async()=>{
    if(await deleteTask(item.id))dialog.close()
   })
   remove.className='todo-delete';actions.prepend(remove)
  }
  dialog.showModal();title.focus()
 }
 function customize(){
  const form=open('Categories')
  let groups=structuredClone(data.groups)
  const preset=el('select')
  for(const [id,[name]] of Object.entries(M.presets))preset.append(new Option(name,id))
  preset.value=data.preset
  field(form,'Preset',preset)
  const note=el('p'),rows=el('div','category-list')
  const insert=button('plus','Add category',()=>{
   if(groups.length>=32)return
   if(preset.value==='simple')preset.value='custom'
   groups.push({name:'',id:crypto.randomUUID()});refresh()
   rows.querySelectorAll('input')[groups.length-1].focus()
  },'Add category')
  insert.className='todo-insert'
  form.append(note,rows,insert)
  const refresh=()=>{
   rows.replaceChildren()
   note.textContent=['days','plan'].includes(preset.value)?'Dates sort automatically unless you choose a category. Overdue items stay with Today in Time horizons.':'Rename or reorder groups below. Changing presets keeps your reminders and resets grouping.'
   insert.disabled=groups.length>=32
   groups.forEach((g,i)=>{
    const r=el('div','row')
    const name=el('input')
    name.required=true;name.maxLength=40;name.placeholder='Category name';name.value=g.name
    name.setAttribute('aria-label','Category '+(i+1))
    name.oninput=()=>g.name=name.value
    const move=offset=>{
     groups.splice(i,1);groups.splice(i+offset,0,g);refresh()
     rows.querySelectorAll('input')[i+offset].focus()
    }
    const up=button('arrow-up','Move up',()=>move(-1)),down=button('arrow-down','Move down',()=>move(1))
    up.disabled=i===0;down.disabled=i===groups.length-1
    r.append(name,up,down,button('x','Remove category',()=>{groups.splice(i,1);refresh()}))
    rows.append(r)
   })
  }
  preset.onchange=()=>{groups=preset.value===data.preset?structuredClone(data.groups):M.defaults(preset.value);refresh()}
  refresh()
  submit(form,async()=>{
   const seen=new Set()
   for(const g of groups){
    const name=g.name.trim().toLowerCase()
    if(!name||seen.has(name)){alert('Give each category a unique name.');return}
    seen.add(name)
   }
   if(await save({...data,preset:preset.value,groups})){
    collapsed.clear();collapsed.add('completed');draw();dialog.close()
   }
  },'Done')
  dialog.showModal()
 }
 Studio.bind({deleteTask,details,draw,compose:()=>compose(),closeEditor,reveal,complete:id=>{const item=data.items.find(t=>t.id===id);return item&&upsert({...item,done:true})}})
 Studio.todos(data)
 add.onclick=()=>compose()
 settings.onclick=customize
 api.reminderDue((text,id)=>{
  draw()
  toast.replaceChildren(icon('bell-ring'),el('span','',text))
  toast.hidden=false
  toast.onclick=()=>{toast.hidden=true;Studio.locate(id);if(s.collapsed){s.collapsed=false;render()}reveal(id)}
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,10000)
 })
 setInterval(()=>{if(!deck.contains(document.activeElement))draw()},60000)
 draw()
}
