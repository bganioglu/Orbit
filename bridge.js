const {contextBridge,ipcRenderer:i}=require('electron')
const api={}
for(const key of ['terminalMenu','tmuxMode','usage','spaceSave','agent','readTodos','saveTodos','init','save','savedDevices','folder','start','retry','cancel','ready'])api[key]=(...args)=>i.invoke(key,...args)
for(const key of ['input','stop','resize'])api[key]=(...args)=>i.send(key,...args)
for(const key of ['reminderDue','data','exit','phase'])api[key]=fn=>i.on(key,(_, ...args)=>fn(...args))
api.copy=s=>i.send('copy',s)
api.paste=id=>i.invoke('paste',id)
contextBridge.exposeInMainWorld('api',api)
