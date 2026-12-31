{
const UPI_ID = "9657239410@ptsbi"; // your UPI ID for payment QR codes
const API = "https://script.google.com/macros/s/AKfycbz2Aq3wUEVoatHPMGL1TROcI6U9WRff26xFwNLDFUy47MLbQkZ69LglGisyTgsy2bYlRA/exec";
const PRICES = [["Shirt",22],["Trouser / jeans",22],["T-shirt",18],["Kurta",25],["Kids wear",15],["Dupatta",15],["Salwar suit",50],["Cotton saree",65],["Silk saree",120],["Bedsheet, single",35],["Bedsheet, double",50],["Blazer / coat",100],["Lehenga",250],["Gift box",20]];
const ST = {NEW:"New booking",SCHEDULED:"Pickup scheduled",PICKED:"Picked up",PRESSING:"Pressing",READY:"Ready for delivery",OUT:"Out for delivery",UNPAID:"Delivered, unpaid",PAID:"Paid / closed",CANCELLED:"Cancelled",COMPLAINT:"Complaint"};
const KEY = Object.fromEntries(Object.entries(ST).map(([k,v]) => [v,k]));
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const store = { get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k){ try { localStorage.removeItem(k); } catch {} } };
// Each page is for one role: /presser/, /delivery/, /admin/. app.html has no role and accepts everyone.
const ROLE = document.body.dataset.role || "";
const UKEY = ROLE ? "cc_user_" + ROLE.toLowerCase() : "cc_user";
const PAGE = { Presser: "presser", Delivery: "delivery", Admin: "admin" };
const roleName = r => r === "Delivery" ? "Delivery partner" : r;
const loginId = n => { const t = String(n ?? "").normalize("NFC").toLowerCase(); return t.replace(/[^\p{L}\p{M}\p{N}]/gu, "") || t.trim(); };
let S = { user: store.get(UKEY), orders: [], staff: [], tab: null, q: "", f: "", upi: UPI_ID };
fetch(API, { method: "POST", body: JSON.stringify({ action: "config" }) }).then(r => r.json()).then(j => { if (j.ok && j.upi && !/yourname/.test(j.upi) && !UPI_ID) S.upi = j.upi; }).catch(() => {});
const upiLink = (amt, note) => `upi://pay?pa=${encodeURIComponent(S.upi)}&pn=Clothcare&am=${amt}&cu=INR&tn=${encodeURIComponent(note)}`;
const qrBlock = (amt, note) => { if (!S.upi || !(amt > 0)) return ""; try { const q = qrcode(0, "M"); q.addData(upiLink(amt, note)); q.make(); return `<div style="text-align:center;background:#fff;border:2px solid var(--green);border-radius:16px;padding:12px"><div style="width:220px;margin:0 auto" role="img" aria-label="UPI QR code">${q.createSvgTag({ cellSize: 5, margin: 2, scalable: true })}</div><b style="font-size:18px">Scan to pay ₹${amt}</b><div class="mut">${esc(S.upi)} · Ref ${esc(note)}</div><div class="mut">Check the payment arrived in your UPI app before choosing UPI.</div></div>`; } catch { return ""; } };

