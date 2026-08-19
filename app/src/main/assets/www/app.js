const categories = ["All", ...new Set(PRODUCTS.map(p=>p.category))];
const CATEGORY_IMAGES = {
 "Pizzas":"images/pizzas.jpg",
 "Burgers":"images/burgers.png",
 "Shawarmas":"images/shawarmas.png",
 "Paratha Rolls":"images/paratha-rolls.jpg",
 "Sandwiches":"images/sandwiches.jpg",
 "Wings & Nuggets":"images/wings.jpg",
 "Fries & Sides":"images/fries.jpg",
 "Cold Drinks":"images/cold-drinks.jpg",
 "Deals":"images/deals.jpg"
};
let activeCategory = "All";
let cart = [];
let selectedPizza = null;
let orderNumber = makeOrderNo();
let currentReceipt = null;
let printWasRequested = false;

function makeOrderNo(){return "AR-" + new Date().toISOString().slice(2,10).replaceAll("-","") + "-" + String(Math.floor(Math.random()*900)+100)}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]))}

function cartQtyForProduct(pid){
  return cart.filter(i=>i.pid===pid).reduce((s,i)=>s+i.qty,0);
}

function renderCategories(){
 const el=document.getElementById("categories");
 el.innerHTML=categories.map(c=>`<button class="cat ${c==="All"?'cat-all':''} ${c===activeCategory?'active':''}" onclick='setCategory(${JSON.stringify(c)})'>
   ${CATEGORY_IMAGES[c]?`<img class="cat-image" src="${CATEGORY_IMAGES[c]}" alt="" loading="lazy">`:''}
   <span class="cat-name">${escapeHtml(c)}</span>
 </button>`).join("");
}
function setCategory(c){
 activeCategory=c;
 document.getElementById("sectionTitle").textContent=c==="All"?"All Products":c;
 renderCategories();renderProducts();toggleSidebar(false);
}
function renderProducts(){
 const q=document.getElementById("search").value.trim().toLowerCase();
 const list=PRODUCTS
   .filter(p=>(activeCategory==="All"||p.category===activeCategory)&&(!q||p.name.toLowerCase().includes(q)||(p.description||"").toLowerCase().includes(q)))
   // Custom products used to be appended after the full built-in menu, making
   // them appear missing in All Products. Keep newest user-added items visible.
   .sort((a,b)=>{
     const addedOrder=p=>Number(p.createdAt)||(String(p.id).startsWith("custom-")?1:0);
     return addedOrder(b)-addedOrder(a);
   });
 document.getElementById("productGrid").innerHTML=list.length?list.map(p=>{
   const price=p.sizes?("From "+money(Math.min(...Object.values(p.sizes)))):money(p.price);
   const rem=remainingStock(p.id);
   const left=rem===null?null:Math.max(0,rem-cartQtyForProduct(p.id));
   const soldOut=rem!==null&&left<=0;
   const badge=rem!==null?`<div class="stock-badge ${soldOut?'out':''}">${soldOut?'Sold Out':left+' left'}</div>`:'';
   const click=soldOut?'':` onclick='selectProduct(${JSON.stringify(p.id)})'`;
   return `<article class="card ${p.category==="Deals"?"deal-card":""}"${click}>
      <div class="food-image"><img src="${p.image||CATEGORY_IMAGES[p.category]}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async"></div>
      <div class="card-body"><h3>${escapeHtml(p.name)}</h3><div class="desc ${p.category==="Deals"?"deal-details":""}">${escapeHtml(p.description||p.category)}</div>${badge}<div class="price">${price}</div></div>
   </article>`;
 }).join(""):`<div class="empty">No products found.</div>`;
}function selectProduct(id){
 const p=PRODUCTS.find(x=>x.id===id);
 if(p.sizes){
   selectedPizza=p;
   document.getElementById("sizeTitle").textContent=p.name+" — choose size";
   document.getElementById("sizeOptions").innerHTML=Object.entries(p.sizes).map(([s,price])=>`<button class="size-option" onclick='addPizza(${JSON.stringify(s)},${price})'><span>${s}</span><strong>${money(price)}</strong></button>`).join("");
   document.getElementById("sizeModal").classList.add("show");
 } else addToCart({
   key:p.id,
   pid:p.id,
   name:p.name,
   price:p.price,
   details:p.category==="Deals"?p.description:""
 });
}
function addPizza(size,price){addToCart({key:selectedPizza.id+"-"+size,pid:selectedPizza.id,name:selectedPizza.name+" ("+size+")",price});closeSizeModal()}
function closeSizeModal(){document.getElementById("sizeModal").classList.remove("show")}
function addToCart(item){
 if(currentReceipt){toast("Finish or cancel the pending bill first");return}
 const rem=remainingStock(item.pid);
 if(rem!==null && cartQtyForProduct(item.pid)>=rem){toast("Sold out for today");return}
 const found=cart.find(x=>x.key===item.key); if(found) found.qty++; else cart.push({...item,qty:1});
 saveOrderDraft();renderCart();renderProducts();toast(item.name+" added");
}
function changeQty(key,delta){
 if(currentReceipt){toast("Finish or cancel the pending bill first");return}
 const x=cart.find(i=>i.key===key);if(!x)return;
 if(delta>0){
   const rem=remainingStock(x.pid);
   if(rem!==null && cartQtyForProduct(x.pid)>=rem){toast("Sold out for today");return}
 }
 x.qty+=delta;if(x.qty<=0)cart=cart.filter(i=>i.key!==key);saveOrderDraft();renderCart();renderProducts();
}
function removeItem(key){if(currentReceipt){toast("Finish or cancel the pending bill first");return}cart=cart.filter(i=>i.key!==key);saveOrderDraft();renderCart();renderProducts()}
function calc(){
 const subtotal=cart.reduce((s,i)=>s+i.price*i.qty,0);
 const taxRate=Math.max(0,Number(document.getElementById("tax").value)||0);
 const discount=Math.max(0,Number(document.getElementById("discount").value)||0);
 const deliveryFee=document.getElementById("delivery").checked?50:0;
 const tax=subtotal*taxRate/100;
 const total=Math.max(0,subtotal+tax+deliveryFee-discount);
 return{subtotal,tax,discount,deliveryFee,total,taxRate}
}function renderCart(){
 document.getElementById("orderNo").textContent="Order "+orderNumber;
 const el=document.getElementById("cartItems");
 el.innerHTML=cart.length?cart.map(i=>`<div class="item"><div class="item-top"><div><div class="item-name">${escapeHtml(i.name)}</div>${i.details?`<div class="item-details">${escapeHtml(i.details)}</div>`:''}<div class="item-sub">${money(i.price)} each</div></div><div class="item-price">${money(i.price*i.qty)}</div></div><div class="qty"><button onclick='changeQty(${JSON.stringify(i.key)},-1)'>−</button><strong>${i.qty}</strong><button onclick='changeQty(${JSON.stringify(i.key)},1)'>+</button><button class="remove" onclick='removeItem(${JSON.stringify(i.key)})'>Remove</button></div></div>`).join(""):`<div class="empty"><div style="font-size:35px">🧾</div><p>No items added yet.</p><small>Select products from the menu.</small></div>`;
 const c=calc();
 document.getElementById("subtotal").textContent=money(c.subtotal);
 document.getElementById("taxAmount").textContent=money(c.tax);
 document.getElementById("discountAmount").textContent="- "+money(c.discount);
 document.getElementById("deliveryAmount").textContent=money(c.deliveryFee);
 document.getElementById("grandTotal").textContent=money(c.total);
 document.getElementById("mobileCount").textContent=cart.reduce((s,i)=>s+i.qty,0);
 document.getElementById("mobileTotal").textContent=money(c.total);
}function toggleCart(open){document.getElementById("cartPanel").classList.toggle("open",open)}
function toggleSidebar(open){document.getElementById("sidebar").classList.toggle("open",open)}
function renderHomeSummary(){
 const total=Object.values(getSales()).reduce((sum,row)=>sum+(Number(row.revenue)||0),0);
 document.getElementById("homeTodayTotal").textContent="Current total: "+money(total)+" · View daily report";
}
function enterPos(){document.getElementById("homeScreen").classList.add("hidden")}
function returnToOrderingSystem(){
 enterPos();
 toggleCart(false);
 document.getElementById("search").value="";
 setCategory("All");
}
function handleAndroidBack(){
 const receiptModal=document.getElementById("receiptModal");
 if(receiptModal.classList.contains("show")){
  // Before printing, returning to the menu keeps the editable order. After a
  // print request, the bill remains pending and is available through Retry Print.
  if(!printWasRequested){currentReceipt=null;setDoneEnabled(false)}
  receiptModal.classList.remove("show");
  return "handled";
 }
 const sizeModal=document.getElementById("sizeModal");
 if(sizeModal.classList.contains("show")){closeSizeModal();return "handled"}
 if(!document.getElementById("homeScreen").classList.contains("hidden")) return "handled";
 if(document.getElementById("cartPanel").classList.contains("open")){
  toggleCart(false);
  return "handled";
 }
 openHomeScreen();
 return "handled";
}
function openHomeScreen(){
 toggleCart(false);
 renderHomeSummary();
 document.getElementById("homeScreen").classList.remove("hidden");
}

