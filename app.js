const categories = ["All", ...new Set(PRODUCTS.map(p=>p.category))];
let activeCategory = "All";
let cart = [];
let selectedPizza = null;
let orderNumber = makeOrderNo();

function makeOrderNo(){return "AR-" + new Date().toISOString().slice(2,10).replaceAll("-","") + "-" + String(Math.floor(Math.random()*900)+100)}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]))}

function cartQtyForProduct(pid){
  return cart.filter(i=>i.pid===pid).reduce((s,i)=>s+i.qty,0);
}

function renderCategories(){
 const el=document.getElementById("categories");
 el.innerHTML=categories.map(c=>`<button class="cat ${c===activeCategory?'active':''}" onclick='setCategory(${JSON.stringify(c)})'><span class="cat-icon">${CATEGORY_EMOJI[c]||"🍽️"}</span><span class="label">${escapeHtml(c)}</span></button>`).join("");
}
function setCategory(c){
 activeCategory=c;
 document.getElementById("sectionTitle").textContent=c==="All"?"All Products":c;
 renderCategories();renderProducts();toggleSidebar(false);
}
function renderProducts(){
 const q=document.getElementById("search").value.trim().toLowerCase();
 const list=PRODUCTS.filter(p=>(activeCategory==="All"||p.category===activeCategory)&&(!q||p.name.toLowerCase().includes(q)||(p.description||"").toLowerCase().includes(q)));
 document.getElementById("productGrid").innerHTML=list.length?list.map(p=>{
   const price=p.sizes?("From "+money(Math.min(...Object.values(p.sizes)))):money(p.price);
   const rem=remainingStock(p.id);
   const left = rem===null ? null : Math.max(0, rem - cartQtyForProduct(p.id));
   const soldOut = rem!==null && left<=0;
   const badge = rem!==null ? `<div class="stock-badge ${soldOut?'out':''}">${soldOut?'Sold Out':left+' left'}</div>` : '';
   return `<article class="card">
      <div class="food-image"><span>${p.emoji||"🍽️"}</span></div>
      <div class="card-body">
        <h3>${escapeHtml(p.name)}</h3>
        <div class="desc">${escapeHtml(p.description||p.category)}</div>
        ${badge}
        <div class="price">${price}</div>
        <button class="add" ${soldOut?'disabled':''} onclick='selectProduct(${JSON.stringify(p.id)})'>${soldOut?'Sold Out':'+ Add to order'}</button>
      </div>
   </article>`;
 }).join(""):`<div class="empty">No products found.</div>`;
}
function selectProduct(id){
 const p=PRODUCTS.find(x=>x.id===id);
 if(p.sizes){
   selectedPizza=p;
   document.getElementById("sizeTitle").textContent=p.name+" — choose size";
   document.getElementById("sizeOptions").innerHTML=Object.entries(p.sizes).map(([s,price])=>`<button class="size-option" onclick='addPizza(${JSON.stringify(s)},${price})'><span>${s}</span><strong>${money(price)}</strong></button>`).join("");
   document.getElementById("sizeModal").classList.add("show");
 } else addToCart({key:p.id,pid:p.id,name:p.name,price:p.price});
}
function addPizza(size,price){addToCart({key:selectedPizza.id+"-"+size,pid:selectedPizza.id,name:selectedPizza.name+" ("+size+")",price});closeSizeModal()}
function closeSizeModal(){document.getElementById("sizeModal").classList.remove("show")}
function addToCart(item){
 const rem=remainingStock(item.pid);
 if(rem!==null && cartQtyForProduct(item.pid)>=rem){toast("Sold out for today");return}
 const found=cart.find(x=>x.key===item.key); if(found) found.qty++; else cart.push({...item,qty:1});
 renderCart();renderProducts();toast(item.name+" added");
}
function changeQty(key,delta){
 const x=cart.find(i=>i.key===key);if(!x)return;
 if(delta>0){
   const rem=remainingStock(x.pid);
   if(rem!==null && cartQtyForProduct(x.pid)>=rem){toast("Sold out for today");return}
 }
 x.qty+=delta;if(x.qty<=0)cart=cart.filter(i=>i.key!==key);renderCart();renderProducts();
}
function removeItem(key){cart=cart.filter(i=>i.key!==key);renderCart();renderProducts()}
function calc(){
 const subtotal=cart.reduce((s,i)=>s+i.price*i.qty,0);
 const taxRate=Math.max(0,Number(document.getElementById("tax").value)||0);
 const discount=Math.max(0,Number(document.getElementById("discount").value)||0);
 const tax=subtotal*taxRate/100;
 const total=Math.max(0,subtotal+tax-discount);
 return{subtotal,tax,discount,total,taxRate}
}
function renderCart(){
 document.getElementById("orderNo").textContent="Order "+orderNumber;
 const el=document.getElementById("cartItems");
 el.innerHTML=cart.length?cart.map(i=>`<div class="item"><div class="item-top"><div><div class="item-name">${escapeHtml(i.name)}</div><div class="item-sub">${money(i.price)} each</div></div><div class="item-price">${money(i.price*i.qty)}</div></div><div class="qty"><button onclick='changeQty(${JSON.stringify(i.key)},-1)'>−</button><strong>${i.qty}</strong><button onclick='changeQty(${JSON.stringify(i.key)},1)'>+</button><button class="remove" onclick='removeItem(${JSON.stringify(i.key)})'>Remove</button></div></div>`).join(""):`<div class="empty"><div style="font-size:35px">🧾</div><p>No items added yet.</p><small>Select products from the menu.</small></div>`;
 const c=calc();
 document.getElementById("subtotal").textContent=money(c.subtotal);
 document.getElementById("taxAmount").textContent=money(c.tax);
 document.getElementById("discountAmount").textContent="- "+money(c.discount);
 document.getElementById("grandTotal").textContent=money(c.total);
 document.getElementById("mobileCount").textContent=cart.reduce((s,i)=>s+i.qty,0);
 document.getElementById("mobileTotal").textContent=money(c.total);
}
function toggleCart(open){document.getElementById("cartPanel").classList.toggle("open",open)}
function toggleSidebar(open){document.getElementById("sidebar").classList.toggle("open",open)}