async function call(action, extra = {}) {
  const res = await fetch(API, { method: "POST", body: JSON.stringify({ action, token: S.user?.token, ...extra }) });
  const j = await res.json();
  if (!j.ok) { if (/log in again|access has been removed/i.test(j.error)) logout(); throw new Error(j.error || "Something went wrong"); }
  return j;
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); }
function fmtDate(s) { if (/^\d{5}$/.test(String(s))) { const d = new Date(Date.UTC(1899,11,30) + Number(s)*864e5); return d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}); } if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || ""; const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"}); }
function today(off = 0) { const d = new Date(); d.setDate(d.getDate()+off); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function logout() { store.del(UKEY); S.user = null; render(); }

// ---------- LOGIN ----------
function loginView() {
  $("who").innerHTML = "";
  $("tabs")?.remove();
  $("app").innerHTML = `<form class="login" id="lf"><h1>${ROLE ? esc(roleName(ROLE)) + " login" : "Staff login"}</h1><p class="mut">Enter the login ID and PIN the admin gave you.</p>
  <label>Login ID<input id="uid" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="next" value="${esc(store.get(UKEY + "_id") || "")}"></label>
  <label>PIN<span class="pinrow"><input id="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" enterkeyhint="go"><button type="button" class="btn l" id="sh" aria-pressed="false">Show</button></span></label>
  <p class="err" id="le" aria-live="polite"></p><button class="btn" id="lb">Log in</button></form>`;
  $("sh").addEventListener("click", () => { const on = $("pin").type === "password"; $("pin").type = on ? "text" : "password"; $("sh").textContent = on ? "Hide" : "Show"; $("sh").setAttribute("aria-pressed", on); });
  $("lf").addEventListener("submit", async e => {
    e.preventDefault(); $("le").textContent = "";
    const id = loginId($("uid").value), pin = $("pin").value.trim();
    if (!id || !pin) { $("le").textContent = "Enter your login ID and PIN."; return; }
    $("lb").disabled = true; $("lb").textContent = "Logging in…";
    try {
      const j = await call("login", { pin, id });
      if (loginId(j.name) !== id) throw new Error("Login ID or PIN is wrong.");
      if (ROLE && j.role !== ROLE) { $("le").innerHTML = `This login is for ${esc(roleName(j.role))}. <a href="../${PAGE[j.role]}/">Open the ${esc(roleName(j.role))} page</a>`; $("lb").disabled = false; $("lb").textContent = "Log in"; return; }
      S.user = { token: j.token, name: j.name, role: j.role, rates: j.rates }; store.set(UKEY, S.user); store.set(UKEY + "_id", $("uid").value.trim()); S.tab = null; S.orders = []; render();
    } catch (err) { $("le").textContent = /fetch|network|load failed/i.test(err.message) ? "No internet. Check your connection and try again." : err.message; $("lb").disabled = false; $("lb").textContent = "Log in"; }
  });
}

// ---------- AUTO ASSIGN (same rules as AutoAssign.gs) ----------
// Next person = least work for that pickup day, then least work in the last 7 days, then list order.
// Riders are compared by orders, pressers by pieces, because that is how each is paid.
const pcsOf = o => Number(o.pieces) || Number((String(o.piecesApprox || "").match(/\d+/) || [])[0]) || 10;
const idDay = o => { const m = String(o.id).match(/^CC-(\d\d)(\d\d)(\d\d)/); return m ? Date.UTC(2000 + +m[1], m[2] - 1, +m[3]) / 864e5 : 0; };
function nextPerson(role, o, orders, staff, exclude) {
  const field = role === "Presser" ? "presser" : "deliveryBy";
  const names = staff.filter(s => s.active && s.role === role && s.name !== exclude).map(s => s.name);
  if (!names.length) return "";
  const live = orders.filter(x => x.id !== o.id && x.status !== "Cancelled" && x[field]);
  // Same customer, same day and slot: keep one rider for both orders.
  if (role === "Delivery" && o.phone) { const same = live.find(x => String(x.phone) === String(o.phone) && x.date === o.date && x.slot === o.slot && names.includes(x[field])); if (same) return same[field]; }
  const work = (n, ok) => live.filter(x => x[field] === n && ok(x)).reduce((t, x) => t + (role === "Presser" ? pcsOf(x) : 1), 0);
  const day = idDay(o);
  return names.map((n, i) => [work(n, x => x.date === o.date), work(n, x => Math.abs(day - idDay(x)) <= 7), i, n])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])[0][3];
}
// What this order still needs. Returns null when nothing has to change.
function autoPlan(o, orders, staff) {
  const working = n => !!n && staff.some(s => s.active && s.name === n);
  const beforePickup = o.status === "New booking" || o.status === "Pickup scheduled";
  const beforePress = beforePickup || o.status === "Picked up";
  const beforeDrop = beforePress || o.status === "Pressing" || o.status === "Ready for delivery";
  if (!beforeDrop) return null;
  const w = { pickupBy: o.pickupBy || "", presser: o.presser || "", deliveryBy: o.deliveryBy || "" };
  if (beforePickup && !working(w.pickupBy)) w.pickupBy = working(w.deliveryBy) ? w.deliveryBy : nextPerson("Delivery", o, orders, staff) || w.pickupBy;
  if (!working(w.deliveryBy)) w.deliveryBy = working(w.pickupBy) ? w.pickupBy : nextPerson("Delivery", o, orders, staff) || w.deliveryBy;
  if (beforePress && !working(w.presser)) w.presser = nextPerson("Presser", o, orders, staff) || w.presser;
  const confirm = o.status === "New booking" && working(w.pickupBy);
  return confirm || w.pickupBy !== (o.pickupBy || "") || w.presser !== (o.presser || "") || w.deliveryBy !== (o.deliveryBy || "") ? { ...w, confirm } : null;
}
const editData = (o, w) => ({ status: o.status, pickupBy: o.pickupBy || "", deliveryBy: o.deliveryBy || "", presser: o.presser || "", seal: o.seal ?? "", pieces: o.pieces ?? "", amount: o.amount ?? "", paidBy: o.paidBy || "", note: o.note || "", ...w });
const putOrder = n => { const i = S.orders.findIndex(x => x.id === n.id); if (i >= 0) S.orders[i] = { ...S.orders[i], ...n }; };
async function autoAssign() {
  if (S.user?.role !== "Admin" || S.busy || !S.staff.length) return;
  S.busy = true; let done = 0, failed = "";
  try {
    for (const id of S.orders.map(o => o.id)) {
      if ($("dlg").open || !S.user) break; // never change orders under an open form
      let o = S.orders.find(x => x.id === id), w = o && autoPlan(o, S.orders, S.staff);
      if (!w) continue;
      const { confirm, ...who } = w;
      try {
        if (confirm) { o = { ...o, ...(await call("update", { id, step: "confirm", data: { pickupBy: who.pickupBy, deliveryBy: who.deliveryBy } })).order }; putOrder(o); }
        if (["pickupBy","presser","deliveryBy"].some(k => (o[k] || "") !== who[k])) putOrder((await call("update", { id, step: "edit", data: editData(o, who) })).order);
        done++;
      } catch (err) { failed = err.message; if (!/order is now/i.test(failed)) break; }
    }
  } finally { S.busy = false; }
  if (done) { toast(`${done} order${done > 1 ? "s" : ""} assigned automatically`); if (S.user && !$("dlg").open) draw(); }
  else if (failed && !/order is now/i.test(failed)) toast("Could not assign: " + failed);
}

// ---------- LOAD ----------
async function load(quiet) {
  try { const j = await call("orders"); S.orders = j.orders; S.codes = !!j.codes; if (j.staff) S.staff = j.staff; S.loaded = true; if (!S.busy) draw(); autoAssign(); }
  catch (err) { if (!quiet) toast(err.message); }
}

const TABS = {
  Delivery: [["pick","Pickups",o=>o.status===ST.SCHEDULED&&mine(o,"pickupBy")],["drop","Deliveries",o=>(o.status===ST.READY||o.status===ST.OUT)&&mine(o,"deliveryBy")],["due","Payment due",o=>o.status===ST.UNPAID&&mine(o,"deliveryBy")],["earn","My earnings"],["train","🎓 Training"]],
  Presser: [["todo","To press",o=>o.status===ST.PICKED&&mine(o,"presser")],["doing","Pressing",o=>o.status===ST.PRESSING&&mine(o,"presser")],["earn","My earnings"],["train","🎓 Training"]],
  Admin: [["dash","Dashboard"],["new","Upcoming pickups",o=>o.status===ST.NEW||o.status===ST.SCHEDULED],["all","All orders"],["plans","Plans"],["pay","Staff pay"],["staff","Staff"],["cx","Customers"],["train","🎓 Academy"]]
};

function render() {
  if (!S.user) return loginView();
  $("who").innerHTML = `${esc(S.user.name)}<small>${esc(S.user.role)} · <button id="lo" style="background:none;border:0;color:#b9c3e6;text-decoration:underline;padding:0;font-size:12px">Log out</button></small>`;
  $("lo").addEventListener("click", logout);
  S.tab = S.tab || TABS[S.user.role][0][0];
  $("app").innerHTML = `<div class="tabs n${TABS[S.user.role].length}" role="tablist" id="tabs"></div><div class="row" style="justify-content:flex-end;margin:-4px 0 8px"><button class="btn l s" id="rf">↻ Refresh</button></div><div id="view"><p class="empty">Loading orders…</p></div>`;
  $("rf").addEventListener("click", () => load());
  load();
}

