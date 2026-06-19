const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#app");
const store = {
  get users() { return JSON.parse(localStorage.getItem("nc_users") || "[]"); },
  set users(v) { localStorage.setItem("nc_users", JSON.stringify(v)); },
  get session() { return JSON.parse(localStorage.getItem("nc_session") || "null"); },
  set session(v) { v ? localStorage.setItem("nc_session", JSON.stringify(v)) : localStorage.removeItem("nc_session"); },
  get history() { return JSON.parse(localStorage.getItem("nc_history") || "[]"); },
  set history(v) { localStorage.setItem("nc_history", JSON.stringify(v)); },
  get favs() { return JSON.parse(localStorage.getItem("nc_favs") || "[]"); },
  set favs(v) { localStorage.setItem("nc_favs", JSON.stringify(v)); }
};

const meds = [
  ["Acetaminophen", "สูงสุด 4g/วัน", 75, "mg/kg/day", ["PO", "IV"]],
  ["Amoxicillin", "สูงสุด 3g/วัน", 90, "mg/kg/day", ["PO"]],
  ["Ampicillin", "สูงสุด 12g/วัน", 400, "mg/kg/day", ["IV", "IM"]],
  ["Cefazolin", "สูงสุด 6g/วัน", 100, "mg/kg/day", ["IV", "IM"]],
  ["Ceftriaxone", "สูงสุด 4g/วัน", 100, "mg/kg/day", ["IV", "IM"]],
  ["Dexamethasone", "ลดขนาดยาตามอาการ", 0.6, "mg/kg/dose", ["IV", "PO"]],
  ["Dopamine", "Vasopressor - ICU เท่านั้น", 20, "mcg/kg/min", ["IV"]],
  ["Epinephrine", "Anaphylaxis / CPR - ICU/ER", 1, "mcg/kg/min", ["IV", "IM", "SC"]],
  ["Furosemide", "สูงสุด 6mg/kg/วัน; ติดตามเกลือแร่", 2, "mg/kg/dose", ["IV", "PO"]],
  ["Gentamicin", "ปรับตาม renal function", 7.5, "mg/kg/day", ["IV", "IM"]]
];

let state = { tab: "calc", authMode: "login", pinMode: null, pinInput: "", cameraStream: null };

function icon(name) {
  const map = { pill:"💊", login:"↪", heart:"♡", shield:"♢", calc:"▦", ai:"⌗", history:"↶", fav:"♡", meds:"⌁", profile:"☻", cam:"▣", upload:"⇧", trash:"⌫", save:"♢", search:"⌕", warn:"⚠" };
  return map[name] || "";
}

function currentUser() {
  const s = store.session;
  return s && store.users.find(u => u.email === s.email);
}

function init() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
  const user = currentUser();
  if (!user) return renderAuth();
  if (!user.pin) return renderPinSetup();
  if (!store.session.pinOk) return renderPinUnlock();
  renderApp();
}

function renderAuth() {
  const mode = state.authMode;
  app.innerHTML = `
    <main class="auth">
      <section class="auth-card">
        <div class="brand">
          <div class="logo">${icon("pill")}</div>
          <h1>Nurse Cal</h1>
          <p>CLINICAL DOSE CALCULATOR</p>
        </div>
        <div class="segmented">
          <button class="${mode === "login" ? "active" : ""}" data-mode="login">เข้าสู่ระบบ</button>
          <button class="${mode === "register" ? "active" : ""}" data-mode="register">สมัครสมาชิก</button>
        </div>
        <form class="glass" id="authForm">
          <label>Email
            <span class="input-wrap">✉ <input name="email" type="email" required placeholder="name@example.com" autocomplete="email"></span>
          </label>
          <label>รหัสผ่าน (อย่างน้อย 6 ตัว)
            <span class="input-wrap">🔒 <input name="password" type="password" required minlength="6" placeholder="รหัสผ่าน" autocomplete="${mode === "login" ? "current-password" : "new-password"}"><button class="eye" type="button">⌧</button></span>
          </label>
          ${mode === "register" ? `<label>ชื่อผู้ใช้
            <span class="input-wrap">☻ <input name="name" placeholder="เช่น พยาบาลสมหญิง" required></span>
          </label>` : ""}
          <button class="primary">${mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}</button>
          <p class="hint">${mode === "login" ? "หลัง Login ให้ตั้งค่า PIN 6 หลักเพื่อเข้าแอป" : "บัญชีตัวอย่างจะถูกเก็บไว้ในเครื่องนี้สำหรับเดโม"}</p>
        </form>
      </section>
    </main>`;
  $$(".segmented button").forEach(b => b.onclick = () => { state.authMode = b.dataset.mode; renderAuth(); });
  $(".eye").onclick = () => { const i = $("input[name=password]"); i.type = i.type === "password" ? "text" : "password"; };
  $("#authForm").onsubmit = onAuth;
}

