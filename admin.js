import { db, storage, collection, addDoc, getDocs, onSnapshot, updateDoc, doc, deleteDoc, ref, uploadBytes, getDownloadURL, arrayUnion, getDoc, setDoc, query, where, orderBy, limit } from './firebase-config.js';

console.log("Desotti Admin V65 - FULL INTEGRATED");

if (!localStorage.getItem('desotti_user')) window.location.href = 'index.html';

const safeNum = (v) => { const n=Number(v); return isNaN(n)?0:n; };
const safeDate = (t) => { if(t&&t.toDate)return t.toDate(); if(t instanceof Date)return t; return new Date(); };

// --- 1. OTURUM ---
window.adminAuth = {
    checkSession: () => {
        const u = JSON.parse(localStorage.getItem('desotti_user'));
        if(u && (u.role.includes('admin') || u.role.includes('yönetici'))) {
            document.getElementById('login-overlay').style.display = 'none';
            document.getElementById('main-wrapper').style.display = 'flex';
            setTimeout(() => {
                if(window.finance) window.finance.setDate('all'); 
                if(window.staff) window.staff.init();
                if(window.admin) { window.admin.loadTables(); window.admin.loadP(); window.admin.initAutoPrintListener(); window.admin.loadPrinterSettings(); window.admin.loadQRSelect(); }
                if(window.historyManager) window.historyManager.loadHistory();
            }, 500);
        } else { window.location.href = 'index.html'; }
    },
    logout: () => { if(confirm("Çıkış?")) { localStorage.removeItem('desotti_user'); window.location.href='index.html'; } }
};

// --- 2. UI ---
window.ui = {
    page: (id) => {
        document.querySelectorAll('.page-section').forEach(p => p.style.display = 'none');
        const pg = document.getElementById('page-' + id); if(pg) pg.style.display = 'block';
        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
        if(event && event.currentTarget) event.currentTarget.classList.add('active');
        if(id==='finance') window.finance.loadData();
        if(id==='history') window.historyManager.loadHistory();
    },
    toggleModal: (id) => { const el=document.getElementById(id); el.style.display=(el.style.display==='flex')?'none':'flex'; }
};

// --- 3. GEÇMİŞ YÖNETİMİ ---
window.historyManager = {
    currentOrderId: null,
    loadHistory: async () => {
        const tb = document.getElementById('history-list-body');
        if(!tb) return;
        tb.innerHTML = "<tr><td colspan='6' class='text-center'>Yükleniyor...</td></tr>";
        try {
            const q = query(collection(db, "orders"), where("status", "in", ["paid", "iptal", "cancelled"]));
            const snap = await getDocs(q);
            let orders = [];
            snap.forEach(d => orders.push({id:d.id, ...d.data()}));
            orders.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
            
            tb.innerHTML="";
            if(orders.length===0) { tb.innerHTML="<tr><td colspan='6'>Kayıt yok.</td></tr>"; return; }
            
            orders.slice(0,50).forEach(d => {
                const date = d.createdAt ? new Date(d.createdAt.seconds*1000).toLocaleString('tr-TR') : '-';
                let st = d.status==='paid' ? `<span class="badge bg-green">${d.paymentMethod||'Nakit'}</span>` : `<span class="badge bg-red">İPTAL</span>`;
                tb.innerHTML += `<tr onclick="historyManager.openDetail('${d.id}')" style="cursor:pointer"><td>${date}</td><td>${d.tableId}</td><td>${d.waiter||'-'}</td><td style="color:gold">${d.total} ₺</td><td>${st}</td><td><i class="fas fa-eye"></i></td></tr>`;
            });
        } catch(e){console.error(e);}
    },
    openDetail: async (id) => {
        window.historyManager.currentOrderId = id;
        const snap = await getDoc(doc(db,"orders",id));
        if(snap.exists()){
            const d = snap.data();
            const date = d.createdAt ? new Date(d.createdAt.seconds*1000).toLocaleString('tr-TR') : '-';
            document.getElementById('ticket-meta').innerHTML = `Tarih: ${date} <br> Masa: ${d.tableId} | Garson: ${d.waiter}`;
            let h=""; d.items.forEach(i=>h+=`<div style="display:flex;justify-content:space-between;border-bottom:1px dashed #444;padding:5px"><span>${i.name}</span><span>${i.price} ₺</span></div>`);
            document.getElementById('ticket-items').innerHTML = h;
            document.getElementById('ticket-total-display').innerText = d.total + " ₺";
            ui.toggleModal('modal-ticket-detail');
        }
    },
    updatePayment: async (m) => {
        if(!window.historyManager.currentOrderId) return;
        if(confirm("Ödeme yöntemi değiştirilsin mi?")) {
            await updateDoc(doc(db,"orders",window.historyManager.currentOrderId), {paymentMethod:m});
            alert("Güncellendi"); ui.toggleModal('modal-ticket-detail'); window.historyManager.loadHistory();
        }
    }
};

