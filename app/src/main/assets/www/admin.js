// ---------- TAB SWITCHING ----------
function showTab(name){
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===name));
  document.querySelectorAll('.tab-panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+name));
  if(name==='stock') renderStockList();
  if(name==='report') renderReport();
  if(name==='settings') loadSettingsForm();
  if(name==='catalog') renderCatalogList();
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
        <button onclick="bumpStock('${p.id}',-1)">âˆ’</button>
        <input type="number" min="0" id="stk-${p.id}" value="${val}" placeholder="âˆž" onchange="setStockValue('${p.id}',this.value)">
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
function buildDailyReportText(){
  const sales=getSales(), st=getSettings(), now=new Date();
  const rows=Object.values(sales);
  let total=0;
  const body=rows.length ? rows.map(r=>{
    total+=r.revenue;
    const lines=r.name.replace(/:\s*/, ":\n").replace(/,\s*/g, "\n");
    return `${lines} x${r.qty}   ${money(r.revenue)}`;
  }).join('\n') : 'No sales';
  return [
    st.name,
    'Daily Sales Report',
    '------------------------',
    `Date: ${now.toLocaleDateString()}`,
    `Printed: ${now.toLocaleTimeString()}`,
    '------------------------',
    body,
    '------------------------',
    `TOTAL   ${money(total)}`,
    '------------------------'
  ].join('\n');
}
let currentDailyReport=null;
function printDailyReport(){
  currentDailyReport={html:buildDailyReportHtml(),text:buildDailyReportText()};
  document.getElementById('dailyReportPreview').innerHTML=currentDailyReport.html;
  document.getElementById('dailyReportModal').classList.add('show');
  sendDailyReport();
}
function setDailyPrintStatus(message,kind){
  const el=document.getElementById('dailyPrintStatus'),btn=document.getElementById('dailyPrintBtn');
  el.textContent=message; el.className='print-status '+(kind||'');
  btn.disabled=kind==='printing'; btn.textContent=kind==='printing'?'Printing...':'Retry Print';
}
function sendDailyReport(){
  if(!currentDailyReport)return;
  if(window.SunmiPrinter&&window.SunmiPrinter.printPlainText){
    setDailyPrintStatus('Sending report to SUNMI. Press Done after the paper prints.','printing');
    window.SunmiPrinter.printPlainText(currentDailyReport.text);
  } else {
    document.getElementById('printArea').innerHTML=currentDailyReport.html;
    window.print(); setDailyPrintStatus('Sent to browser printer.','success');
  }
}
function doneDailyReport(){
  releaseDailyPrinter();
  currentDailyReport=null;
  document.getElementById('dailyReportModal').classList.remove('show');
}
function releaseDailyPrinter(){
  if(window.SunmiPrinter&&window.SunmiPrinter.done){
    const status=window.SunmiPrinter.done();
    console.log('SUNMI daily-report completion; printer status:',status);
    return status;
  }
  return 'unavailable';
}
// UI only: the report remains available and the printer state is untouched.
function closeDailyReport(){document.getElementById('dailyReportModal').classList.remove('show')}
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

// ---------- PRODUCTS & DEALS ----------
let editorPhoto='';
function catalogPrice(p){
  return p.sizes?Object.entries(p.sizes).map(([name,price])=>`${name}: ${money(price)}`).join(' / '):money(p.price);
}
function renderCatalogList(){
  const input=document.getElementById('catalogSearch'); if(!input)return;
  const q=input.value.trim().toLowerCase();
  const list=PRODUCTS
    .filter(p=>!q||[p.name,p.category,p.description].some(v=>String(v||'').toLowerCase().includes(q)))
    .sort((a,b)=>{
      const addedOrder=p=>Number(p.createdAt)||(String(p.id).startsWith('custom-')?1:0);
      return addedOrder(b)-addedOrder(a);
    });
  document.getElementById('catalogList').innerHTML=list.length?list.map(p=>`
    <article class="catalog-row"><img src="${p.image||'images/items/deal-pic.jpeg'}" alt="">
      <div class="catalog-copy"><strong>${escapeHtml(p.name)}</strong><span>${escapeHtml(p.category)}</span><small>${escapeHtml(p.description||'No description')}</small><b>${escapeHtml(catalogPrice(p))}</b></div>
      <div class="catalog-actions"><button onclick='openProductEditor(${JSON.stringify(p.id)})'>Edit</button><button class="delete-product" onclick='deleteProduct(${JSON.stringify(p.id)})'>Delete</button></div>
    </article>`).join(''):'<div class="empty">No matching products or deals.</div>';
}
function refreshCategoryChoices(){
  const names=[...new Set(PRODUCTS.map(p=>p.category).filter(Boolean))];
  document.getElementById('categoryChoices').innerHTML=names.map(c=>`<option value="${escapeHtml(c)}">`).join('');
}
function openProductEditor(id){
  const p=id?PRODUCTS.find(item=>item.id===id):null;
  document.getElementById('productForm').reset();
  document.getElementById('editProductId').value=p?p.id:'';
  document.getElementById('productEditorTitle').textContent=p?'Edit Product / Deal':'Add Product / Deal';
  document.getElementById('editType').value=p&&p.category==='Deals'?'deal':'product';
  document.getElementById('editName').value=p?p.name:'';
  document.getElementById('editCategory').value=p?p.category:'';
  document.getElementById('editDescription').value=p?(p.description||''):'';
  document.getElementById('editPrice').value=p&&!p.sizes?p.price:'';
  document.getElementById('editHasSizes').checked=!!(p&&p.sizes);
  document.getElementById('sizeRows').innerHTML='';
  Object.entries((p&&p.sizes)||{}).forEach(([name,price])=>addSizeRow(name,price));
  editorPhoto=p?(p.image||''):'';
  showEditorPhoto(editorPhoto); refreshCategoryChoices(); handleTypeChange(); toggleSizePricing();
  document.getElementById('productEditorModal').classList.add('show');
}
function closeProductEditor(){document.getElementById('productEditorModal').classList.remove('show')}
function handleTypeChange(){
  const deal=document.getElementById('editType').value==='deal';
  if(deal){document.getElementById('editCategory').value='Deals';document.getElementById('editHasSizes').checked=false}
  document.getElementById('editCategory').readOnly=deal;
  document.getElementById('editHasSizes').disabled=deal; toggleSizePricing();
}
function toggleSizePricing(){
  const sized=document.getElementById('editHasSizes').checked;
  document.getElementById('sizesGroup').hidden=!sized;document.getElementById('singlePriceGroup').hidden=sized;
  document.getElementById('editPrice').required=!sized;
  if(sized&&!document.querySelector('#sizeRows .size-row'))addSizeRow();
}
function addSizeRow(name='',price=''){
  const row=document.createElement('div');row.className='size-row';
  row.innerHTML=`<input class="size-name" placeholder="Size name" value="${escapeHtml(name)}" maxlength="30" required><input class="size-price" type="number" min="0" step="1" placeholder="Price" value="${price}" required><button type="button" onclick="this.parentElement.remove()">&times;</button>`;
  document.getElementById('sizeRows').appendChild(row);
}
function showEditorPhoto(src){
  const img=document.getElementById('editPhotoPreview'),placeholder=document.getElementById('photoPlaceholder');
  img.src=src||'';img.style.display=src?'block':'none';placeholder.style.display=src?'none':'block';
}
function previewProductPhoto(input){
  const file=input.files&&input.files[0];if(!file)return;
  if(!file.type.startsWith('image/')){alert('Please choose an image file.');input.value='';return}
  const reader=new FileReader();reader.onload=()=>compressPhoto(reader.result).then(src=>{editorPhoto=src;showEditorPhoto(src)});reader.readAsDataURL(file);
}
function compressPhoto(src){
  return new Promise(resolve=>{const img=new Image();img.onload=()=>{const max=700,scale=Math.min(1,max/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.78))};
    img.onerror=()=>resolve(src);img.src=src});
}
function makeProductId(){return 'custom-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7)}
function saveProduct(event){
  event.preventDefault();
  const oldId=document.getElementById('editProductId').value,sized=document.getElementById('editHasSizes').checked;
  if(!editorPhoto){alert('Please choose a product photo.');return}
  let sizes;if(sized){sizes={};document.querySelectorAll('#sizeRows .size-row').forEach(row=>{const name=row.querySelector('.size-name').value.trim(),price=Number(row.querySelector('.size-price').value);if(name)sizes[name]=price});if(!Object.keys(sizes).length){alert('Add at least one size and price.');return}}
  const previous=oldId?getCatalog().find(p=>p.id===oldId):null;
  const item={id:oldId||makeProductId(),image:editorPhoto,category:document.getElementById('editCategory').value.trim(),name:document.getElementById('editName').value.trim(),description:document.getElementById('editDescription').value.trim(),createdAt:previous&&previous.createdAt?previous.createdAt:Date.now()};
  if(sized)item.sizes=sizes;else item.price=Number(document.getElementById('editPrice').value);
  const catalog=getCatalog(),index=catalog.findIndex(p=>p.id===item.id);if(index>=0)catalog[index]=item;else catalog.push(item);
  try{setCatalog(catalog)}catch(error){alert('The photo could not be saved. Choose a smaller photo and try again.');return}
  closeProductEditor();renderCatalogList();alert(index>=0?'Changes saved.':'Product added.');
}
function deleteProduct(id){
  const item=PRODUCTS.find(p=>p.id===id);
  if(!item||!confirm(`Delete "${item.name}" from the ordering system? Past sales reports will remain unchanged.`))return;
  setCatalog(getCatalog().filter(p=>p.id!==id));
  const stock=getStock();delete stock[id];setStock(stock);
  const draft=getOrderDraft();if(draft&&Array.isArray(draft.cart)){draft.cart=draft.cart.filter(i=>i.pid!==id);setOrderDraft(draft)}
  renderCatalogList();
}

// Present an existing admin section as a focused screen when opened from Home.
const requestedTab=new URLSearchParams(window.location.search).get('tab');
const focusedPages={
  stock:{
    title:"Today's Stock",
    subtitle:"Set and review today's available product quantities"
  },
  report:{
    title:"Daily Report",
    subtitle:"Review today's sold items, revenue and total sales"
  },
  settings:{
    title:"Settings",
    subtitle:"Update restaurant details and tax preferences"
  },
  catalog:{
    title:"Manage Products & Deals",
    subtitle:"Add, edit or remove products, deal details, prices and photos"
  }
};
if(focusedPages[requestedTab]){
  document.body.classList.add('focused-admin');
  document.getElementById('adminPageTitle').textContent=focusedPages[requestedTab].title;
  document.getElementById('adminPageSubtitle').textContent=focusedPages[requestedTab].subtitle;
  showTab(requestedTab);
}else{
  showTab('stock');
}
