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

// Bridge to Sunmi built-in printer (implemented natively in Step 3).
// Falls back to browser print() for desktop testing.
function printText(html){
  if(window.SunmiPrinter && window.SunmiPrinter.printPlainText){
    const tmp=document.createElement('div');
    tmp.innerHTML=html;
    window.SunmiPrinter.printPlainText(tmp.innerText);
  } else {
    document.getElementById('printArea').innerHTML = html;
    setTimeout(()=>window.print(), 100);
  }
}
