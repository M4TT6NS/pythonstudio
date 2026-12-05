const $ = id => document.getElementById(id);
let pyodide = null, activeProjectId = null;
const editor = $("codeEditor"), output = $("output"), statusEl = $("status");
function setStatus(s){statusEl.textContent=s}
function updateLines(){const n=editor.value.split("\\n").length;$("lineNumbers").textContent=Array.from({length:n},(_,i)=>i+1).join("\\n")}
editor.addEventListener("input",updateLines); updateLines();
editor.addEventListener("keydown",e=>{if(e.key==="Tab"){e.preventDefault();const a=editor.selectionStart,b=editor.selectionEnd;editor.setRangeText("    ",a,b,"end")}});
async function loadRuntime(){if(pyodide)return pyodide;setStatus("Loading Python runtime…");pyodide=await loadPyodide();await pyodide.runPythonAsync(`
import sys, json
from js import document
class _UI:
    def __init__(self): self.items=[]
    def title(self, text): self.items.append({"type":"title","text":str(text)})
    def text(self, text): self.items.append({"type":"text","text":str(text)})
    def button(self, label, callback=None): self.items.append({"type":"button","text":str(label)})
    def input(self, label, placeholder=""): self.items.append({"type":"input","text":str(label),"placeholder":str(placeholder)})
    def heading(self, text): self.items.append({"type":"heading","text":str(text)})
    def divider(self): self.items.append({"type":"divider"})
    def show(self): 
        document.getElementById("uiPreview").contentWindow.postMessage(json.dumps(self.items), "*")
ui = _UI()
`);setStatus("Python ready");return pyodide}
window.addEventListener("message",e=>{if(e.data?.type==="python-ui"){}});
$("uiPreview").srcdoc=`<!doctype html><html><head><style>body{font:14px system-ui;background:#11151d;color:#e8edf7;padding:18px}h1{font-size:24px;margin:0 0 12px}h2{font-size:18px}p{color:#b8c3d4}button{background:#65d6a4;color:#092016;border:0;border-radius:6px;padding:9px 13px;margin:5px 0;cursor:pointer}input{display:block;background:#202a3a;color:white;border:1px solid #39465b;border-radius:5px;padding:9px;margin:6px 0}hr{border:0;border-top:1px solid #39465b}</style></head><body><div id="app">Your Python UI will appear here.</div><script>window.addEventListener('message',e=>{try{const items=JSON.parse(e.data);const root=document.getElementById('app');root.innerHTML='';for(const x of items){let el;if(x.type==='title')el=document.createElement('h1');else if(x.type==='heading')el=document.createElement('h2');else if(x.type==='button')el=document.createElement('button');else if(x.type==='input'){el=document.createElement('input');el.placeholder=x.placeholder||'';el.setAttribute('aria-label',x.text)}else if(x.type==='divider')el=document.createElement('hr');else el=document.createElement('p');el.textContent=x.text||'';root.appendChild(el)}}catch(err){}});<\/script></body></html>`;
async function runCode(){output.textContent="";try{const py=await loadRuntime();await py.runPythonAsync("ui.items = []");py.setStdout({batched:s=>output.textContent+=s});py.setStderr({batched:s=>output.textContent+=s});await py.runPythonAsync(editor.value);await py.runPythonAsync("ui.show()");if(!output.textContent)output.textContent="Program finished with no output."}catch(e){output.textContent+=String(e)}}
$("runBtn").onclick=runCode;
$("clearOutput").onclick=()=>output.textContent="";
$("installBtn").onclick=async()=>{const names=$("packages").value.split(",").map(x=>x.trim()).filter(Boolean);if(!names.length)return;try{const py=await loadRuntime();setStatus("Installing packages…");await py.loadPackage("micropip");await py.runPythonAsync(`import micropip\nawait micropip.install(${JSON.stringify(names)})`);setStatus("Packages installed")}catch(e){setStatus("Install failed");output.textContent=String(e)}};
async function api(url,opts={}){const r=await fetch(url,{headers:{"Content-Type":"application/json",...(opts.headers||{})},...opts});if(!r.ok){let d={};try{d=await r.json()}catch{}throw Error(d.error||"Request failed")}return r.status===204?null:r.json()}
async function refreshProjects(){const items=await api("/api/projects");const list=$("projectList");list.innerHTML="";items.forEach(p=>{const el=document.createElement("div");el.className="project-item"+(p.id===activeProjectId?" active":"");el.textContent=p.name;el.title=p.name;el.onclick=()=>openProject(p.id);list.appendChild(el)})}
async function openProject(id){const p=await api("/api/projects/"+id);activeProjectId=p.id;$("projectName").value=p.name;editor.value=p.code;updateLines();await refreshProjects();setStatus("Opened "+p.name)}
$("saveBtn").onclick=async()=>{try{const p=await api("/api/projects",{method:"POST",body:JSON.stringify({name:$("projectName").value,code:editor.value})});activeProjectId=p.id;await refreshProjects();setStatus("Saved")}catch(e){setStatus(e.message)}};
$("newProject").onclick=()=>{activeProjectId=null;$("projectName").value="Untitled project";editor.value="print(\\"Hello, world!\\")";updateLines();refreshProjects();setStatus("New project")};
$("downloadBtn").onclick=()=>{const blob=new Blob([editor.value],{type:"text/x-python"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=($("projectName").value.trim()||"main").replace(/[^a-z0-9_-]/gi,"_")+".py";a.click();URL.revokeObjectURL(a.href)};
refreshProjects().catch(e=>setStatus(e.message));