const mine = (o, field) => S.user.role === "Admin" || !o[field] || o[field] === S.user.name;
function draw() {
  const tabs = TABS[S.user.role];
  $("tabs").innerHTML = tabs.map(([id,label,fn]) => `<button role="tab" aria-selected="${S.tab===id}" data-t="${id}">${label}${fn?`<i>${S.orders.filter(fn).length}</i>`:""}</button>`).join("");
  $("tabs").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { S.tab = b.dataset.t; draw(); }));
  const t = tabs.find(x => x[0] === S.tab);
  const v = $("view");
  if (S.tab === "train") return trainView(v);
  if (S.tab === "earn") return earnView(v);
  if (S.tab === "dash") return dashView(v);
  if (S.tab === "staff") return staffView(v);
  if (S.tab === "pay") return payView(v);
  if (S.tab === "cx") return cxView(v);
  if (S.tab === "plans") return plansView(v);
  if (S.tab === "all") return allView(v);
  let list = S.orders.filter(t[2]);
  if (S.tab === "pick") list.sort((a,b) => String(a.date).localeCompare(String(b.date)) || String(a.slot).localeCompare(String(b.slot)));
  v.innerHTML = list.length ? list.map(card).join("") : `<p class="empty">Nothing here right now.</p>`;
  bindCards(v);
}

// ---------- ORDER CARD ----------
const waHref = o => `https://wa.me/91${o.phone}` + (S.user.role === "Admin" && o.status === ST.SCHEDULED ? `?text=${encodeURIComponent(`Hi ${o.name}, your Clothcare pickup is confirmed for ${fmtDate(o.date)}, ${o.slot}.\nBooking ID: ${o.id}${o.pickupBy ? `\nPickup partner: ${o.pickupBy}` : ""}\nPlease keep your clothes ready. Thank you!`)}` : "");
// Who can still be changed on this order: [field, label, role]
const changeable = o => [["pickupBy","Pickup partner","Delivery",[ST.NEW,ST.SCHEDULED]],["presser","Presser","Presser",[ST.NEW,ST.SCHEDULED,ST.PICKED,ST.PRESSING]],["deliveryBy","Delivery partner","Delivery",[ST.NEW,ST.SCHEDULED,ST.PICKED,ST.PRESSING,ST.READY,ST.OUT]]].filter(x => x[3].includes(o.status));
function card(o) {
  const k = KEY[o.status] || "";
  const r = S.user.role;
  let main = "";
  if (o.status === ST.NEW && r === "Admin") main = `<p class="mut" style="margin:0;flex:1 1 100%">${S.staff.some(s => s.active && s.role === "Delivery") ? "Assigning automatically…" : "No active delivery partner. Add one in the Staff tab."}</p>`;
  if (o.status === ST.SCHEDULED && r !== "Presser") main = `<button class="btn main" data-a="pickedUp" data-id="${esc(o.id)}">Picked up · count items</button>`;
  if (o.status === ST.PICKED && r !== "Delivery") main = `<button class="btn main" data-a="startPressing" data-id="${esc(o.id)}">Start pressing</button>`;
  if (o.status === ST.PRESSING && r !== "Delivery") main = `<button class="btn g main" data-a="ready" data-id="${esc(o.id)}">Packed &amp; sealed</button>`;
  if (o.status === ST.READY && r !== "Presser") main = `<button class="btn main" data-a="outForDelivery" data-id="${esc(o.id)}">Out for delivery</button>`;
  if (o.status === ST.OUT && r !== "Presser") main = `<button class="btn g main" data-a="delivered" data-id="${esc(o.id)}">Delivered</button>`;
  if (o.status === ST.UNPAID && r !== "Presser") main = `<button class="btn g main" data-a="collect" data-id="${esc(o.id)}">Payment received</button>`;
  const showContact = r !== "Presser";
  const pin = (String(o.address).match(/https:\/\/maps\.google\.com\/\?q=[-\d.,]+/) || [])[0];
  const addr = String(o.address).replace(/\s*Location:\s*https:\/\/\S+/, "").trim();
  const maps = pin || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${addr}, ${o.area}, Nagpur`);
  const dropM = String(o.note).match(/Drop:\s*([^|]*)/);
  const dropPin = dropM ? (dropM[1].match(/https:\/\/maps\.google\.com\/\?q=[-\d.,]+/) || [])[0] : "";
  const dropAddr = dropM ? dropM[1].replace(/https:\/\/\S+/, "").trim() : "";
  const dropMaps = dropM ? (dropPin || "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${dropAddr}, Nagpur`)) : "";
  const deliveryStage = [ST.READY, ST.OUT, ST.UNPAID].includes(o.status);
  return `<div class="card">
    <div class="top"><div><h3>${esc(o.name)} </h3><div class="mut" style="white-space:nowrap;font-weight:600">${esc(o.id)}</div>
      <div class="mut">${esc(fmtDate(o.date))} · ${esc(o.slot)}${o.area?` · ${esc(o.area)}`:""}</div></div>
      <span class="chip ${k}">${esc(o.status)}</span></div>
    ${showContact && addr ? `<div style="margin-top:6px">${esc(addr)}${pin ? ` <span class="chip PAID">📍 pin shared</span>` : ""}</div>` : ""}
    ${showContact && dropM ? `<div class="mut">Deliver to: ${esc(dropAddr || "see map")}${dropPin ? " · pin shared" : ""}</div>` : ""}
    <div class="mut" style="margin-top:4px">${esc(o.service)}${o.pieces?` · <b>${esc(o.pieces)} pcs</b>`:o.piecesApprox?` · approx ${esc(o.piecesApprox)}`:""}${o.amount!==""&&o.amount!=null?` · ₹${esc(o.amount)}`:""}${o.seal?` · Seal ${esc(o.seal)}`:""}</div>
    ${o.code && r !== "Delivery" ? `<div class="code"><span>Customer code</span><b>${esc(o.code)}</b>${r === "Presser" && [ST.PICKED, ST.PRESSING].includes(o.status) ? "<em>Write it on the parcel sticker</em>" : ""}${o.codeCheck ? `<em>${esc(o.codeCheck)}</em>` : ""}</div>` : ""}
    ${o.items ? `<div class="mut">${esc(o.items)}</div>` : ""}
    ${o.plan ? `<div style="margin-top:4px"><span class="chip PAID">${esc(o.plan)}</span></div>` : ""}
    ${o.note ? `<div class="mut">Note: ${esc(o.note)}</div>` : ""}
    ${r === "Admin" ? `<div class="team"><span>Pickup<b>${esc(o.pickupBy||"Not assigned")}</b></span><span>Presser<b>${esc(o.presser||"Not assigned")}</b></span><span>Delivery<b>${esc(o.deliveryBy||"Not assigned")}</b></span></div>` : ""}
    <div class="acts">${main}
      ${showContact && o.phone ? `<a class="btn l s" href="tel:+91${esc(o.phone)}">Call</a><a class="btn l s" href="${esc(waHref(o))}" target="_blank" rel="noopener">${r === "Admin" && o.status === ST.SCHEDULED ? "Send confirmation" : "WhatsApp"}</a>` : ""}
      ${showContact && o.address && !(deliveryStage && dropM) ? `<a class="btn l s" href="${esc(maps)}" target="_blank" rel="noopener">${pin ? "Map (exact pin)" : "Map"}</a>` : ""}
      ${showContact && dropM && (deliveryStage || r === "Admin") ? `<a class="btn l s" href="${esc(dropMaps)}" target="_blank" rel="noopener">Delivery map</a>` : ""}
      ${S.upi && Number(o.amount) > 0 && [ST.PICKED, ST.PRESSING, ST.READY, ST.OUT, ST.UNPAID].includes(o.status) && r !== "Presser" ? `<button class="btn l s" data-a="qr" data-id="${esc(o.id)}">Payment QR</button>` : ""}
      ${r === "Admin" && changeable(o).length ? `<button class="btn l s" data-a="team" data-id="${esc(o.id)}">Change staff</button>` : ""}
      ${r === "Admin" ? `<button class="btn l s" data-a="edit" data-id="${esc(o.id)}">Edit</button>` : ""}
    </div></div>`;
}
function bindCards(root) { root.querySelectorAll("[data-a]").forEach(b => b.addEventListener("click", () => action(b.dataset.a, S.orders.find(o => o.id === b.dataset.id)))); }

