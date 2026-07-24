// ---------- TAB SWITCHING ----------
function showTab(name){
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===name));
  document.querySelectorAll('.tab-panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+name));
  if(name==='stock') renderStockList();
  if(name==='report') renderReport();
  if(name==='settings') loadSettingsForm();
}

// ---------- STOCK TAB ----------
function renderStockList(){
  const q=(document.getElementById('stockSearch').value||'').trim().toLowerCase();
  const stock=getStock();
  const list=PRODUCTS.filter(p=>!q||p.name.toLowerCase().includes(q));
  document.getElementById('stockList').innerHTML=list.map(p=>{
    const val = stock[p.id]!==undefined ? stock[p.id] : '';
    return `<div class="stock-row">
      <div><div class="name">${p.emoji||''} ${escapeHtml(p.name)}</div><div class="cat">${escapeHtml(p.category)}</div></div>
      <div class="stock-ctrl">
        <button onclick="bumpStock('${p.id}',-1)">−</button>
        <input type="number" min="0" id="stk-${p.id}" value="${val}" placeholder="∞" onchange="setStockValue('${p.id}',this.value)">
        <button onclick="bumpStock('${p.id}',1)">+</button>
      </div>
    </div>`;
  }).join('');
}
function setStockValue(pid,val){
  const stock=getStock();
  if(val===''||val===null){ delete stock[pid]; } else { stock[pid]=Math.max(0,parseInt(val)||0); }
  setStock(stock);
}
function bumpStock(pid,delta){
  const stock=getStock();
  let cur = stock[pid]!==undefined ? stock[pid] : 0;
  cur = Math.max(0, cur+delta);
  stock[pid]=cur;
  setStock(stock);
  renderStockList();
}
function clearAllStock(){
  if(!confirm('Remove today\'s stock limits for ALL items (make everything unlimited)?'))return;
  setStock({});
  renderStockList();
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]))}

// ---------- REPORT TAB ----------
function renderReport(){
  const sales=getSales();
  const rows=Object.values(sales);
  let total=0;
  document.getElementById('reportBody').innerHTML = rows.length ? rows.map(r=>{
    total+=r.revenue;
    return `<tr><td>${escapeHtml(r.name)}</td><td>${r.qty}</td><td>${money(r.revenue)}</td></tr>`;
  }).join('') + `<tr><td>TOTAL</td><td></td><td>${money(total)}</td></tr>`
  : `<tr><td colspan="3" style="text-align:center;color:#888;padding:20px">No sales recorded today.</td></tr>`;
}
function buildDailyReportHtml(){
  const sales=getSales(), st=getSettings(), now=new Date();
  const rows=Object.values(sales);
  let total=0;
  const trs=rows.map(r=>{total+=r.revenue;return `<tr><td>${escapeHtml(r.name)} x${r.qty}</td><td>${money(r.revenue)}</td></tr>`}).join('');
  return `
   <h2>${escapeHtml(st.name)}</h2>
   <div class="center">Daily Sales Report</div>
   <div class="dash"></div>
   <div>Date: ${now.toLocaleDateString()}</div>
   <div>Printed: ${now.toLocaleTimeString()}</div>
   <div class="dash"></div>
   <table>${trs || '<tr><td>No sales</td><td></td></tr>'}</table>
   <div class="dash"></div>
   <table><tr style="font-size:14px;font-weight:bold"><td>TOTAL</td><td>${money(total)}</td></tr></table>`;
}
function printDailyReport(){ printText(buildDailyReportHtml()); }
function startNewDay(){
  if(!confirm('This clears today\'s stock counts and sales report to start fresh. Continue?'))return;
  setStock({}); setSales({});
  renderStockList(); renderReport();
  alert('New day started. Stock and sales cleared.');
}

// ---------- SETTINGS TAB ----------
function loadSettingsForm(){
  const s=getSettings();
  document.getElementById('setName').value=s.name;
  document.getElementById('setPhone').value=s.phone;
  document.getElementById('setAddress').value=s.address;
  document.getElementById('setGst').value=s.gst;
}
function saveSettingsForm(){
  setSettings({
    name:document.getElementById('setName').value.trim()||'AL RAZIQ FAST FOOD',
    phone:document.getElementById('setPhone').value.trim(),
    address:document.getElementById('setAddress').value.trim(),
    gst:document.getElementById('setGst').value.trim()
  });
  alert('Settings saved.');
}

// init
showTab('stock');
