import { db, collection, getDocs, onSnapshot, addDoc, doc, deleteDoc, updateDoc, query, where, orderBy, limit, getDoc } from './firebase-config.js';

console.log("Desotti Waiter V55 - Final Logic");

const userStr = localStorage.getItem('desotti_user');
if (!userStr) window.location.href = 'index.html';
const currentUser = JSON.parse(userStr);

let products = [], cart = [], currentTable = null;
let breakInterval = null, breakSeconds = 0;
let isOffline = false;
let myActiveTables = new Set();

window.customer = {
    init: async () => {
        document.getElementById('user-name').innerText = currentUser.name.split(' ')[0];
        try {
            const [cSnap, pSnap] = await Promise.all([getDocs(collection(db,"categories")), getDocs(collection(db,"products"))]);
            
            const cList = document.getElementById('grid-categories');
            if(cList) {
                cList.innerHTML = `<div class="cat-item active" onclick="customer.filter('all',this)"><i class="fas fa-th"></i><span>Tümü</span></div>`;
                cSnap.forEach(d => { const c=d.data(); cList.innerHTML+=`<div class="cat-item" onclick="customer.filter('${d.id}',this)"><i class="${c.icon||'fas fa-utensils'}"></i><span>${c.name}</span></div>`; });
            }
            
            pSnap.forEach(d => products.push({id:d.id, ...d.data()}));
            if(products.length>0) customer.renderProducts(products); else document.getElementById('list-products').innerHTML="<div class='text-center' style='padding:20px;color:#666'>Ürün yok</div>";

            customer.renderTables();
            customer.listenPool();
            customer.listenMyTasks();
            customer.nav('tasks'); 
            customer.loadStats(); 
        } catch(e) { console.error(e); }
    },

    // --- 1. HAVUZDAN İŞ ALMA (DÜZELTME: SEPETE EKLE) ---
    takeTask: async (t, id) => {
        if(isOffline) return alert("Paydos modundasınız!");
        
        if(t === 'order') {
            const snap = await getDoc(doc(db,"orders",id));
            if(snap.exists()) {
                const d = snap.data();
                customer.selectTable(d.tableId); 
                cart = []; 
                // Ürünleri sepete aktar
                if(d.items) d.items.forEach(i => cart.push({...i, cartId:Date.now()+Math.random()}));
                
                await deleteDoc(doc(db,"orders",id)); // Havuzdan sil
                customer.updateCartUI(); 
                customer.nav('cart');
                alert("Sipariş düzenleme moduna alındı. Sepeti kontrol edip onaylayın.");
            }
        } else {
            await updateDoc(doc(db,"notifications",id), { status:"accepted", acceptedBy:currentUser.name });
            customer.nav('tasks');
            alert("Çağrı alındı! Masaya yönelin.");
        }
    },

    // --- 2. SİPARİŞİ ONAYLA (GÖREVE EKLE & YAZDIR) ---
    confirmOrder: async () => {
        if(!cart.length) return;
        const data = { 
            tableId: currentTable, 
            items: cart, 
            total: cart.reduce((a,b)=>a+Number(b.price),0), 
            status: "hazirlaniyor", 
            waiter: currentUser.name, 
            printed: false, // Yazıcı tetikleyicisi
            createdAt: new Date() 
        };
        await addDoc(collection(db,"orders"), data);
        alert("Sipariş Onaylandı ve Görev Listenize Eklendi."); 
        
        cart=[]; 
        customer.updateCartUI(); 
        customer.nav('tasks');
    },

    // --- 3. LİSTELEYİCİLER (RENKLİ & İKONLU) ---
    listenMyTasks: () => {
        const d = document.getElementById('list-my-tasks');
        
        // Siparişler
        onSnapshot(query(collection(db,"orders"), where("waiter","==",currentUser.name), where("status","==","hazirlaniyor")), s => {
            d.querySelectorAll('.my-order').forEach(e => e.remove());
            s.forEach(doc => {
                const dt = doc.data();
                myActiveTables.add(dt.tableId);
                // Yazıcı Durumu
                const pStatus = dt.printed ? '<i class="fas fa-check-circle" style="color:var(--success)"></i>' : '<i class="fas fa-print fa-spin" style="color:orange"></i>';
                
                d.insertAdjacentHTML('afterbegin', `
                <div class="task-card my-order" id="task-${doc.id}">
                    <div class="task-header">
                        <div class="task-title"><i class="fas fa-utensils"></i> ${dt.tableId}</div>
                        <div>${pStatus}</div>
                    </div>
                    <div class="task-body">${dt.items.map(i=>i.name).join(', ')}</div>
                    <div class="task-footer">
                        <button class="full-btn btn-success" onclick="customer.completeTask('order','${doc.id}','${dt.tableId}')">
                            <i class="fas fa-check"></i> TESLİM ET
                        </button>
                    </div>
                </div>`);
            });
            customer.checkEmpty();
        });

        // Çağrılar
        onSnapshot(query(collection(db,"notifications"), where("acceptedBy","==",currentUser.name), where("status","==","accepted")), s => {
            d.querySelectorAll('.my-call').forEach(e => e.remove());
            s.forEach(doc => {
                const dt = doc.data();
                myActiveTables.add(dt.tableId);
                d.insertAdjacentHTML('afterbegin', `
                <div class="task-card my-call" id="task-${doc.id}">
                    <div class="task-header">
                        <div class="task-title" style="color:var(--info);"><i class="fas fa-bell"></i> ${dt.tableId}</div>
                        <small>ÇAĞRI</small>
                    </div>
                    <div class="task-body">Müşteri masada sizi bekliyor.</div>
                    <div class="task-footer">
                        <button class="full-btn btn-info" onclick="customer.completeTask('call','${doc.id}','${dt.tableId}')">
                            <i class="fas fa-check-double"></i> TAMAMLA
                        </button>
                    </div>
                </div>`);
            });
            customer.checkEmpty();
        });
    },

    listenPool: () => {
        onSnapshot(query(collection(db,"orders"), where("status","==","onay_bekliyor")), s=>{
            const d=document.getElementById('list-pool'); d.querySelectorAll('.order-pool').forEach(e=>e.remove());
            let isNew=false; s.docChanges().forEach(c=>{if(c.type==='added')isNew=true;});
            s.forEach(o=>{ 
                const dt=o.data(); 
                d.insertAdjacentHTML('afterbegin', `
                <div class="task-card order-pool">
                    <div class="task-header"><div class="task-title" style="color:var(--gold)"><i class="fas fa-receipt"></i> ${dt.tableId}</div><small>YENİ SİPARİŞ</small></div>
                    <div class="task-body">${dt.items.map(i=>i.name).join(', ')}</div>
                    <div class="task-footer"><button class="full-btn btn-gold" onclick="customer.takeTask('order','${o.id}')"><i class="fas fa-edit"></i> AL & DÜZENLE</button></div>
                </div>`); 
            });
            if(isNew && !s.empty) customer.sound();
        });

        onSnapshot(query(collection(db,"notifications"), where("status","==","pending")), s=>{
            const d=document.getElementById('list-pool'); d.querySelectorAll('.call-pool').forEach(e=>e.remove());
            let isNew=false; s.docChanges().forEach(c=>{if(c.type==='added')isNew=true;});
            s.forEach(n=>{ 
                const dt=n.data(); 
                if(myActiveTables.has(dt.tableId)) { customer.sound(); alert(`DİKKAT: ${dt.tableId} tekrar çağrı atıyor!`); }
                d.insertAdjacentHTML('afterbegin', `
                <div class="task-card call-pool">
                    <div class="task-header"><div class="task-title" style="color:var(--danger)"><i class="fas fa-bell"></i> ${dt.tableId}</div><small>ACİL ÇAĞRI</small></div>
                    <div class="task-body">Garson bekleniyor...</div>
                    <div class="task-footer"><button class="full-btn btn-danger" onclick="customer.takeTask('call','${n.id}')"><i class="fas fa-hand-paper"></i> ÇAĞRIYI AL</button></div>
                </div>`); 
            });
            if(isNew && !s.empty) customer.sound();
        });
    },

    checkEmpty: () => {
        const d = document.getElementById('list-my-tasks');
        if(d.querySelectorAll('.task-card').length === 0) d.innerHTML = "<div class='text-center' style='padding:20px;color:#555;'>Görev yok</div>";
        else { const msg=d.querySelector('.text-center'); if(msg) msg.remove(); }
    },

    loadStats: async () => {
        try {
            const uQ = query(collection(db, "users"), where("username", "==", currentUser.username));
            const uSnap = await getDocs(uQ);
            if(!uSnap.empty) {
                const u = uSnap.docs[0].data();
                const sal = Number(u.salary)||0;
                let adv = 0; if(u.advances) u.advances.forEach(a => adv += Number(a.amount));
                document.getElementById('stat-salary').innerText = sal + " ₺";
                document.getElementById('stat-advance').innerText = adv + " ₺";
                document.getElementById('stat-net').innerText = (sal - adv).toFixed(2) + " ₺";
            }
            const oQ = query(collection(db, "orders"), where("waiter", "==", currentUser.name));
            const oSnap = await getDocs(oQ);
            const h = []; oSnap.forEach(d=>{ if(d.data().status==='teslim_edildi'||d.data().status==='paid') h.push(d.data()); });
            h.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
            const hl = document.getElementById('list-history'); hl.innerHTML="";
            if(h.length===0) hl.innerHTML="<div class='text-center' style='color:#555;'>İşlem yok</div>";
            else h.slice(0,20).forEach(o=>{ hl.innerHTML+=`<div class="list-item" style="border-left:3px solid var(--success);"><div><strong>${o.tableId}</strong></div><div style="color:var(--gold)">+${o.total} ₺</div></div>`; });
        } catch(e){}
    },

    // --- UI HELPERS ---
    nav: (p) => {
        document.querySelectorAll('[id^="page-"]').forEach(e=>e.classList.add('hidden')); 
        document.getElementById('page-'+p).classList.remove('hidden');
        document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'));
        document.getElementById('nav-'+p).classList.add('active');
        if(p==='menu'||p==='cart') customer.updateCartUI(); else document.getElementById('float-cart-btn').style.display='none';
    },
    renderProducts: (l) => { const d=document.getElementById('list-products'); d.innerHTML=""; l.forEach(p=>{ d.innerHTML+=`<div class="prod-card"><img src="${p.image}" class="prod-img" onerror="this.src='https://via.placeholder.com/50'"><div class="prod-info"><div class="prod-name">${p.name}</div><div class="prod-cat">${p.categoryName||''}</div></div><div class="prod-price">${p.price} ₺</div><div class="btn-add" onclick="customer.add('${p.id}')"><i class="fas fa-plus"></i></div></div>`; }); },
    filter: (c,e) => { document.querySelectorAll('.cat-item').forEach(b=>b.classList.remove('active')); e.classList.add('active'); customer.renderProducts(c==='all'?products:products.filter(p=>p.categoryId===c)); },
    renderTables: () => { const g=document.getElementById('grid-tables'); g.innerHTML=""; for(let i=1;i<=30;i++) g.innerHTML+=`<div class="cat-item" style="background:#222;" id="tb-Masa-${i}" onclick="customer.selectTable('Masa-${i}')"><strong style="font-size:1.2rem;color:white;">${i}</strong><span style="font-size:0.7rem;">Masa</span></div>`; },
    selectTable: (t) => { currentTable=t; document.getElementById('active-table-badge').style.display='inline-block'; document.getElementById('active-table-badge').innerText=t; cart=[]; customer.nav('menu'); },
    add: (id) => { if(!currentTable){alert("Masa seçin!"); customer.nav('tables'); return;} cart.push({...products.find(x=>x.id===id), cartId:Date.now()+Math.random()}); customer.updateCartUI(); if(navigator.vibrate)navigator.vibrate(30); },
    removeCart: (id) => { cart=cart.filter(c=>c.cartId!==id); customer.updateCartUI(); if(cart.length===0) customer.nav('menu'); },
    updateCartUI: () => { const t=cart.reduce((a,b)=>a+Number(b.price),0); if(cart.length){ document.getElementById('float-cart-btn').style.display='flex'; document.getElementById('float-total').innerText=t+" ₺"; } else document.getElementById('float-cart-btn').style.display='none'; const l=document.getElementById('list-cart'); l.innerHTML=""; cart.forEach(i=>{ l.innerHTML+=`<div class="list-item"><div><strong>${i.name}</strong><br><small style="color:var(--gold)">${i.price} ₺</small></div><button class="btn-del" onclick="customer.removeCart(${i.cartId})"><i class="fas fa-trash"></i></button></div>`; }); document.getElementById('cart-total-display').innerText=t+" ₺"; },
    completeTask: async (t, id, tid) => { await updateDoc(doc(db, t==='order'?"orders":"notifications", id), t==='order'?{status:"teslim_edildi"}:{status:"completed"}); myActiveTables.delete(tid); customer.loadStats(); },
    toggleStatus: () => { isOffline=!isOffline; const p=document.getElementById('status-pill'); if(isOffline){p.classList.replace('online','offline'); document.getElementById('status-text').innerText="PAYDOS"; document.querySelector('.content-area').style.opacity='0.3'; document.querySelector('.content-area').style.pointerEvents='none';} else {p.classList.replace('offline','online'); document.getElementById('status-text').innerText="AKTİF"; document.querySelector('.content-area').style.opacity='1'; document.querySelector('.content-area').style.pointerEvents='auto';} },
    startBreak: ()=>{ document.getElementById('break-screen').style.display='flex'; breakSeconds=0; breakInterval=setInterval(()=>{breakSeconds++;document.getElementById('break-timer').innerText=breakSeconds},1000); },
    endBreak: ()=>{ clearInterval(breakInterval); document.getElementById('break-screen').style.display='none'; },
    sound: () => { try{document.getElementById('sound-alert').play(); navigator.vibrate([200,100,200]);}catch(e){} },
    logout: () => { if(confirm("Çıkış?")){ localStorage.removeItem('desotti_user'); window.location.href='index.html'; }}
};
window.customer.init();