function clearOrder(){
 cart=[];
 orderNumber=makeOrderNo();
 document.getElementById("tax").value=0;
 document.getElementById("discount").value=0;
 renderCart();renderProducts();
 toast("Order cleared");
}

function buildReceiptData(){
 const c=calc(), now=new Date(), st=getSettings();
 return {restaurantName:st.name,address:st.address,phone:st.phone,orderNumber,date:now.toLocaleString(),
  orderType:document.getElementById("orderType").value,payment:document.getElementById("payment").value,
  subtotal:c.subtotal,tax:c.tax,taxRate:c.taxRate,discount:c.discount,total:c.total,
  items:cart.map(i=>({name:i.name,qty:i.qty,price:i.price,total:i.qty*i.price}))};
}
function buildReceiptHtml(r){
 const rows=r.items.map(i=>`<tr><td>${escapeHtml(i.name)}<br>${i.qty} × ${money(i.price)}</td><td>${money(i.total)}</td></tr>`).join("");
 return `<h2>${escapeHtml(r.restaurantName)}</h2>
  ${r.address?`<div class="center">${escapeHtml(r.address)}</div>`:''}${r.phone?`<div class="center">${escapeHtml(r.phone)}</div>`:''}
  <div class="dash"></div><div>Bill: ${escapeHtml(r.orderNumber)}</div><div>Date: ${escapeHtml(r.date)}</div>
  <div>Type: ${escapeHtml(r.orderType)}</div><div>Payment: ${escapeHtml(r.payment)}</div><div class="dash"></div>
  <table>${rows}</table><div class="dash"></div><table>
   <tr><td>Subtotal</td><td>${money(r.subtotal)}</td></tr><tr><td>Tax (${r.taxRate}%)</td><td>${money(r.tax)}</td></tr>
   <tr><td>Discount</td><td>-${money(r.discount)}</td></tr><tr style="font-size:14px;font-weight:bold"><td>TOTAL</td><td>${money(r.total)}</td></tr>
  </table><div class="dash"></div><div class="center">Thank you — visit again!</div>`;
}
let billFinalized=false, currentReceipt=null;
function generateBill(){
 if(!cart.length){toast("Please add at least one item");return}
 // Finalize exactly once. Printing only retries the saved receipt; it never touches stock or sales.
 for(const i of cart){if(!deductStock(i.pid,i.qty)){toast(i.name+" ran out of stock");return}logSale(i.pid,i.name,i.qty,i.price*i.qty)}
 billFinalized=true;currentReceipt=buildReceiptData();setPendingBill(currentReceipt);
 document.getElementById("receiptPreview").innerHTML=buildReceiptHtml(currentReceipt);
 document.getElementById("receiptModal").classList.add("show");printReceipt();
}
function closeReceipt(){
 document.getElementById("receiptModal").classList.remove("show");
 if(billFinalized){cart=[];orderNumber=makeOrderNo();billFinalized=false;renderCart();renderProducts()}
}
function setPrintStatus(message,kind){
 const el=document.getElementById("printStatus"),btn=document.getElementById("printBtn");
 el.textContent=message;el.className="print-status "+(kind||"");btn.disabled=kind==="printing";btn.textContent=kind==="printing"?"Printing...":"Retry Print";
}
function printReceipt(){
 if(!currentReceipt)return;
 if(window.SunmiPrinter&&window.SunmiPrinter.print){setPrintStatus("Sending bill to SUNMI printer...","printing");window.SunmiPrinter.print(JSON.stringify(currentReceipt))}
 else {document.getElementById('printArea').innerHTML=buildReceiptHtml(currentReceipt);window.print();clearPendingBill();setPrintStatus("Sent to browser printer.","success")}
}
window.addEventListener("sunmi-print-result",event=>{
 const result=event.detail||{};
 if(result.success){clearPendingBill();setPrintStatus(result.message||"Bill printed successfully.","success")}
 else setPrintStatus(result.message||"Print failed. Check paper and retry.","error");
});
function toast(msg){
 const t=document.getElementById("toast");t.textContent=msg;t.style.display="block";
 clearTimeout(window._toast);window._toast=setTimeout(()=>t.style.display="none",1500)
}
renderCategories();renderProducts();renderCart();
const pendingBill=getPendingBill();
if(pendingBill){
 currentReceipt=pendingBill;
 document.getElementById("receiptPreview").innerHTML=buildReceiptHtml(currentReceipt);
 document.getElementById("receiptModal").classList.add("show");
 setPrintStatus("Previous bill has not printed. Check paper and retry.","error");
}
