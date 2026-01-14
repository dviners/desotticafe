import { db, collection, getDocs, addDoc } from './firebase-config.js';

console.log("Desotti Guest V16 - Final");

const params=new URLSearchParams(window.location.search); const tableId=params.get('table');
if(!tableId) document.body.innerHTML="<div style='color:white;text-align:center;padding:50px;'><h2>QR Okutunuz</h2></div>";
else document.getElementById('table-display').innerText=tableId;

let products=[], cart=[], selectedProduct=null;

window.guest={
    init:async()=>{
        const [cSnap,pSnap]=await Promise.all([getDocs(collection(db,"categories")),getDocs(collection(db,"products"))]);
        
        const cl=document.getElementById('grid-categories');
        if(cl) {
            cl.innerHTML=`<div class="cat-item active" onclick="guest.filter('all',this)"><i class="fas fa-th"></i><span>Tümü</span></div>`;
            cSnap.forEach(d=>{ const c=d.data(); cl.innerHTML+=`<div class="cat-item" onclick="guest.filter('${d.id}',this)"><i class="${c.icon||'fas fa-utensils'}"></i><span>${c.name}</span></div>`; });
        }
        
        pSnap.forEach(d=>products.push({id:d.id,...d.data()}));
        if(products.length===0) document.getElementById('list-products').innerHTML="<div style='text-align:center;padding:20px;color:#666'>Ürün yok</div>";
        else guest.render(products);
    },
    render:(l)=>{
        const d=document.getElementById('list-products'); d.innerHTML="";
        l.forEach(p=>{
            d.innerHTML+=`<div class="prod-card" onclick="guest.openProduct('${p.id}')"><img src="${p.image}" class="prod-img" onerror="this.src='https://via.placeholder.com/50'"><div class="prod-info"><div class="prod-name">${p.name}</div><div class="prod-cat">${p.categoryName||''}</div></div><div class="prod-price">${p.price} ₺</div><div class="btn-add"><i class="fas fa-plus"></i></div></div>`;
        });
    },
    filter:(cid,el)=>{ document.querySelectorAll('.cat-item').forEach(e=>e.classList.remove('active')); el.classList.add('active'); guest.render(cid==='all'?products:products.filter(p=>p.categoryId===cid)); },
    
    openProduct:(pid)=>{
        selectedProduct = products.find(p=>p.id===pid);
        document.getElementById('pm-img').src=selectedProduct.image||'https://via.placeholder.com/300';
        document.getElementById('pm-title').innerText=selectedProduct.name;
        document.getElementById('pm-desc').innerHTML=selectedProduct.description||"Açıklama yok.";
        document.getElementById('pm-price').innerText=selectedProduct.price+" ₺";
        document.getElementById('modal-product').style.display='flex';
        document.getElementById('modal-product').querySelector('.modal-bottom').style.display='flex';
    },
    closeProduct:()=>{ document.getElementById('modal-product').style.display='none'; },
    addToCartFromModal:()=>{ cart.push({...selectedProduct, cartId:Date.now()+Math.random()}); guest.updateCart(); guest.closeProduct(); },
    
    updateCart:()=>{
        const t=cart.reduce((a,b)=>a+Number(b.price),0);
        if(cart.length){ document.getElementById('float-cart-btn').style.display='flex'; document.getElementById('float-total').innerText=t+" ₺"; } else document.getElementById('float-cart-btn').style.display='none';
        const d=document.getElementById('list-cart'); d.innerHTML="";
        cart.forEach(i=>{ d.innerHTML+=`<div class="list-item"><div><strong>${i.name}</strong><br><small style="color:var(--gold)">${i.price} ₺</small></div><button class="btn-del" onclick="guest.remove(${i.cartId})"><i class="fas fa-trash"></i></button></div>`; });
        document.getElementById('cart-total-display').innerText=t+" ₺";
    },
    remove:(cid)=>{ cart=cart.filter(c=>c.cartId!==cid); guest.updateCart(); if(cart.length===0) guest.nav('menu'); },
    
    nav:(v)=>{
        document.querySelectorAll('[id^="page-"]').forEach(e=>e.classList.add('hidden')); document.getElementById('page-'+v).classList.remove('hidden');
        document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active')); document.getElementById('nav-'+v).classList.add('active');
        if(v==='menu') guest.updateCart(); else document.getElementById('float-cart-btn').style.display='none';
    },
    
    openCall:()=>{ document.getElementById('modal-call').style.display='flex'; },
    closeCall:()=>{ document.getElementById('modal-call').style.display='none'; },
    confirmCall:async()=>{
        if(!tableId) return;
        await addDoc(collection(db,"notifications"),{type:"call",tableId,status:"pending",createdAt:new Date()});
        guest.closeCall(); alert("Çağrı Gönderildi!");
    },
    sendOrder:async()=>{
        if(!cart.length)return;
        await addDoc(collection(db,"orders"),{tableId,items:cart,total:cart.reduce((a,b)=>a+Number(b.price),0),status:"onay_bekliyor",waiter:"Müşteri",createdAt:new Date()});
        alert("Sipariş Alındı!"); cart=[]; guest.updateCart(); guest.nav('menu');
    }
};
window.guest.init();