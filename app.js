
const STORAGE_KEY = "club_hemingway_meal_records_v1";
const $ = (id) => document.getElementById(id);

const canvas = $("signatureCanvas");
const ctx = canvas.getContext("2d");
let drawing = false;
let hasSignature = false;

function resizeCanvas(){
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const previous = hasSignature ? canvas.toDataURL() : null;
  canvas.width = Math.floor(rect.width * ratio);
  canvas.height = Math.floor(rect.height * ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.lineWidth = 2.8;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#20150e";
  if(previous){
    const img = new Image();
    img.onload = () => ctx.drawImage(img,0,0,rect.width,rect.height);
    img.src = previous;
  }
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function pointFromEvent(e){
  const rect = canvas.getBoundingClientRect();
  const touch = e.touches?.[0] || e.changedTouches?.[0];
  return {
    x:(touch ? touch.clientX : e.clientX)-rect.left,
    y:(touch ? touch.clientY : e.clientY)-rect.top
  };
}
function startDraw(e){
  e.preventDefault();
  drawing = true;
  const p = pointFromEvent(e);
  ctx.beginPath();
  ctx.moveTo(p.x,p.y);
}
function draw(e){
  if(!drawing) return;
  e.preventDefault();
  const p = pointFromEvent(e);
  ctx.lineTo(p.x,p.y);
  ctx.stroke();
  hasSignature = true;
}
function stopDraw(e){
  if(!drawing) return;
  e.preventDefault();
  drawing = false;
}
["mousedown","touchstart"].forEach(ev=>canvas.addEventListener(ev,startDraw,{passive:false}));
["mousemove","touchmove"].forEach(ev=>canvas.addEventListener(ev,draw,{passive:false}));
["mouseup","mouseleave","touchend","touchcancel"].forEach(ev=>canvas.addEventListener(ev,stopDraw,{passive:false}));

$("clearSignature").addEventListener("click",()=>{
  ctx.clearRect(0,0,canvas.width,canvas.height);
  hasSignature=false;
});

function dateKey(d=new Date()){
  return d.toISOString().slice(0,10);
}
function getRecords(){
  try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]")}catch{return []}
}
function saveRecords(records){
  localStorage.setItem(STORAGE_KEY,JSON.stringify(records));
}
function normalize(s){
  return s.trim().toLowerCase().replace(/\s+/g," ");
}
function showMessage(text,type=""){
  const el=$("message");
  el.textContent=text;
  el.className="message "+type;
}
function resetForm(){
  $("employee").value="";
  $("confirmCheck").checked=false;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  hasSignature=false;
}
function saveRecord(){
  const department=$("department").value;
  const mealType=$("mealType").value;
  const employee=$("employee").value.trim();
  if(!department || !mealType || !employee){
    showMessage("Completa departamento, comida y colaborador.","error"); return;
  }
  if(!hasSignature){
    showMessage("La firma es obligatoria.","error"); return;
  }
  if(!$("confirmCheck").checked){
    showMessage("Debes confirmar que recibiste la comida.","error"); return;
  }
  const records=getRecords();
  const today=dateKey();
  const duplicate=records.find(r=>
    r.date===today &&
    r.mealType===mealType &&
    normalize(r.employee)===normalize(employee)
  );
  if(duplicate){
    $("duplicateText").textContent=`${employee} ya registró ${mealType.toLowerCase()} hoy a las ${duplicate.time}.`;
    $("duplicateDialog").showModal();
    return;
  }
  const now=new Date();
  records.push({
    id:crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    date:today,
    time:now.toLocaleTimeString("es-DO",{hour:"2-digit",minute:"2-digit"}),
    employee,department,mealType,
    signature:canvas.toDataURL("image/png")
  });
  saveRecords(records);
  showMessage("Comida registrada correctamente.","ok");
  resetForm();
  render();
}
$("saveBtn").addEventListener("click",saveRecord);
$("closeDuplicate").addEventListener("click",()=>$("duplicateDialog").close());

function render(){
  const records=getRecords().filter(r=>r.date===dateKey());
  $("lunchCount").textContent=records.filter(r=>r.mealType==="Almuerzo").length;
  $("dinnerCount").textContent=records.filter(r=>r.mealType==="Cena").length;
  $("totalCount").textContent=records.length;

  const deptFilter=$("filterDepartment");
  const current=deptFilter.value;
  const departments=[...new Set(records.map(r=>r.department))].sort();
  deptFilter.innerHTML='<option value="">Todos los departamentos</option>'+
    departments.map(d=>`<option ${d===current?"selected":""}>${d}</option>`).join("");

  const meal=$("filterMeal").value;
  const dep=deptFilter.value;
  const filtered=records.filter(r=>(!meal||r.mealType===meal)&&(!dep||r.department===dep));
  const body=$("recordsBody");
  if(!filtered.length){
    body.innerHTML='<tr><td colspan="5" class="empty">No hay registros para este filtro.</td></tr>';
  }else{
    body.innerHTML=filtered.slice().reverse().map(r=>`
      <tr>
        <td>${r.time}</td>
        <td>${escapeHtml(r.employee)}</td>
        <td>${escapeHtml(r.department)}</td>
        <td>${r.mealType}</td>
        <td><img class="signature-thumb" src="${r.signature}" alt="Firma"></td>
      </tr>`).join("");
  }
}
function escapeHtml(s){
  return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
}
$("filterDepartment").addEventListener("change",render);
$("filterMeal").addEventListener("change",render);

$("exportBtn").addEventListener("click",()=>{
  const rows=getRecords().filter(r=>r.date===dateKey());
  if(!rows.length){showMessage("No hay registros para exportar.","error");return}
  const csv=[
    ["Fecha","Hora","Colaborador","Departamento","Comida"],
    ...rows.map(r=>[r.date,r.time,r.employee,r.department,r.mealType])
  ].map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;a.download=`control_comidas_${dateKey()}.csv`;a.click();
  URL.revokeObjectURL(url);
});

$("clearDayBtn").addEventListener("click",()=>{
  if(!confirm("¿Borrar todos los registros de hoy? Esta acción no se puede deshacer.")) return;
  const other=getRecords().filter(r=>r.date!==dateKey());
  saveRecords(other);render();showMessage("Registros del día eliminados.","ok");
});

$("todayLabel").textContent=new Date().toLocaleDateString("es-DO",{weekday:"long",year:"numeric",month:"long",day:"numeric"});
render();

if("serviceWorker" in navigator){
  window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js"));
}