// --- 4. ADMIN & YAZDIRMA ---
window.admin = {
    initAutoPrintListener: () => {
        const q = query(collection(db, "orders"), where("status", "==", "hazirlaniyor"), where("printed", "==", false));
        onSnapshot(q, (snap) => {
            snap.docChanges().forEach(async (c) => {
                if(c.type === "added") {
                    const order = c.doc.data();
                    let kIP="0.0.0.0", bIP="0.0.0.0";
                    try { const s=await getDoc(doc(db,"settings","printers")); if(s.exists()){kIP=s.data().kitchen; bIP=s.data().bar;} } catch(e){}
                    
                    let kHTML="", bHTML="";
                    order.items.forEach(i => {
                        const l = `<div>${i.name} - ${i.price}</div>`;
                        if(i.destination==='bar') bHTML+=l; else kHTML+=l;
                    });
                    
                    if(kHTML) admin.printToWindow(kIP, "MUTFAK", order.tableId, order.waiter, kHTML);
                    if(bHTML) admin.printToWindow(bIP, "BAR", order.tableId, order.waiter, bHTML);
                    
                    await updateDoc(doc(db,"orders",c.doc.id), {printed:true});
                }
            });
        });
    },
    printToWindow: (ip, title, t, w, html) => {
        const win = window.open('','_blank','width=300,height=500');
        if(win) {
            win.document.write(`<html><body style="font-family:monospace;width:250px;font-size:12px"><center><h3>${title}</h3><small>${ip}</small></center><hr>Masa: ${t}<br>Garson: ${w}<hr>${html}</body></html>`);
            win.document.close();
            setTimeout(()=>{win.print();setTimeout(()=>win.close(),1000)},500);
        }
    },
    loadTables: () => {
        const g=document.getElementById('admin-table-grid'); g.innerHTML="";
        for(let i=1;i<=30;i++) g.innerHTML+=`<div class="table-box" id="at-Masa-${i}" onclick="admin.openT('Masa-${i}')"><div class="t-num">${i}</div><div class="t-amt">0</div><div class="t-st">BOŞ</div></div>`;
        onSnapshot(query(collection(db,"orders"),where("status","in",["hazirlaniyor","teslim_edildi"])), s=>{
            document.querySelectorAll('.table-box').forEach(b=>{b.classList.remove('active');b.querySelector('.t-st').innerText="BOŞ";b.querySelector('.t-amt').innerText="0"});
            const t={}; s.forEach(d=>{ const id=d.data().tableId; t[id]=(t[id]||0)+d.data().total; });
            Object.keys(t).forEach(id=>{ const b=document.getElementById('at-'+id); if(b){b.classList.add('active'); b.querySelector('.t-st').innerText="DOLU"; b.querySelector('.t-amt').innerText=t[id]+" ₺"} });
        });
    },
    openT: async(tid)=>{
        const s = await getDocs(query(collection(db,"orders"),where("tableId","==",tid),where("status","in",["hazirlaniyor","teslim_edildi"])));
        let t=0, h="", ids=[]; s.forEach(d=>{ t+=d.data().total; ids.push(d.id); d.data().items.forEach(i=>h+=`<div>${i.name}</div>`); });
        document.getElementById('view-table-title').innerText=tid; document.getElementById('view-table-items').innerHTML=h||"Boş"; document.getElementById('view-table-total').innerText=t+" ₺";
        document.getElementById('btn-pay-table').onclick = () => admin.closeTable(ids, 'paid');
        document.getElementById('btn-cancel-table').onclick = () => admin.closeTable(ids, 'iptal');
        ui.toggleModal('modal-table-detail');
    },
    closeTable: async (ids, status) => {
        if(!ids.length) return alert("Sipariş yok");
        if(!confirm(status==='iptal'?"İPTAL EDİLECEK?":"Hesap Kapatılıyor?")) return;
        const m = status==='paid' ? (prompt("Ödeme (Nakit/Kredi Kartı)?","Nakit")||'Nakit') : 'İptal';
        const p = ids.map(id => updateDoc(doc(db,"orders",id), {status:status, paymentMethod:m, closedAt:new Date()}));
        await Promise.all(p); ui.toggleModal('modal-table-detail');
    },
    loadP: async () => {
        const tb=document.querySelector('#product-list-table tbody'); tb.innerHTML="";
        const s=await getDocs(query(collection(db,"products"),orderBy("createdAt","desc")));
        s.forEach(d=>{ const p=d.data(); tb.innerHTML+=`<tr><td><img src="${p.image}" width="40"></td><td>${p.name}</td><td>${p.price}</td><td><button class="btn-del" onclick="admin.delP('${d.id}')">Sil</button></td></tr>`; });
    },
    delP: async(id)=>{ if(confirm("Sil?")) { await deleteDoc(doc(db,"products",id)); admin.loadP(); } },
    saveProduct: async()=>{
        const n=document.getElementById('p-name').value, p=safeNum(document.getElementById('p-price').value), c=document.getElementById('p-cat');
        if(n&&p>0){ await addDoc(collection(db,"products"), {name:n, price:p, categoryId:c.value, categoryName:c.options[c.selectedIndex].text, description:document.getElementById('p-desc').innerHTML, destination:document.getElementById('p-dest').value, image:"https://via.placeholder.com/150", createdAt:new Date()}); alert("Eklendi"); admin.loadP(); }
    },
    loadPrinterSettings: async () => { try{const d=await getDoc(doc(db,"settings","printers")); if(d.exists()){document.getElementById('printer-ip-kitchen').value=d.data().kitchen; document.getElementById('printer-ip-bar').value=d.data().bar;}}catch(e){} },
    savePrinterSettings: async () => { await setDoc(doc(db,"settings","printers"), {kitchen:document.getElementById('printer-ip-kitchen').value, bar:document.getElementById('printer-ip-bar').value}); alert("Kaydedildi"); ui.toggleModal('modal-printer-settings'); },
    loadQRSelect: () => { const s=document.getElementById('qr-table-select'); s.innerHTML=""; for(let i=1;i<=30;i++)s.innerHTML+=`<option value="Masa-${i}">Masa ${i}</option>`; },
    generateQR: () => { const t=document.getElementById('qr-table-select').value; if(t){ document.getElementById('qr-display-area').style.display='block'; document.getElementById('qr-table-name').innerText=t; document.getElementById('qrcode').innerHTML=""; new QRCode(document.getElementById('qrcode'), {text:`${window.location.origin}/guest.html?table=${t}`, width:200, height:200}); } },
    factoryReset: async () => { if(prompt("SIFIRLA yazın:")==="SIFIRLA"){ const c=["orders","expenses","products","categories","users","notifications"]; for(const n of c){const s=await getDocs(collection(db,n)); s.forEach(d=>deleteDoc(d.ref));} alert("Sıfırlandı"); location.reload(); } }
};

