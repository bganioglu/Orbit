'use strict'
const PaneLayout = (() => {
 // Handle hit areas straddle a shared edge without occupying layout space.
 const grip = 8
 const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
 const normal = (value,fallback,min,max) => Number.isFinite(value) ? clamp(value,min,max) : fallback
 // Keep persisted layout IDs stable. Additional layouts describe panes per row.
 const rows=[null,null,null,null,null,null,null,[3,2],[3,3],[3,2,2],[3,3,2],[3,3,3]]
 const counts=[1,2,2,3,3,3,4,...rows.slice(7).map(list=>list.reduce((a,b)=>a+b))]
 function defaults(i){
  if(!rows[i])return {x:.5,y:.5,bottom:.5}
  const ratios={}
  function partition(prefix,n){
   for(let j=0;j<n-1;j++)ratios[prefix+j]=1/(n-j)
  }
  partition('row',rows[i].length)
  rows[i].forEach((n,r)=>partition('col'+r+'-',n))
  return ratios
 }
 function preferences(raw) {
  const splits = {}
  for (let i=1;i<counts.length;i++) {
   const saved=raw?.splits?.[i]
   splits[i]={}
   for(const [axis,value] of Object.entries(defaults(i)))splits[i][axis]=normal(saved?.[axis],value,0.01,0.99)
  }
  return {side:normal(raw?.side,215,158,1200),splits}
 }
 function sidebar(width,requested){
  return clamp(requested,158,Math.max(158,width-568))
 }
 function compute(layout,width,height,sizes){
  const panes=[],handles=[]
  const box=(left,top,width,height)=>({left,top,width,height})
  function split(rect,key,n=2){
   const vertical=key!=='y'&&!key.startsWith('row'),total=vertical?rect.width:rect.height
   const min=Math.min(vertical?268:166,Math.floor(total/n)),max=total-min*(n-1)
   const pos=clamp(Math.round(total*(sizes?.[key]??1/n)),min,max)
   const {left,top,width:w,height:h}=rect
   const track=vertical?box(left+pos-grip/2,top,grip,h):box(left,top+pos-grip/2,w,grip)
   handles.push({key,vertical,total,pos,min,max,track})
   return vertical
    ? [box(left,top,pos,h),box(left+pos,top,total-pos,h)]
    : [box(left,top,w,pos),box(left,top+pos,w,total-pos)]
  }
  const all=box(0,0,width,height)
  if(layout===0)panes.push(all)
  if(layout===1||layout===2)panes.push(...split(all,layout===1?'x':'y'))
  if(layout===3||layout===4){
   const [left,right]=split(all,'x')
   if(layout===3)panes.push(left,...split(right,'y'))
   else panes.push(...split(left,'y'),right)
  }
  if(layout===5||layout===6){
   const [top,bottom]=split(all,'y')
   if(layout===5)panes.push(top,...split(bottom,'x'))
   else panes.push(...split(top,'x'),...split(bottom,'bottom'))
  }
  if(rows[layout]){
   function partition(rect,prefix,n){
    if(n===1)return [rect]
    const parts=[]
    for(let j=0;j<n-1;j++){
     const [first,rest]=split(rect,prefix+j,n-j)
     parts.push(first);rect=rest
    }
    return [...parts,rect]
   }
   const list=rows[layout]
   partition(all,'row',list.length).forEach((rect,r)=>panes.push(...partition(rect,'col'+r+'-',list[r])))
  }
  return {panes,handles}
 }
 function neighbor(rects,from,key){
  const horizontal=key==='ArrowLeft'||key==='ArrowRight'
  const reverse=key==='ArrowLeft'||key==='ArrowUp'
  const span=r=>horizontal?[r.left,r.left+r.width,r.top,r.top+r.height]:[r.top,r.top+r.height,r.left,r.left+r.width]
  const [a,b,c,d]=span(rects[from])
  let best=-1,score=Infinity
  rects.forEach((r,i)=>{
   const [x,y,u,v]=span(r)
   const distance=reverse?a-y:x-b
   const overlap=Math.min(d,v)-Math.max(c,u)
   if(distance<0||overlap<=0)return
   const rank=distance*10000-overlap
   if(rank<score){score=rank;best=i}
  })
  return best
 }
 return {rows,counts,defaults,preferences,sidebar,compute,neighbor}
})()
if(typeof module!=='undefined')module.exports=PaneLayout
