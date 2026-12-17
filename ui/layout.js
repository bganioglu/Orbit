'use strict'
const PaneLayout = (() => {
 // Handle hit areas straddle a shared edge without occupying layout space.
 const grip = 8
 const clamp = (n,min,max) => Math.max(min,Math.min(max,n))
 const normal = (value,fallback,min,max) => Number.isFinite(value) ? clamp(value,min,max) : fallback
 function preferences(raw) {
  const splits = {}
  for (let i=1;i<=6;i++) {
   const saved=raw?.splits?.[i]
   splits[i]={}
   for(const axis of ['x','y','bottom'])splits[i][axis]=normal(saved?.[axis],0.5,0.01,0.99)
  }
  return {side:normal(raw?.side,215,158,1200),splits}
 }
 function sidebar(width,requested){
  return clamp(requested,158,Math.max(158,width-568))
 }
 function compute(layout,width,height,sizes){
  const panes=[],handles=[]
  const box=(left,top,width,height)=>({left,top,width,height})
  function split(rect,key){
   const vertical=key!=='y',total=vertical?rect.width:rect.height
   const min=Math.min(vertical?268:166,Math.floor(total/2))
   const pos=clamp(Math.round(total*sizes[key]),min,total-min)
   const {left,top,width:w,height:h}=rect
   const track=vertical?box(left+pos-grip/2,top,grip,h):box(left,top+pos-grip/2,w,grip)
   handles.push({key,vertical,total,pos,min,track})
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
 return {preferences,sidebar,compute,neighbor}
})()
if(typeof module!=='undefined')module.exports=PaneLayout