// --- 5. FİNANS & PERSONEL ---
window.finance = {
    loadData: async () => {
        try {
            const start=new Date(document.getElementById('fin-start').value), end=new Date(document.getElementById('fin-end').value); end.setHours(23,59,59);
            const [o, e] = await Promise.all([getDocs(collection(db,"orders")), getDocs(collection(db,"expenses"))]);
            let ciro=0, gider=0;
            o.forEach(d=>{ const dt=d.data(); if(safeDate(dt.createdAt)>=start && safeDate(dt.createdAt)<=end && dt.status==='paid') ciro+=safeNum(dt.total); });
            e.forEach(d=>{ const dt=d.data(); if(safeDate(dt.date)>=start && safeDate(dt.date)<=end) gider+=safeNum(dt.amount); });
            document.getElementById('kpi-ciro').innerText = ciro.toFixed(2)+" ₺";
            document.getElementById('rep-gider').innerText = "-"+gider.toFixed(2)+" ₺";
            document.getElementById('rep-kar').innerText = (ciro-gider).toFixed(2)+" ₺";
        } catch(e){}
    },
    setDate: (r) => { const t=new Date(); let s=new Date(); if(r==='month') s.setDate(1); else s=t; document.getElementById('fin-start').value=s.toISOString().split('T')[0]; document.getElementById('fin-end').value=t.toISOString().split('T')[0]; window.finance.loadData(); }
};

window.staff = {
    init: () => {
        onSnapshot(collection(db,"users"), s=>{
            const g=document.getElementById('staff-grid'); g.innerHTML="";
            s.forEach(d=>{ const u=d.data(); g.innerHTML+=`<div class="staff-card-modern"><h3>${u.name}</h3><p>${u.role}</p></div>`; });
        });
    },
    add: async () => {
        await addDoc(collection(db,"users"), {name:document.getElementById('add-st-name').value, role:document.getElementById('add-st-role').value, username:document.getElementById('add-st-user').value, password:document.getElementById('add-st-pass').value, salary:safeNum(document.getElementById('add-st-salary').value), status:'active', advances:[]});
        alert("Eklendi"); ui.toggleModal('modal-staff-add');
    }
};

onSnapshot(collection(db,"categories"), s=>{
    const sel=document.getElementById('p-cat'); if(sel){ sel.innerHTML=""; s.forEach(d=>sel.innerHTML+=`<option value="${d.id}">${d.data().name}</option>`); }
});

window.addEventListener('load', window.adminAuth.checkSession);