function onAuth(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const users = store.users;
  let user = users.find(u => u.email.toLowerCase() === data.email.toLowerCase());
  if (state.authMode === "register") {
    if (user) return toast("อีเมลนี้มีผู้ใช้แล้ว");
    user = { email: data.email, password: data.password, name: data.name, pin: "" };
    users.push(user); store.users = users;
  } else if (!user || user.password !== data.password) {
    return toast("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
  }
  store.session = { email: user.email, pinOk: false };
  init();
}

function renderPinSetup() {
  state.pinMode = "set"; state.pinInput = "";
  renderPin("ตั้งค่า PIN ใหม่", "กรอก PIN 6 หลัก เพื่อใช้เข้าแอป");
}

function renderPinUnlock() {
  state.pinMode = "unlock"; state.pinInput = "";
  renderPin("ใส่ PIN", "ใช้ PIN 6 หลักเพื่อเข้า Nurse Cal");
}

function renderPin(title, subtitle) {
  app.innerHTML = `
    <main class="auth"><section class="auth-card">
      <div class="brand"><div class="logo">${icon("pill")}</div><h1>Nurse Cal</h1><p>CLINICAL DOSE CALCULATOR</p></div>
      <div class="pin-pad">
        <h2>${title}</h2><strong>${subtitle}</strong>
        <div class="dots">${Array.from({length:6}, (_, i) => `<span class="dot ${i < state.pinInput.length ? "filled" : ""}"></span>`).join("")}</div>
        <div class="keys">${[1,2,3,4,5,6,7,8,9,"",0,"⌫"].map(k => `<button class="key" data-key="${k}">${k}</button>`).join("")}</div>
        <button class="ghost" id="logout">เปลี่ยนบัญชี</button>
      </div>
    </section></main>`;
  $$(".key").forEach(b => b.onclick = () => onPin(b.dataset.key));
  $("#logout").onclick = () => { store.session = null; renderAuth(); };
}

function onPin(key) {
  if (!key) return;
  if (key === "⌫") state.pinInput = state.pinInput.slice(0, -1);
  else if (state.pinInput.length < 6) state.pinInput += key;
  if (state.pinInput.length === 6) {
    const users = store.users, user = currentUser();
    if (state.pinMode === "set") {
      user.pin = state.pinInput; store.users = users; store.session = { email: user.email, pinOk: true }; return renderApp();
    }
    if (user.pin === state.pinInput) { store.session = { email: user.email, pinOk: true }; return renderApp(); }
    toast("PIN ไม่ถูกต้อง"); state.pinInput = "";
  }
  renderPin(state.pinMode === "set" ? "ตั้งค่า PIN ใหม่" : "ใส่ PIN", state.pinMode === "set" ? "กรอก PIN 6 หลัก เพื่อใช้เข้าแอป" : "ใช้ PIN 6 หลักเพื่อเข้า Nurse Cal");
}

function renderApp() {
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="top-main">
          <div class="logo">${icon("pill")}</div><div class="title"><h1>Nurse Cal</h1><p>CLINICAL DOSE CALCULATOR</p></div>
          <div class="actions"><button class="icon-btn" data-action="lock">↪</button><button class="icon-btn" data-tab="fav">♡</button><button class="icon-btn" data-tab="profile">♢</button></div>
        </div>
        <nav class="tabs">${tabButton("calc","▦","คำนวณ")}${tabButton("scan","⌗","AI สแกน")}${tabButton("history","↶","ประวัติ")}${tabButton("fav","♡","โปรด")}${tabButton("meds","⌁","ยาทั้งหมด")}${tabButton("profile","☻","โปรไฟล์")}</nav>
      </header>
      <main class="content">
        <div class="notice">${icon("warn")} คำเตือน: ผลการคำนวณทุกรายการต้องได้รับการตรวจสอบจากบุคลากรทางการแพทย์ที่มีใบอนุญาตก่อนใช้งานจริงทุกครั้ง</div>
        <div id="view"></div>
      </main>
    </div>`;
  $$(".tabs button,[data-tab]").forEach(b => b.onclick = () => { state.tab = b.dataset.tab; renderApp(); });
  $('[data-action="lock"]').onclick = () => { store.session = { email: currentUser().email, pinOk: false }; stopCamera(); init(); };
  renderView();
}

function tabButton(id, ico, text) { return `<button class="${state.tab === id ? "active" : ""}" data-tab="${id}"><span class="tab-icon">${ico}</span>${text}</button>`; }
function renderView() {
  const views = { calc: viewCalc, scan: viewScan, history: viewHistory, fav: viewFav, meds: viewMeds, profile: viewProfile };
  $("#view").innerHTML = views[state.tab]();
  bindView();
}

function viewCalc() {
  return `
    <div class="grid desktop-two">
      <section class="panel">
        <h2>💊 ข้อมูลยา</h2>
        <div class="form-grid" id="calcForm">
          <label class="field span-2">ชื่อยา<input id="drug" list="drugList" placeholder="พิมพ์เพื่อค้นหา หรือระบุชื่อยา"><datalist id="drugList">${meds.map(m => `<option value="${m[0]}">`).join("")}</datalist></label>
          <label class="field">ขนาดยาที่สั่ง<input id="dose" type="number" step="0.01" placeholder="0.00"></label>
          <label class="field">หน่วย<select id="doseUnit"><option>mg</option><option>mcg</option><option>g</option><option>unit</option></select></label>
          <label class="field">น้ำหนักผู้ป่วย<input id="weight" type="number" step="0.1" placeholder="0.0"></label>
          <label class="field">อายุ<input id="age" placeholder="เช่น 5 ปี / 3 เดือน"></label>
          <label class="field">ความเข้มข้นยา (ต่อ ML)<input id="conc" type="number" step="0.01" placeholder="0.00"></label>
          <label class="field">หน่วย<select id="concUnit"><option>mg/mL</option><option>mcg/mL</option><option>unit/mL</option></select></label>
          <label class="field">ความถี่การให้ยา<select id="freq"><option value="1">วันละครั้ง (OD)</option><option value="2">วันละ 2 ครั้ง (BID)</option><option value="3">วันละ 3 ครั้ง (TID)</option><option value="4">วันละ 4 ครั้ง (QID)</option></select></label>
          <label class="field">เวลาหยด IV (นาที)<input id="minutes" type="number" placeholder="เช่น 60"></label>
          <label class="field">Drop factor<select id="drop"><option value="20">20 gtt/mL</option><option value="15">15 gtt/mL</option><option value="60">60 microdrip</option></select></label>
          <div class="cta-row span-2"><button class="secondary" id="autoCalc">คำนวณอัตโนมัติ</button><button class="primary" id="manualCalc">คำนวณแบบกำหนดเอง</button></div>
        </div>
      </section>
      <aside class="panel"><h2>ผลลัพธ์</h2><div id="result" class="result"><span class="small">กรอกข้อมูลแล้วกดคำนวณ</span></div></aside>
    </div>`;
}

function calculate() {
  const drug = $("#drug").value.trim() || "ไม่ระบุยา";
  const dose = +$("#dose").value || 0, weight = +$("#weight").value || 0, conc = +$("#conc").value || 0, freq = +$("#freq").value || 1;
  const mlDose = conc ? dose / conc : 0, dailyMgKg = weight ? (dose * freq) / weight : 0;
  const mins = +$("#minutes").value || 0, drop = +$("#drop").value || 20;
  const gtt = mins && mlDose ? (mlDose * drop) / mins : 0;
  const med = meds.find(m => m[0].toLowerCase() === drug.toLowerCase());
  const cap = med ? med[2] : null;
  const safe = cap === null || dailyMgKg <= cap;
  $("#result").innerHTML = `
    <span class="small">ปริมาตรต่อครั้ง</span><span class="big">${mlDose ? mlDose.toFixed(2) : "0.00"} mL</span>
    <span>ขนาดรวม: <strong>${dailyMgKg.toFixed(2)} mg/kg/day</strong></span>
    ${gtt ? `<span>อัตราหยด IV: <strong>${gtt.toFixed(1)} gtt/min</strong></span>` : ""}
    <span style="color:${safe ? "var(--ok)" : "var(--danger)"};font-weight:900">${safe ? "อยู่ในช่วงที่ตั้งไว้" : "เกินค่าสูงสุดในฐานข้อมูล โปรดตรวจสอบ"}</span>`;
  saveHistory({ drug, dose, weight, result: `${mlDose.toFixed(2)} mL`, source: "calculator" });
}

function viewScan() {
  return `
    <div class="grid desktop-two">
      <section class="panel">
        <h2>⌗ สกัดข้อมูลด้วย AI</h2>
        <label class="field">วางข้อความจากใบสั่งยา<textarea id="scanText" rows="7" placeholder="ตัวอย่าง: ผู้ป่วย เด็ก 12 kg อายุ 3 ปี Amoxicillin 40mg/kg/day แบ่งให้ TDS ความเข้มข้น 125mg/5mL"></textarea></label>
        <div class="cta-row"><button class="primary" id="extract">สกัดด้วย AI</button><button class="secondary" id="sendToCalc">ส่งไปคำนวณ</button></div>
      </section>
      <section class="panel">
        <h2>▣ สแกนใบสั่งยา (OCR)</h2>
        <p class="small">รองรับกล้องมือถือ/เว็บแคม, อัปโหลดรูป และไฟล์ CSV/Excel สำหรับนำเข้ารายการยา</p>
        <video id="camera" playsinline autoplay muted class="hidden"></video>
        <canvas id="snap" class="hidden"></canvas>
        <div class="drop" id="dropZone">ลากไฟล์มาวาง หรือกดอัปโหลด</div>
        <div class="cta-row"><button class="secondary" id="openCam">กล้อง</button><button class="secondary" id="upload">อัปโหลด</button></div>
        <div class="cta-row"><button class="ghost hidden" id="capture">ถ่ายภาพ</button><button class="ghost hidden" id="stopCam">ปิดกล้อง</button></div>
        <div id="fileResult" class="history-card hidden"></div>
      </section>
    </div>`;
}

function extractTextToCalc() {
  const text = $("#scanText").value;
  const drug = meds.find(m => new RegExp(m[0], "i").test(text));
  const weight = text.match(/(\d+(?:\.\d+)?)\s*kg/i);
  const dose = text.match(/(\d+(?:\.\d+)?)\s*(?:mg|mcg|g)/i);
  const conc = text.match(/(\d+(?:\.\d+)?)\s*mg\s*\/\s*(\d+(?:\.\d+)?)\s*mL/i);
  return { drug: drug?.[0] || "", weight: weight?.[1] || "", dose: dose?.[1] || "", conc: conc ? (+conc[1] / +conc[2]).toFixed(2) : "" };
}

function viewHistory() {
  const rows = store.history;
  return `<section class="panel"><div class="toolbar"><h2>↶ ประวัติการคำนวณ (${rows.length})</h2><button class="ghost" id="clearAll">ล้างทั้งหมด</button></div>${rows.length ? rows.map(h => `<div class="history-card"><strong>${h.drug}</strong><span>${h.dose} mg • ${h.weight || "-"} kg • ${h.time}</span><br><b>ปริมาตร: ${h.result}</b><div class="small">${h.source}</div></div>`).join("") : `<div class="empty">ยังไม่มีประวัติ</div>`}</section>`;
}

function viewFav() {
  const favs = meds.filter(m => store.favs.includes(m[0]));
  return `<section class="panel">${favs.length ? renderMedList(favs) : `<div class="empty"><div style="font-size:42px">☆</div><b>ยังไม่มียาโปรด</b><br><span>กด ☆ ในแท็บ "ยาทั้งหมด" เพื่อบันทึก</span></div>`}</section>`;
}

function viewMeds() {
  return `<input class="search" id="medSearch" placeholder="⌕ ค้นหายา..."><section class="panel med-list" id="medList">${renderMedList(meds)}</section>`;
}

function renderMedList(list) {
  return list.map(m => `<article class="med" data-drug="${m[0]}"><div><strong>${m[0]}</strong> <button class="favBtn" data-fav="${m[0]}" title="บันทึกยาโปรด">${store.favs.includes(m[0]) ? "★" : "☆"}</button><div class="small">${m[1]}</div><div class="chips">${m[4].map(c => `<span class="chip">${c}</span>`).join("")}</div></div><div><div class="dose">${m[2]}</div><div class="small">${m[3]}</div></div><b>›</b></article>`).join("");
}

function viewProfile() {
  const u = currentUser();
  return `
    <div class="grid desktop-two">
      <section class="panel"><h2>✉ บัญชีผู้ใช้</h2><p>${u.email}</p><button class="ghost" id="logoutFull">ออกจากระบบ</button></section>
      <section class="panel"><h2>☻ ชื่อผู้ใช้</h2><label class="field">ชื่อที่แสดง<input id="displayName" value="${u.name || ""}"></label><button class="primary" id="saveName">บันทึก</button></section>
      <section class="panel"><h2>🔑 เปลี่ยน PIN (6 หลัก)</h2><div class="form-grid"><label class="field">PIN ปัจจุบัน<input id="oldPin" type="password" maxlength="6"></label><label class="field">PIN ใหม่<input id="newPin" type="password" maxlength="6"></label></div><button class="primary" id="savePin">บันทึก PIN ใหม่</button></section>
      <section class="panel"><h2>🔒 เปลี่ยนรหัสผ่าน</h2><div class="form-grid"><label class="field">รหัสผ่านปัจจุบัน<input id="oldPass" type="password"></label><label class="field">รหัสผ่านใหม่<input id="newPass" type="password"></label></div><button class="primary" id="savePass">เปลี่ยนรหัสผ่าน</button></section>
      <section class="panel"><h2>↶ ประวัติการคำนวณ</h2><p>มีทั้งหมด ${store.history.length} รายการ</p><button class="danger" id="clearMine">ลบประวัติทั้งหมดของฉัน</button></section>
    </div>`;
}

function bindView() {
  $("#autoCalc")?.addEventListener("click", calculate); $("#manualCalc")?.addEventListener("click", calculate);
  $("#extract")?.addEventListener("click", () => { const r = extractTextToCalc(); $("#scanText").value += `\n\nพบ: ${r.drug || "-"} | น้ำหนัก ${r.weight || "-"} kg | dose ${r.dose || "-"} | concentration ${r.conc || "-"} mg/mL`; saveHistory({ drug: r.drug || "OCR", dose: r.dose || 0, weight: r.weight || 0, result: r.conc ? `${r.conc} mg/mL` : "รอตรวจสอบ", source: "AI/OCR" }); });
  $("#sendToCalc")?.addEventListener("click", () => { const r = extractTextToCalc(); state.tab = "calc"; renderApp(); $("#drug").value = r.drug; $("#weight").value = r.weight; $("#dose").value = r.dose; $("#conc").value = r.conc; });
  $("#openCam")?.addEventListener("click", openCamera); $("#stopCam")?.addEventListener("click", stopCamera); $("#capture")?.addEventListener("click", capture);
  $("#upload")?.addEventListener("click", () => $("#hiddenFile").click()); $("#hiddenFile").onchange = e => handleFile(e.target.files[0]);
  $("#dropZone")?.addEventListener("dragover", e => { e.preventDefault(); e.currentTarget.style.background = "#dff5ff"; });
  $("#dropZone")?.addEventListener("drop", e => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); });
  $("#clearAll")?.addEventListener("click", () => { store.history = []; renderApp(); });
  $("#clearMine")?.addEventListener("click", () => { store.history = []; renderApp(); });
  $("#medSearch")?.addEventListener("input", e => { const q = e.target.value.toLowerCase(); $("#medList").innerHTML = renderMedList(meds.filter(m => m[0].toLowerCase().includes(q))); bindMedButtons(); });
  bindMedButtons();
  $("#logoutFull")?.addEventListener("click", () => { store.session = null; renderAuth(); });
  $("#saveName")?.addEventListener("click", () => updateUser(u => u.name = $("#displayName").value));
  $("#savePin")?.addEventListener("click", () => { const u = currentUser(); if ($("#oldPin").value !== u.pin || !/^\d{6}$/.test($("#newPin").value)) return toast("ตรวจสอบ PIN อีกครั้ง"); updateUser(x => x.pin = $("#newPin").value); });
  $("#savePass")?.addEventListener("click", () => { const u = currentUser(); if ($("#oldPass").value !== u.password || $("#newPass").value.length < 6) return toast("ตรวจสอบรหัสผ่านอีกครั้ง"); updateUser(x => x.password = $("#newPass").value); });
}

function bindMedButtons() {
  $$(".favBtn").forEach(b => b.onclick = e => { e.stopPropagation(); const f = new Set(store.favs); f.has(b.dataset.fav) ? f.delete(b.dataset.fav) : f.add(b.dataset.fav); store.favs = [...f]; renderApp(); });
  $$(".med").forEach(row => row.onclick = () => { state.tab = "calc"; renderApp(); $("#drug").value = row.dataset.drug; });
}

async function openCamera() {
  try {
    state.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    $("#camera").srcObject = state.cameraStream; $("#camera").classList.remove("hidden"); $("#capture").classList.remove("hidden"); $("#stopCam").classList.remove("hidden");
  } catch { toast("เปิดกล้องไม่ได้ โปรดตรวจสอบ permission หรือใช้ HTTPS/localhost"); }
}

function stopCamera() {
  state.cameraStream?.getTracks().forEach(t => t.stop()); state.cameraStream = null;
  $("#camera")?.classList.add("hidden"); $("#capture")?.classList.add("hidden"); $("#stopCam")?.classList.add("hidden");
}

function capture() {
  const video = $("#camera"), canvas = $("#snap");
  canvas.width = video.videoWidth || 640; canvas.height = video.videoHeight || 480;
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.classList.remove("hidden");
  $("#scanText").value = "ภาพถูกบันทึกแล้ว: โปรดตรวจข้อความ OCR หรือพิมพ์ข้อมูลเพื่อส่งคำนวณ";
  saveHistory({ drug: "Camera scan", dose: 0, weight: 0, result: "captured", source: "camera" });
}

function handleFile(file) {
  if (!file) return;
  const box = $("#fileResult"); box.classList.remove("hidden");
  box.innerHTML = `<strong>${file.name}</strong><br><span class="small">กำลังอ่านไฟล์...</span>`;
  if (/\.(csv|tsv)$/i.test(file.name)) {
    file.text().then(text => {
      const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 6);
      $("#scanText").value = lines.join("\n");
      box.innerHTML = `<strong>นำเข้า CSV/TSV แล้ว</strong><br><span>${lines.length} แถวแรกถูกส่งไปช่อง AI</span>`;
    });
  } else if (/\.(xlsx|xls)$/i.test(file.name)) {
    box.innerHTML = `<strong>รับไฟล์ Excel แล้ว</strong><br><span>เดโมนี้บันทึกไฟล์และพร้อมส่งต่อ backend/SheetJS สำหรับอ่าน sheet จริง</span>`;
    $("#scanText").value = `ไฟล์ Excel: ${file.name}\nกรุณาตรวจรายการยาและส่งเข้าคำนวณ`;
  } else if (/image\//.test(file.type)) {
    const reader = new FileReader();
    reader.onload = () => { box.innerHTML = `<img class="preview" src="${reader.result}" alt="prescription preview"><p>อัปโหลดรูปสำเร็จ พิมพ์/ตรวจข้อความ OCR ก่อนส่งคำนวณ</p>`; $("#scanText").value = `รูปใบสั่งยา: ${file.name}\nพิมพ์ข้อความที่อ่านได้ หรือเชื่อม OCR backend ใน production`; };
    reader.readAsDataURL(file);
  }
  saveHistory({ drug: "File upload", dose: 0, weight: 0, result: file.name, source: "upload" });
}

function saveHistory(item) {
  store.history = [{ ...item, time: new Date().toLocaleString("th-TH") }, ...store.history].slice(0, 80);
}

function updateUser(mutator) {
  const users = store.users, idx = users.findIndex(u => u.email === currentUser().email);
  mutator(users[idx]); store.users = users; toast("บันทึกแล้ว"); renderApp();
}

function toast(text) {
  const el = document.createElement("div");
  el.textContent = text; el.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:99;background:#08233d;color:white;padding:12px 16px;border-radius:999px;box-shadow:0 10px 30px #0004;font-weight:800";
  document.body.appendChild(el); setTimeout(() => el.remove(), 2400);
}

function $$(selector, root = document) { return [...root.querySelectorAll(selector)]; }
init();
