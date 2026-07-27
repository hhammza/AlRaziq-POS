// ---- Shared storage helpers (used by index.html and admin.html) ----
function money(n){return "Rs. " + Math.round(Number(n)||0).toLocaleString("en-PK")}

function getStock(){return JSON.parse(localStorage.getItem('ar_stock')||'{}')}
function setStock(s){localStorage.setItem('ar_stock', JSON.stringify(s))}

function getSales(){return JSON.parse(localStorage.getItem('ar_sales')||'{}')}
function setSales(s){localStorage.setItem('ar_sales', JSON.stringify(s))}

function getSettings(){
  return Object.assign({name:"AL RAZIQ FAST FOOD",phone:"",address:"",gst:0}, JSON.parse(localStorage.getItem('ar_settings')||'{}'));
}
function setSettings(s){localStorage.setItem('ar_settings', JSON.stringify(s))}

// The bundled menu is the first-run catalog. User changes persist locally.
function getCatalog(){
  try {
    const saved=JSON.parse(localStorage.getItem('ar_catalog')||'null');
    if(Array.isArray(saved)) return saved;
  } catch(error){ console.error('Could not read catalog',error); }
  return PRODUCTS.map(p=>JSON.parse(JSON.stringify(p)));
}
function setCatalog(items){
  localStorage.setItem('ar_catalog',JSON.stringify(items));
  PRODUCTS.splice(0,PRODUCTS.length,...items);
}
function loadCatalog(){
  const items=getCatalog();
  PRODUCTS.splice(0,PRODUCTS.length,...items);
  return PRODUCTS;
}

// Keep an unfinished order across a WebView/app restart.
function getOrderDraft(){return JSON.parse(localStorage.getItem('ar_order_draft')||'null')}
function setOrderDraft(draft){localStorage.setItem('ar_order_draft', JSON.stringify(draft))}
function clearOrderDraft(){localStorage.removeItem('ar_order_draft')}

// A completed bill stays queued until the native printer confirms the job.
function getPendingBill(){return JSON.parse(localStorage.getItem('ar_pending_bill')||'null')}
function setPendingBill(bill){localStorage.setItem('ar_pending_bill', JSON.stringify(bill))}
function clearPendingBill(){localStorage.removeItem('ar_pending_bill')}

// record a sold item into today's sales log
function logSale(pid,name,qty,revenue){
  const sales=getSales();
  if(!sales[pid]) sales[pid]={name,qty:0,revenue:0};
  sales[pid].qty+=qty; sales[pid].revenue+=revenue;
  setSales(sales);
}

// deduct stock (only if product is tracked); returns true if allowed
function deductStock(pid,qty){
  const stock=getStock();
  if(stock[pid]===undefined) return true; // not tracked = unlimited
  if(stock[pid]<qty) return false;
  stock[pid]-=qty; setStock(stock);
  return true;
}

function remainingStock(pid){
  const stock=getStock();
  return stock[pid]===undefined ? null : stock[pid]; // null = unlimited
}

function canFulfillReceipt(receipt){
  const stock=getStock(), required={};
  for(const item of receipt.items) required[item.pid]=(required[item.pid]||0)+item.qty;
  return Object.entries(required).every(([pid,qty])=>stock[pid]===undefined || stock[pid]>=qty);
}
function finalizePrintedReceipt(receipt){
  if(!canFulfillReceipt(receipt)) return false;
  const stock=getStock(), sales=getSales();
  for(const item of receipt.items){
    if(stock[item.pid]!==undefined) stock[item.pid]-=item.qty;
    const displayName=item.details?`${item.name}: ${item.details}`:item.name;
    if(!sales[item.pid]) sales[item.pid]={name:displayName,qty:0,revenue:0};
    sales[item.pid].name=displayName;
    sales[item.pid].qty+=item.qty;
    sales[item.pid].revenue+=item.total;
  }
  if(receipt.delivery){
    const deliveryId='delivery-fee';
    if(!sales[deliveryId]) sales[deliveryId]={name:'Delivery Charges',qty:0,revenue:0};
    sales[deliveryId].qty+=1;
    sales[deliveryId].revenue+=Number(receipt.delivery)||0;
  }
  setStock(stock); setSales(sales);
  return true;
}

// Bridge to Sunmi built-in printer (implemented natively in Step 3).
// Falls back to browser print() for desktop testing.
function printText(text){
  const printable = String(text || '').trim();
  if(window.SunmiPrinter && window.SunmiPrinter.printPlainText){
    window.SunmiPrinter.printPlainText(printable);
  } else {
    document.getElementById('printArea').innerHTML = printable;
    setTimeout(()=>window.print(), 100);
  }
}