// ---------- ACTIONS ----------
function dialog(html, onSubmit) {
  $("dlgBody").innerHTML = `<form id="df" style="display:grid;gap:12px">${html}<p class="err" id="de" aria-live="polite"></p><div class="row"><button type="button" class="btn l" id="dc" style="flex:1">Cancel</button><button class="btn" id="ds" style="flex:2">Save</button></div></form>`;
  $("dc").addEventListener("click", () => $("dlg").close());
  $("df").addEventListener("submit", async e => { e.preventDefault(); $("ds").disabled = true; $("ds").textContent = "Saving…"; $("de").textContent = ""; try { await onSubmit(); } catch (err) { if (/order is now/i.test(err.message)) { $("dlg").close(); toast("This order was already updated. The list is refreshed."); load(true); return; } $("de").textContent = err.message; $("ds").disabled = false; $("ds").textContent = "Save"; } });
  $("dlg").showModal();
}
async function send(o, step, data = {}) {
  const j = await call("update", { id: o.id, step, data });
  const i = S.orders.findIndex(x => x.id === o.id); if (i >= 0) S.orders[i] = j.order;
  if (j.wa) {
    $("dlgBody").innerHTML = `<h2>Done: ${esc(j.order.status)}</h2><p class="mut" style="margin:0">Send the customer their WhatsApp update.</p>
      <a class="btn g" href="${esc(j.wa)}" target="_blank" rel="noopener" id="wa">Send WhatsApp update</a><button class="btn l" id="ok">Close</button>`;
    if (!$("dlg").open) $("dlg").showModal();
    $("wa").addEventListener("click", () => setTimeout(() => $("dlg").close(), 400));
    $("ok").addEventListener("click", () => $("dlg").close());
  } else { $("dlg").close(); toast(`${o.id}: ${j.order.status}`); }
  load(true); draw();
}
const staffOpts = (role, sel) => `<option value="">Not assigned</option>` + S.staff.filter(s => s.active && (s.role === role || s.role === "Admin")).map(s => `<option value="${esc(s.name)}" ${s.name===sel?"selected":""}>${esc(s.name)}</option>`).join("");