function clearOrder(){
 if(currentReceipt){toast("Finish or cancel the pending bill first");return}
 cart=[]; orderNumber=makeOrderNo();
 document.getElementById("tax").value=0;
 document.getElementById("discount").value=0;
 document.getElementById("delivery").checked=false;
 document.getElementById("customerContact").value="";
 clearOrderDraft();renderCart();renderProducts();
 toast("Order cleared");
}function buildReceiptData(){
 const c=calc(), now=new Date(), st=getSettings();
 return {restaurantName:st.name,address:st.address,phone:st.phone,orderNumber,date:now.toLocaleString(),
  orderType:c.deliveryFee?"Delivery":"Dine In",payment:document.getElementById("payment").value,customerContact:document.getElementById("customerContact").value.trim(),
  subtotal:c.subtotal,tax:c.tax,taxRate:c.taxRate,discount:c.discount,delivery:c.deliveryFee,total:c.total,
  items:cart.map(i=>({pid:i.pid,name:i.name,details:i.details||"",qty:i.qty,price:i.price,total:i.qty*i.price}))};
}function buildReceiptHtml(r){
 const rows=r.items.map(i=>`<tr><td>${escapeHtml(i.name)}${i.details?`<br><small>${escapeHtml(i.details)}</small>`:''}<br>${i.qty} × ${money(i.price)}</td><td>${money(i.total)}</td></tr>`).join("");
 return `<h2>${escapeHtml(r.restaurantName)}</h2>
  ${r.address?`<div class="center">${escapeHtml(r.address)}</div>`:''}${r.phone?`<div class="center">${escapeHtml(r.phone)}</div>`:''}
  <div class="dash"></div><div>Bill: ${escapeHtml(r.orderNumber)}</div><div>Date: ${escapeHtml(r.date)}</div>
  <div>Type: ${escapeHtml(r.orderType)}</div><div>Payment: ${escapeHtml(r.payment)}</div>${r.customerContact?`<div>Customer: ${escapeHtml(r.customerContact)}</div>`:''}<div class="dash"></div>
  <table>${rows}</table><div class="dash"></div><table>
   <tr><td>Subtotal</td><td>${money(r.subtotal)}</td></tr><tr><td>Tax (${r.taxRate}%)</td><td>${money(r.tax)}</td></tr>
   <tr><td>Discount</td><td>-${money(r.discount)}</td></tr>${r.delivery?`<tr><td>Delivery</td><td>${money(r.delivery)}</td></tr>`:''}<tr style="font-size:14px;font-weight:bold"><td>TOTAL</td><td>${money(r.total)}</td></tr>
  </table><div class="dash"></div><div class="center">Thank you — visit again!</div>`;
}function generateBill(){
 if(currentReceipt){openPendingBill();return}
 if(!cart.length){toast("Please add at least one item");return}
 currentReceipt=buildReceiptData();
 if(!canFulfillReceipt(currentReceipt)){currentReceipt=null;toast("An item no longer has enough stock");return}
 printWasRequested=false; setDoneEnabled(false);
 document.getElementById("receiptPreview").innerHTML=buildReceiptHtml(currentReceipt);
 document.getElementById("receiptModal").classList.add("show");
 setPrintStatus("Review the bill, then press Print Bill.","");
}function doneReceipt(){
 if(!printWasRequested){toast("Press Print Bill before completing this receipt.");return}
 releasePrinter();
 if(currentReceipt&&completePrintedBill()){
  document.getElementById("receiptModal").classList.remove("show");
  returnToOrderingSystem();
  toast("Receipt completed.");
 }
}
function setDoneEnabled(enabled){document.getElementById("doneBtn").disabled=!enabled}
function releasePrinter(){
 if(window.SunmiPrinter&&window.SunmiPrinter.done){
  const status=window.SunmiPrinter.done();
  console.log("SUNMI manual completion; printer status:",status);
  return status;
 }
 return "unavailable";
}
function openPendingBill(){
 currentReceipt=getPendingBill();
 if(!currentReceipt){updatePendingBillNotice();return}
 printWasRequested=true; setDoneEnabled(true);
 document.getElementById("receiptPreview").innerHTML=buildReceiptHtml(currentReceipt);
 document.getElementById("receiptModal").classList.add("show");
 setPrintStatus("This bill is pending. Retry printing or press Done only after it prints.","error");
}function cancelPendingBill(){
 if(!currentReceipt || !confirm("Cancel this unprinted bill? No stock or sales will be changed."))return;
 clearPendingBill(); currentReceipt=null; cart=[]; orderNumber=makeOrderNo();
 document.getElementById("tax").value=0; document.getElementById("discount").value=0; document.getElementById("delivery").checked=false; document.getElementById("customerContact").value="";
 releasePrinter(); clearOrderDraft(); updatePendingBillNotice(); document.getElementById("receiptModal").classList.remove("show"); renderCart(); renderProducts();
 toast("Unprinted bill cancelled");
}
function updatePendingBillNotice(){document.getElementById("pendingBillNotice").hidden=!getPendingBill()}
function saveOrderDraft(){
 setOrderDraft({cart,orderNumber,tax:document.getElementById("tax").value,discount:document.getElementById("discount").value,
  payment:document.getElementById("payment").value,delivery:document.getElementById("delivery").checked,customerContact:document.getElementById("customerContact").value});
}function completePrintedBill(){
 if(!currentReceipt || !finalizePrintedReceipt(currentReceipt)){
  setPrintStatus("Stock changed before this bill printed. Review stock, then retry.","error");return false;
 }
 clearPendingBill(); currentReceipt=null; printWasRequested=false; setDoneEnabled(false); cart=[]; orderNumber=makeOrderNo();
 document.getElementById("tax").value=0; document.getElementById("discount").value=0; document.getElementById("delivery").checked=false; document.getElementById("customerContact").value="";
 clearOrderDraft(); updatePendingBillNotice(); renderCart(); renderProducts();
 return true;
}function setPrintStatus(message,kind){
 const el=document.getElementById("printStatus"),btn=document.getElementById("printBtn");
 el.textContent=message;el.className="print-status "+(kind||"");
 btn.disabled=kind==="printing";
 btn.textContent=kind==="printing"?"Printing...":kind===""?"Print Bill":"Retry Print";
}
function printReceipt(){
 if(!currentReceipt)return;
 if(!printWasRequested){
  printWasRequested=true; setPendingBill(currentReceipt); saveOrderDraft(); updatePendingBillNotice(); setDoneEnabled(true);
 }
 if(window.SunmiPrinter&&window.SunmiPrinter.print){setPrintStatus("Sending bill to SUNMI printer...","printing");window.SunmiPrinter.print(JSON.stringify(currentReceipt))}
 else {document.getElementById('printArea').innerHTML=buildReceiptHtml(currentReceipt);window.print();setPrintStatus("Print sent. Press Done after the slip prints.","success")}
}window.addEventListener("sunmi-print-result",event=>{
 const result=event.detail||{};
 if(result.success) setPrintStatus((result.message||"Bill printed successfully.")+" Press Done to complete the sale.","success");
 else setPrintStatus(result.message||"Print failed. Check paper and retry.","error");
});
function toast(msg){
 const t=document.getElementById("toast");t.textContent=msg;t.style.display="block";
 clearTimeout(window._toast);window._toast=setTimeout(()=>t.style.display="none",1500)
}
const draft=getOrderDraft();
if(draft){
 cart=Array.isArray(draft.cart)?draft.cart:[]; orderNumber=draft.orderNumber||orderNumber;
 document.getElementById("tax").value=draft.tax||0; document.getElementById("discount").value=draft.discount||0;
 document.getElementById("payment").value=draft.payment||"Cash"; document.getElementById("delivery").checked=!!draft.delivery; document.getElementById("customerContact").value=draft.customerContact||"";
}
currentReceipt=getPendingBill();
renderHomeSummary();
renderCategories();renderProducts();renderCart();updatePendingBillNotice();
