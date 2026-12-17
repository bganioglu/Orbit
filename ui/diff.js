'use strict'
// Parse only unified Git patches. All content, including paths, is untrusted.
function reviewDiff(text,artifacts,clipped=false){
 const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const note=clipped?'<p class="agAmber">Partial preview. Inspect the full worktree before approving.</p>':''
 const raw=()=>note+'<details><summary>Changes · plain text</summary><pre>'+escape(text)+'</pre></details>'
 const lines=text.split('\n')
 if(lines.length>5000||!lines[0].startsWith('diff --git '))return raw()
 const headers=new Map(artifacts.map((a,i)=>['diff --git a/'+a.name+' b/'+a.name,i]))
 const files=[]
 let file,oldLine,newLine
 for(const line of lines){
  if(line.startsWith('diff --git ')){
   const index=headers.get(line)
   file={index,name:index===undefined?line.slice(11):artifacts[index].name,added:0,removed:0,body:''}
   files.push(file)
   oldLine=newLine=null
   continue
  }
  const hunk=/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
  if(hunk){oldLine=Number(hunk[1]);newLine=Number(hunk[2])}
  if(oldLine===null||hunk||!['+','-',' '].includes(line[0])){
   if(oldLine===null&&/^(index |--- |\+\+\+ )/.test(line))continue
   file.body+='<div class="patchMeta">'+escape(line)+'</div>'
   continue
  }
  const add=line[0]==='+',remove=line[0]==='-'
  if(add)file.added++
  if(remove)file.removed++
  const style=add?'patchAdd':remove?'patchRemove':''
  file.body+='<div class="patchLine '+style+'"><span aria-hidden="true">'+(add?'':oldLine++)+'</span><span aria-hidden="true">'+(remove?'':newLine++)+'</span><code>'+escape(line)+'</code></div>'
 }
 return note+files.map((f,j)=>{
  const counts=clipped?'':'<span class="patchPlus">+'+f.added+'</span><span class="patchMinus">−'+f.removed+'</span>'
  const open=f.index===undefined?'':'<button type="button" data-go="artifact:'+f.index+'">View file</button>'
  return '<details class="patch"'+(j===0?' open':'')+'><summary><span>'+escape(f.name)+'</span>'+counts+'</summary><div class="patchCode">'+f.body+'</div>'+open+'</details>'
 }).join('')
}
if(typeof module!=='undefined')module.exports=reviewDiff