function action(a, o) {
  if (!o) return;
  if (a === "team") {
    const rows = changeable(o);
    dialog(`<h2>Change staff</h2><p class="mut" style="margin:0">${esc(o.name)} · ${esc(o.id)}. Tap Remove to give the work to the next person in turn, or choose someone yourself.</p>` + rows.map(([k,l,role]) => `<div><label for="t_${k}">${l}</label><div class="pick"><select id="t_${k}">${staffOpts(role, o[k])}</select><button type="button" class="btn l" data-rm="${k}" aria-label="Remove ${l}">Remove</button></div></div>`).join(""),
      async () => { const w = {}; rows.forEach(([k]) => { w[k] = $("t_"+k).value; }); if (o.status === ST.NEW) { if (!w.pickupBy) throw new Error("Choose a pickup partner"); o = { ...o, ...(await call("update", { id: o.id, step: "confirm", data: { pickupBy: w.pickupBy, deliveryBy: w.deliveryBy || w.pickupBy } })).order }; w.deliveryBy = w.deliveryBy || w.pickupBy; } putOrder((await call("update", { id: o.id, step: "edit", data: editData(o, w) })).order); $("dlg").close(); toast("Staff changed"); draw(); load(true); });
    $("dlgBody").querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.rm, role = rows.find(x => x[0] === k)[2], now = $("t_"+k).value, n = nextPerson(role, o, S.orders, S.staff, now);
      if (!n) { $("de").textContent = `There is no other active ${role === "Presser" ? "presser" : "delivery partner"}. Add one in the Staff tab first.`; return; }
      $("de").textContent = ""; $("t_"+k).value = n;
    }));
    return;
  }
  if (a === "pickedUp") {
    const qty = PRICES.map(() => 0);
    const pre = (String(o.note).match(/Items:\s*([^|]*)/) || [])[1] || "";
    pre.split(",").forEach(part => { const m = part.trim().match(/^(.*) x(\d+)$/); if (m) { const i = PRICES.findIndex(([n]) => n === m[1].trim()); if (i >= 0) qty[i] = +m[2]; } });
    dialog(`<h2>Count items · ${esc(o.name)}</h2><div class="items">${PRICES.map(([n,p],i) => `<div class="item"><span>${esc(n)} <span class="mut">₹${p}</span></span><span class="step"><button type="button" data-m="${i}" aria-label="Less ${esc(n)}">−</button><output id="q${i}">0</output><button type="button" data-p="${i}" aria-label="More ${esc(n)}">+</button></span></div>`).join("")}</div>
      <div class="tot"><span id="tp">0 pieces</span><span id="ta">₹0</span></div><label>Amount to charge (₹)<input id="amt" type="number" inputmode="numeric" min="0"></label>`,
      () => { const pcs = qty.reduce((a,b) => a+b, 0); if (!pcs) throw new Error("Add at least one item"); return send(o, "pickedUp", { pieces: pcs, amount: $("amt").value, items: PRICES.map(([n],i) => qty[i] ? `${n} x${qty[i]}` : "").filter(Boolean).join(", ") }); });
    const upd = () => { const pcs = qty.reduce((a,b) => a+b, 0), amt = qty.reduce((s,q,i) => s + q*PRICES[i][1], 0); qty.forEach((q,i) => $("q"+i).textContent = q); $("tp").textContent = `${pcs} pieces`; $("ta").textContent = `₹${amt}`; $("amt").value = amt; };
    $("dlgBody").querySelectorAll("[data-p]").forEach(b => b.addEventListener("click", () => { qty[b.dataset.p]++; upd(); }));
    if (pre) { upd(); $("dlgBody").querySelector(".items").insertAdjacentHTML("beforebegin", `<p class="mut" style="margin:0">Filled from the customer's booking. Check and correct the count.</p>`); }
    $("dlgBody").querySelectorAll("[data-m]").forEach(b => b.addEventListener("click", () => { qty[b.dataset.m] = Math.max(0, qty[b.dataset.m]-1); upd(); }));
    return;
  }
  if (a === "qr") { $("dlgBody").innerHTML = `<h2>${esc(o.name)} · ${esc(o.id)}</h2>${qrBlock(Number(o.amount), o.id)}<button class="btn l" id="ok">Close</button>`; $("dlg").showModal(); $("ok").addEventListener("click", () => $("dlg").close()); return; }
  if (a === "startPressing") return send(o, "startPressing").catch(err => toast(err.message));
  if (a === "outForDelivery") return send(o, "outForDelivery").catch(err => toast(err.message));
  if (a === "ready") return dialog(`<h2>Packed &amp; sealed · ${esc(o.id)}</h2><p class="mut" style="margin:0">${esc(o.pieces)} pieces. Check the count, pack and put the seal tag on.</p><label>Seal tag number<input id="seal" inputmode="numeric" required></label>
    ${S.codes ? `<label>Customer code on the parcel sticker<input id="pcode" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="4 digits" required autocomplete="off"></label>
    <p class="mut" style="margin:0;font-size:13px">Type the 4-digit code from the sticker. It must match this customer.</p>` : ""}`,
    () => { if (S.codes && !/^\d{4}$/.test($("pcode").value.trim())) throw new Error("Enter the 4-digit customer code from the sticker"); return send(o, "ready", { seal: $("seal").value, code: S.codes ? $("pcode").value.trim() : "" }); });
  if (a === "delivered" || a === "collect") {
    let pay = "";
    dialog(`<h2>${a === "delivered" ? "Delivered" : "Payment received"} · ${esc(o.name)}</h2><p class="mut" style="margin:0">Amount: <b>₹${esc(o.amount)}</b>${o.seal?` · Seal ${esc(o.seal)}`:""}</p>
      ${a === "delivered" && S.codes ? `<label>Customer's 4-digit Clothcare code<input id="dcode" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="Ask the customer" autocomplete="off" ${S.user.role === "Admin" ? "" : "required"}></label>
      <p class="mut" style="margin:0;font-size:13px">Ask the customer for their code after they check the seal. Don't leave without it.</p>
      ${S.user.role === "Admin" ? `<label class="mut" style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="dov" style="width:auto"> Admin: mark delivered without the code</label>` : ""}` : ""}
      ${qrBlock(Number(o.amount), o.id)}<div class="choice">${["UPI","Cash","Monthly plan"].concat(a === "delivered" ? ["Unpaid"] : []).map(p => `<button type="button" class="btn l" data-pay="${p}">${p === "Unpaid" ? "Not paid yet" : p}</button>`).join("")}</div>
      ${a === "delivered" ? `<label>Customer's rating (optional)<div class="stars">${[1,2,3,4,5].map(n => `<button type="button" class="btn l" data-rate="${n}">${n}★</button>`).join("")}</div></label>` : ""}`,
      () => {
        if (!pay) throw new Error("Choose how the customer paid");
        if (a !== "delivered") return send(o, a, { paidBy: pay });
        const code = S.codes ? $("dcode").value.trim() : "", ov = $("dov") && $("dov").checked;
        if (S.codes && !ov && !/^\d{4}$/.test(code)) throw new Error("Enter the customer's 4-digit code");
        return send(o, a, { paidBy: pay, code, override: ov, rating: rate });
      });
    let rate = "";
    $("dlgBody").querySelectorAll("[data-rate]").forEach(b => b.addEventListener("click", () => { rate = +b.dataset.rate; $("dlgBody").querySelectorAll("[data-rate]").forEach(x => { x.className = "btn " + (+x.dataset.rate <= rate ? "" : "l"); }); }));
    $("dlgBody").querySelectorAll("[data-pay]").forEach(b => b.addEventListener("click", () => { pay = b.dataset.pay; $("dlgBody").querySelectorAll("[data-pay]").forEach(x => { x.className = "btn " + (x === b ? "" : "l"); }); }));
    return;
  }
  if (a === "edit") return dialog(`<h2>Edit · ${esc(o.id)}</h2>
    <label>Status<select id="es">${Object.values(ST).map(s => `<option ${s===o.status?"selected":""}>${s}</option>`).join("")}</select></label>
    <div class="choice"><label>Pickup partner<select id="ep">${staffOpts("Delivery", o.pickupBy)}</select></label><label>Delivery partner<select id="ed">${staffOpts("Delivery", o.deliveryBy)}</select></label></div>
    <div class="choice"><label>Presser<select id="epr">${staffOpts("Presser", o.presser)}</select></label><label>Seal no.<input id="esl" value="${esc(o.seal)}"></label></div>
    <div class="choice"><label>Pieces<input id="epc" type="number" value="${esc(o.pieces)}"></label><label>Amount (₹)<input id="eam" type="number" value="${esc(o.amount)}"></label></div>
    <label>Paid by<select id="epb"><option value="">-</option>${["UPI","Cash","Monthly plan"].map(p => `<option ${p===o.paidBy?"selected":""}>${p}</option>`).join("")}</select></label>
    <label>Note<input id="ent" value="${esc(o.note)}"></label>`,
    () => send(o, "edit", { status: $("es").value, pickupBy: $("ep").value, deliveryBy: $("ed").value, presser: $("epr").value, seal: $("esl").value, pieces: $("epc").value, amount: $("eam").value, paidBy: $("epb").value, note: $("ent").value }));
}

// ---------- VIEWS ----------
const ACADEMY = "/academy/", COACH = "https://claude.ai/artifact/XUSTkiEE3gVxMwebr4AvEw#coach";
function trainView(v) {
  const r = { Admin: "admin", Delivery: "delivery", Presser: "presser" }[S.user.role] || "";
  const what = { Admin: "एडमिन पोर्टल गाइड", Delivery: "डिलीवरी ऐप गाइड + पिकअप-डिलीवरी ट्रेनिंग", Presser: "प्रेसर ऐप गाइड + क्वालिटी प्रेस SOP" }[S.user.role] || "";
  try { localStorage.setItem("cc_staff_name", JSON.stringify({ name: S.user.name, role: r })); } catch {}
  v.innerHTML = `<div class="card train"><h3>Clothcare Academy</h3><p>हिंदी वीडियो, छोटा क्विज़ और सर्टिफ़िकेट। आपकी ट्रेनिंग: ${esc(what)}।</p><a class="btn" href="${ACADEMY}#${r}">ट्रेनिंग शुरू करें</a></div>
    <div class="card"><h3>AI कोच से प्रैक्टिस</h3><p class="mut" style="margin:4px 0 10px">सवाल पूछें या ग्राहक से बातचीत की रोल-प्ले करें। Claude अकाउंट से खुलता है।</p><a class="btn l" href="${COACH}" target="_blank" rel="noopener">AI कोच खोलें ↗</a></div>
    ${S.user.role === "Admin" ? `<div class="card"><h3>सभी रोल की ट्रेनिंग</h3><div class="acts">${[["sales","सेल्स"],["delivery","डिलीवरी"],["presser","प्रेसर"],["admin","एडमिन"]].map(([k,n]) => `<a class="btn l s" href="${ACADEMY}#${k}">${n}</a>`).join("")}</div><p class="mut" style="margin-top:8px">नए साथी को लिंक भेजें, जैसे सेल्स के लिए: clothcare.shop/academy/#sales</p></div>` : ""}`;
}
async function earnView(v) {
  v.innerHTML = `<p class="empty">Loading…</p>`;
  try {
    const j = await call("earnings");
    const unit = j.unit === "pieces" ? "pieces pressed" : "orders delivered";
    v.innerHTML = `<div class="kpis"><div class="kpi"><b>${j.today}</b><span>${unit} today</span></div><div class="kpi"><b>${j.count}</b><span>${unit} in ${esc(j.month)}</span></div><div class="kpi"><b style="color:var(--green)">₹${j.amount.toLocaleString("en-IN")}</b><span>earned this month</span></div>${j.cashToday!=null?`<div class="kpi"><b>₹${j.cashToday}</b><span>cash collected today (hand over to admin)</span></div>`:""}</div>
      <p class="mut">Rate: ${j.unit === "pieces" ? `₹${S.user.rates?.presser ?? 6.5} per piece` : `₹${S.user.rates?.delivery ?? 40} per order delivered`}. Final pay is confirmed by the admin.</p>`;
  } catch (err) { v.innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
}
function dashView(v) {
  const o = S.orders, cnt = s => o.filter(x => x.status === s).length;
  const t = today(), tm = today(1);
  const paid = o.filter(x => x.status === ST.PAID), due = o.filter(x => x.status === ST.UNPAID);
  const sum = a => a.reduce((s,x) => s + (Number(x.amount) || 0), 0);
  const kp = [["New bookings", cnt(ST.NEW), ""],["Pickups today", o.filter(x => x.date === t && [ST.NEW,ST.SCHEDULED].includes(x.status)).length, ""],["Pickups tomorrow", o.filter(x => x.date === tm && [ST.NEW,ST.SCHEDULED].includes(x.status)).length, ""],
    ["At the hub", cnt(ST.PICKED)+cnt(ST.PRESSING)+cnt(ST.READY), ""],["Out for delivery", cnt(ST.OUT), ""],["Payment due", "₹"+sum(due).toLocaleString("en-IN"), "var(--coral)"],["Collected", "₹"+sum(paid).toLocaleString("en-IN"), "var(--green)"],["Complaints", cnt(ST.COMPLAINT), cnt(ST.COMPLAINT) ? "var(--coral)" : ""]];
  v.innerHTML = `<div class="kpis">${kp.map(([l,n,c]) => `<div class="kpi"><b style="${c?`color:${c}`:""}">${n}</b><span>${l}</span></div>`).join("")}</div>
    <div class="card"><h3 style="margin-bottom:8px">Orders by status</h3>${Object.values(ST).map(s => { const n = cnt(s), w = o.length ? Math.round(n/o.length*100) : 0; return `<div class="row" style="margin:4px 0"><span style="width:140px;font-size:13.5px">${s}</span><div style="flex:1;background:var(--bg);border-radius:6px;height:12px"><div style="width:${w}%;background:var(--blue);height:12px;border-radius:6px"></div></div><b style="width:30px;text-align:right">${n}</b></div>`; }).join("")}</div>`;
}
function allView(v) {
  v.innerHTML = `<div class="bar"><input id="q" placeholder="Search name, phone, ID, area" value="${esc(S.q)}"><select id="fs"><option value="">All statuses</option>${Object.values(ST).map(s => `<option ${s===S.f?"selected":""}>${s}</option>`).join("")}</select></div><div id="list"></div>`;
  const run = () => { S.q = $("q").value; S.f = $("fs").value; const q = S.q.toLowerCase(); const list = S.orders.filter(o => (!S.f || o.status === S.f) && (!q || [o.name,o.phone,o.id,o.area].join(" ").toLowerCase().includes(q))).slice(0, 150);
    $("list").innerHTML = list.length ? list.map(card).join("") : `<p class="empty">No orders match.</p>`; bindCards($("list")); };
  $("q").addEventListener("input", run); $("fs").addEventListener("change", run); run();
}
// ---------- CUSTOMER EXPERIENCE & RETENTION (admin) ----------
function cxView(v) {
  const live = S.orders.filter(o => o.phone && o.status !== ST.CANCELLED);
  const done = live.filter(o => o.status === ST.UNPAID || o.status === ST.PAID);
  const by = {};
  live.forEach(o => { const c = by[o.phone] || (by[o.phone] = { phone: o.phone, name: o.name, code: o.code, orders: 0, spent: 0, ratings: [], first: o.date, last: o.date, complaints: 0 });
    c.orders++; c.name = o.name || c.name; c.code = o.code || c.code;
    if (o.status === ST.PAID || o.status === ST.UNPAID) c.spent += Number(o.amount) || 0;
    if (Number(o.rating) > 0) c.ratings.push(Number(o.rating));
    if (o.status === ST.COMPLAINT) c.complaints++;
    if (String(o.date) < String(c.first)) c.first = o.date; if (String(o.date) > String(c.last)) c.last = o.date; });
  const cs = Object.values(by), n = cs.length;
  const today = new Date(); const ago = d => { const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Math.floor((today - new Date(+m[1], +m[2] - 1, +m[3])) / 864e5) : 999; };
  const repeat = cs.filter(c => c.orders >= 2).length;
  const eligible = cs.filter(c => ago(c.first) >= 30), kept = eligible.filter(c => c.orders >= 2 && ago(c.last) <= 30);
  const active = cs.filter(c => ago(c.last) <= 30).length, risk = cs.filter(c => ago(c.last) > 30 && ago(c.last) < 999);
  const rs = live.map(o => Number(o.rating)).filter(x => x > 0), avg = rs.length ? (rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(1) : "–";
  const comp = live.filter(o => o.status === ST.COMPLAINT).length;
  const verified = done.filter(o => /^Verified/.test(o.codeCheck || "")).length;
  const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "–";
  const rev = cs.reduce((a, c) => a + c.spent, 0);
  const dist = [5,4,3,2,1].map(k => [k, rs.filter(x => x === k).length]);
  const tag = c => c.complaints ? ["Complaint", "COMPLAINT"] : ago(c.last) > 30 ? ["At risk", "UNPAID"] : c.orders >= 2 ? ["Repeat", "PAID"] : ["New", "NEW"];
  const back = c => `https://wa.me/91${c.phone}?text=${encodeURIComponent(`Hi ${c.name || ""}, we miss you at Clothcare! Book your next pickup at clothcare.shop and we'll press your clothes within 24 hours. Your Clothcare code stays ${c.code || "the same"}.`)}`;
  const stat = (b, l, s) => `<div class="kpi"><b>${b}</b><span>${l}</span>${s ? `<div class="mut" style="font-size:11.5px;line-height:1.35;margin-top:2px">${s}</div>` : ""}</div>`;
  v.innerHTML = `<div class="kpis">
      ${stat(n, "Customers", `${active} ordered in last 30 days`)}${stat(pct(repeat, n), "Repeat rate", `${repeat} ordered 2+ times`)}
      ${stat(pct(kept.length, eligible.length), "30-day retention", eligible.length ? `${kept.length} of ${eligible.length} customers older than 30 days still ordering` : "Shows after your first month")}
      ${stat(avg, "Average rating", `${rs.length} ratings`)}${stat(pct(comp, live.length), "Complaint rate", `${comp} complaints`)}
      ${stat(pct(verified, done.length), "Deliveries code-verified", `${verified} of ${done.length}`)}
      ${stat(n ? (live.length / n).toFixed(1) : "–", "Orders per customer")}${stat(n ? "₹" + Math.round(rev / n) : "–", "Revenue per customer")}</div>
    <div class="card"><h3>Ratings</h3>${dist.map(([k, c]) => `<div class="row"><span style="width:34px">${k}★</span><div class="bar" style="flex:1"><i style="width:${rs.length ? c / rs.length * 100 : 0}%"></i></div><span style="width:30px;text-align:right">${c}</span></div>`).join("")}
      <p class="mut" style="margin:8px 0 0;font-size:13px">Delivery partners record the customer's rating when they deliver.</p></div>
    ${risk.length ? `<div class="card"><h3>Win back: ${risk.length} customer${risk.length > 1 ? "s" : ""} with no order in 30+ days</h3>${risk.slice(0, 20).map(c => `<div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding:8px 0"><span>${esc(c.name)} · ${esc(c.phone)}<br><span class="mut">Last order ${esc(fmtDate(c.last))}</span></span><a class="btn l s" href="${back(c)}" target="_blank" rel="noopener">WhatsApp</a></div>`).join("")}</div>` : ""}
    <div class="card"><h3>All customers</h3><input id="cq" placeholder="Search name, phone or code" style="margin:6px 0 10px"><div id="cl"></div></div>
    <p class="mut" style="font-size:13px">Based on the latest ${S.orders.length} orders. Cancelled orders are not counted.</p>`;
  const draw = () => { const q = $("cq").value.trim().toLowerCase();
    $("cl").innerHTML = cs.filter(c => !q || [c.name, c.phone, c.code].join(" ").toLowerCase().includes(q)).sort((a, b) => String(b.last).localeCompare(String(a.last))).slice(0, 200).map(c => { const [tl, tk] = tag(c);
      return `<div style="border-top:1px solid var(--line);padding:8px 0"><div class="row" style="justify-content:space-between"><b>${esc(c.name || "-")}</b><span class="chip ${tk}">${tl}</span></div>
        <div class="mut">${esc(c.phone)} · code <b>${esc(c.code || "–")}</b> · ${c.orders} order${c.orders > 1 ? "s" : ""} · ₹${c.spent} · last ${esc(fmtDate(c.last))}${c.ratings.length ? ` · ${(c.ratings.reduce((a, b) => a + b, 0) / c.ratings.length).toFixed(1)}★` : ""}</div></div>`; }).join("") || `<p class="empty">No customers yet.</p>`; };
  $("cq").addEventListener("input", draw); draw();
}

async function payView(v) {
  v.innerHTML = `<p class="empty">Loading…</p>`;
  try { const j = await call("earnings");
    v.innerHTML = j.staff.length ? `<p class="mut">This month, from completed work in the Orders tab.</p><div style="overflow-x:auto"><table><thead><tr><th>Staff</th><th>Role</th><th>Work done</th><th>Pay</th></tr></thead><tbody>${j.staff.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.role)}</td><td>${s.count} ${s.role === "Presser" ? (s.count === 1 ? "piece" : "pieces") : (s.count === 1 ? "order" : "orders")}</td><td><b>₹${s.amount.toLocaleString("en-IN")}</b></td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">No completed work this month yet.</p>`;
  } catch (err) { v.innerHTML = `<p class="empty">${esc(err.message)}</p>`; }
}
async function plansView(v) {
  v.innerHTML = `<p class="empty">Loading…</p>`;
  let list;
  try { list = (await call("plans")).plans; } catch (err) { v.innerHTML = `<p class="empty">${esc(err.message)}</p>`; return; }
  const pend = list.filter(p => p.status === "Pending payment");
  v.innerHTML = `<div class="kpis"><div class="kpi"><b>${list.filter(p => p.status === "Active").length}</b><span>Active plans</span></div><div class="kpi"><b style="color:var(--coral)">${pend.length}</b><span>Waiting for payment</span></div><div class="kpi"><b style="color:var(--green)">₹${list.filter(p => p.status === "Active").reduce((s,p) => s + p.price, 0).toLocaleString("en-IN")}</b><span>Active plan value</span></div></div>` +
    (list.length ? list.map((p,i) => `<div class="card"><div class="top"><div><h3>${esc(p.name)} <span class="mut">· ${esc(p.planId)}</span></h3><div class="mut">${esc(p.plan)} · ${p.pieces} pcs · ₹${p.price}${p.area ? " · " + esc(p.area) : ""}</div></div><span class="chip ${p.status === "Active" ? "PAID" : p.status === "Pending payment" ? "UNPAID" : "CANCELLED"}">${esc(p.status)}</span></div>
      ${p.status === "Active" ? `<div style="margin-top:8px"><div style="background:var(--bg);border-radius:6px;height:10px"><div style="width:${Math.round(p.used/p.pieces*100)}%;background:var(--blue);height:10px;border-radius:6px"></div></div><div class="mut" style="margin-top:4px">${p.used} used · ${p.reserved || 0} booked · <b>${Math.max(0, p.remaining - (p.reserved || 0))} available</b>${p.expires ? ` · valid until ${esc(fmtDate(p.expires))}` : ""}</div></div>` : ""}
      <div class="acts">${p.status === "Pending payment" ? `<button class="btn g main" data-act="${i}">Payment received · activate</button>` : ""}${p.phone ? `<a class="btn l s" href="tel:+91${esc(p.phone)}">Call</a><a class="btn l s" href="https://wa.me/91${esc(p.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</div></div>`).join("") : `<p class="empty">No plans sold yet.</p>`);
  v.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => { const p = list[b.dataset.act]; let pay = "";
    dialog(`<h2>Activate ${esc(p.plan)} plan · ${esc(p.name)}</h2><p class="mut" style="margin:0">Confirm you received <b>₹${p.price}</b>. The 30 days start today.</p><div class="choice">${["UPI","Cash"].map(x => `<button type="button" class="btn l" data-pay="${x}">${x}</button>`).join("")}</div>`,
      async () => { if (!pay) throw new Error("Choose how they paid"); const j = await call("activatePlan", { planId: p.planId, paidBy: pay });
        $("dlgBody").innerHTML = `<h2>Plan activated</h2><p class="mut" style="margin:0">Send ${esc(p.name)} their confirmation.</p><a class="btn g" href="${esc(j.wa)}" target="_blank" rel="noopener">Send WhatsApp confirmation</a><button class="btn l" id="ok">Close</button>`;
        $("ok").addEventListener("click", () => { $("dlg").close(); plansView(v); }); });
    $("dlgBody").querySelectorAll("[data-pay]").forEach(x => x.addEventListener("click", () => { pay = x.dataset.pay; $("dlgBody").querySelectorAll("[data-pay]").forEach(y => y.className = "btn " + (y === x ? "" : "l")); })); }));
}
const shareLogin = s => `https://wa.me/91${String(s.phone).replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(`Clothcare ${roleName(s.role)} login\n\nLink: https://clothcare.shop/${PAGE[s.role]}/\nLogin ID: ${loginId(s.name)}\nPIN: ${s.pin}\n\nOpen the link, then add it to your Home Screen. Do not share your PIN.`)}`;
async function staffView(v) {
  v.innerHTML = `<p class="empty">Loading…</p>`;
  let list;
  try { list = (await call("staff")).staff; } catch (err) { v.innerHTML = `<p class="empty">${esc(err.message)}</p>`; return; }
  v.innerHTML = `<div class="row" style="margin-bottom:10px"><button class="btn" id="add">+ Add staff</button></div>` + list.map((s,i) => `<div class="card"><div class="top"><div><h3>${esc(s.name)}</h3><div class="mut">${esc(s.role)} · ID <b>${esc(loginId(s.name))}</b> · PIN ${esc(s.pin)}${s.phone?` · ${esc(s.phone)}`:""}</div></div><span class="chip ${s.active?"PAID":"CANCELLED"}">${s.active?"Active":"Removed"}</span></div><div class="acts"><button class="btn l s" data-e="${i}">Edit</button>${s.name !== S.user.name ? `<button class="btn l s" data-onoff="${i}">${s.active ? "Remove" : "Add back"}</button>` : ""}${s.active && s.phone ? `<a class="btn g s" href="${esc(shareLogin(s))}" target="_blank" rel="noopener">Send login on WhatsApp</a>` : ""}</div></div>`).join("");
  const edit = s => dialog(`<h2>${s ? "Edit staff" : "Add staff"}</h2><label>Name<input id="sn" value="${esc(s?.name)}" required></label><p class="mut" style="margin:0">Login ID: <b id="sid">${esc(loginId(s?.name))}</b> (made from the name)</p>
    <label>Role<select id="sr">${["Delivery","Presser","Admin"].map(r => `<option ${r===s?.role?"selected":""}>${r}</option>`).join("")}</select></label>
    <label>PIN (4 to 8 digits)<input id="sp" inputmode="numeric" value="${esc(s?.pin || String(Math.floor(100000+Math.random()*900000)))}"></label>
    <label>Phone<input id="sph" inputmode="tel" value="${esc(s?.phone)}"></label>
    <label>Access<select id="sa"><option value="yes" ${s?.active!==false?"selected":""}>Active</option><option value="no" ${s?.active===false?"selected":""}>Removed</option></select></label>`,
    async () => { await call("saveStaff", { data: { original: s?.name, name: $("sn").value, role: $("sr").value, pin: $("sp").value, phone: $("sph").value, active: $("sa").value === "yes" } }); $("dlg").close(); toast("Saved"); load(true); staffView(v); });
  $("dlgBody").oninput = e => { if (e.target.id === "sn") $("sid").textContent = loginId(e.target.value); };
  v.querySelectorAll("[data-onoff]").forEach(b => b.addEventListener("click", () => { const s = list[b.dataset.onoff], on = !s.active;
    dialog(`<h2>${on ? "Add back" : "Remove"} ${esc(s.name)}?</h2><p class="mut" style="margin:0">${on ? "They can log in again and will get new orders in turn." : "They can't log in, and get no new orders. Work they have not started moves to the next person. Orders already out for delivery or being pressed stay with them until you change the staff on that order."}</p>`,
      async () => { await call("saveStaff", { data: { original: s.name, name: s.name, role: s.role, pin: s.pin, phone: s.phone, active: on } }); $("dlg").close(); toast(on ? "Added back" : "Removed"); await load(true); });
    $("ds").textContent = on ? "Add back" : "Remove"; }));
  $("add").addEventListener("click", () => edit(null));
  v.querySelectorAll("[data-e]").forEach(b => b.addEventListener("click", () => edit(list[b.dataset.e])));
}

render();
setInterval(() => { if (S.user && !$("dlg").open && !["earn","staff","pay","plans","train"].includes(S.tab)) load(true); }, 60000);
}
