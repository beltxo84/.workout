// .workout designer para Windows: carcasa Electron que carga el MISMO index.html que la app de Mac
// e imita su puente (webkit.messageHandlers.native). La página no se modifica: al cargarla se le
// aplican unos retoques solo para Windows (ver patch.js): sin AirDrop, «Enviar al iPhone…».
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, protocol, session, nativeTheme, screen, net } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { patchHTML } = require("./patch");

const REPO = "beltxo84/.workout";
// Nivel del puente que implementa esta carcasa (se compara con <meta name="min-shell"> de la página).
const BRIDGE = "1.9.3";
const ORIGIN = "app://workout/";

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let win = null;                 // ventana principal
let html = "";                  // página ya retocada para Windows
let pageVersion = "0";
let labels = {};                // textos del menú, enviados por la página en su idioma
let currentTab = "d";
let syncFolder = null, syncTimer = null, seen = {};
let pendingOpen = [];           // archivos .workout recibidos al abrir la app con doble clic
const kids = new Map();         // id → { w, p, ready, manual, fitted, pg }
let kidN = 0;

// ---------- configuración (en %APPDATA%\.workout designer) ----------
const cfgFile = () => path.join(app.getPath("userData"), "config.json");
let cfg = {};
function loadCfg() { try { cfg = JSON.parse(fs.readFileSync(cfgFile(), "utf8")) } catch (e) { cfg = {} } }
function saveCfg() { try { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(cfg, null, 1)) } catch (e) { } }
const L = (k, f) => labels[k] || f;

// ---------- versiones y página ----------
const meta = (name, h) => { const m = h.match(new RegExp('<meta name="' + name + '" content="([^"]*)"')); return m ? m[1] : null };
function cmp(a, b) { const x = String(a).split(".").map(n => parseInt(n) || 0), y = String(b).split(".").map(n => parseInt(n) || 0); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p < q ? -1 : 1 } return 0 }
const overridePath = () => path.join(app.getPath("userData"), "index.html");
function pickPage() {
  let h = fs.readFileSync(path.join(__dirname, "app", "index.html"), "utf8"), v = meta("app-version", h) || "0";
  try {
    const o = fs.readFileSync(overridePath(), "utf8"), ov = meta("app-version", o) || "0", need = meta("min-shell", o) || "0";
    if (cmp(ov, v) > 0 && cmp(need, BRIDGE) <= 0) { h = o; v = ov }
  } catch (e) { }
  pageVersion = v;
  html = patchHTML(h);
}
function serve(ses) { ses.protocol.handle("app", () => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })) }

// ---------- iCloud Drive (app iCloud para Windows) ----------
function icloudDir() {
  for (const d of [path.join(os.homedir(), "iCloudDrive"), path.join(os.homedir(), "iCloud Drive")]) { try { if (fs.statSync(d).isDirectory()) return d } catch (e) { } }
  return null;
}

// ---------- ventana principal ----------
function js(w, code) { try { if (w && !w.isDestroyed()) w.webContents.executeJavaScript(code).catch(() => { }) } catch (e) { } }
const jstr = s => JSON.stringify(String(s));
function guard(w) {
  // nada de navegar fuera de la página (p. ej. al soltar un archivo); los enlaces externos van al navegador
  w.webContents.on("will-navigate", (e, u) => { if (!u.startsWith(ORIGIN)) e.preventDefault() });
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" } });
}
function createMain() {
  const b = cfg.bounds || { width: 1100, height: 900 };
  win = new BrowserWindow({
    ...b, minWidth: 520, minHeight: 400, title: ".workout designer", show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? "#000000" : "#f2f2f7",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, spellcheck: false, additionalArguments: icloudDir() ? ["--wd-icloud"] : [] }
  });
  if (cfg.max) win.maximize();
  guard(win);
  win.once("ready-to-show", () => win.show());
  const keep = () => { if (!win.isMaximized() && !win.isMinimized()) cfg.bounds = win.getBounds(); cfg.max = win.isMaximized(); saveCfg() };
  win.on("resize", keep); win.on("move", keep);
  win.on("closed", () => { for (const k of [...kids.values()]) try { k.w.destroy() } catch (e) { } win = null; app.quit() });
  win.loadURL(ORIGIN);
}

// ---------- ventanas secundarias (visor, pasos de tramo, registrar tramo, gráficas de Progresión) ----------
function openKid(m) {
  const id = String(m.id || ""), upd = m.k === "tgu" || m.k === "viewu";
  let k = kids.get(id);
  if (k && !k.w.isDestroyed()) {
    k.p = m.p; if (m.title) k.w.setTitle(String(m.title));
    if (k.ready) js(k.w, "winInit(" + m.p + ")");
    if (!upd) k.w.focus();
    return;
  }
  if (upd) return;                                   // solo se actualizan ventanas ya abiertas
  const pg = id.startsWith("pg"), part = "wch" + (++kidN), ses = session.fromPartition(part); serve(ses);
  const wa = screen.getDisplayMatching(win.getBounds()).workArea, w0 = Math.min(+m.w || 800, wa.width), h0 = Math.min(+m.h || 800, wa.height);
  const pb = win.getBounds(), x = Math.round(Math.max(wa.x, Math.min(pb.x + (pb.width - w0) / 2 + 30 * (kids.size % 5), wa.x + wa.width - w0))), y = Math.round(Math.max(wa.y, Math.min(pb.y + 40 + 30 * (kids.size % 5), wa.y + wa.height - h0)));
  const w = new BrowserWindow({
    x, y, width: w0, height: h0, minWidth: 320, minHeight: 180, title: String(m.title || ".workout designer"), show: false,
    icon: path.join(__dirname, "icon.png"), autoHideMenuBar: true, backgroundColor: nativeTheme.shouldUseDarkColors ? "#000000" : "#f2f2f7",
    webPreferences: { preload: path.join(__dirname, "preload.js"), partition: part, contextIsolation: true, sandbox: true, spellcheck: false, additionalArguments: ["--wd-child"] }
  });
  w.setMenu(null);
  guard(w);
  k = { w, p: m.p, ready: false, manual: false, fitted: false, pg };
  kids.set(id, k);
  w.on("will-resize", () => { k.manual = true });   // si el usuario la redimensiona, deja de ajustarse sola
  w.on("closed", () => { if (kids.get(id) === k) kids.delete(id); if (id.startsWith("view_")) js(win, "vwClosed(" + jstr(id.slice(5)) + ")") });
  if (pg) w.once("ready-to-show", () => w.show());
  else setTimeout(() => { if (!w.isDestroyed() && !w.isVisible()) w.show() }, 2500);   // por si no llega el ajuste
  w.loadURL(ORIGIN);
}
function kidOf(sender) { for (const [id, k] of kids) if (!k.w.isDestroyed() && k.w.webContents === sender) return [id, k]; return [null, null] }
function fitKid(id, k, h, r) {
  if (k.pg || k.manual) { if (!k.w.isVisible()) k.w.show(); return }
  if (k.fitted && !r && !id.startsWith("view_")) return;   // tramos y registrar tramo: solo al abrir o con contenido nuevo
  const wa = screen.getDisplayMatching(k.w.getBounds()).workArea, [cw] = k.w.getContentSize();
  const nh = Math.max(180, Math.min(Math.ceil(h), wa.height - 40));
  const b = k.w.getBounds(); k.w.setContentSize(cw, nh);
  const nb = k.w.getBounds(); if (nb.y + nb.height > wa.y + wa.height) k.w.setPosition(nb.x, Math.max(wa.y, wa.y + wa.height - nb.height)); else k.w.setPosition(b.x, b.y);
  k.fitted = true; if (!k.w.isVisible()) k.w.show();
}

// ---------- mensajes de la página ----------
ipcMain.on("native", (ev, m) => {
  if (!m || typeof m !== "object") return;
  const a = m.a, fromMain = win && ev.sender === win.webContents;
  if (!fromMain) {                                   // mensajes de una ventana secundaria
    const [id, k] = kidOf(ev.sender); if (!k) return;
    if (a === "ready") { k.ready = true; js(k.w, "winInit(" + k.p + ")") }
    else if (a === "winfit") fitKid(id, k, +m.h || 0, !!m.r);
    else if (a === "winact") { if (win) { if (win.isMinimized()) win.restore(); win.focus() } js(win, `winAct(${jstr(m.k || "")},${jstr(m.id || "")},${jstr(m.e || "")},${+m.i})`) }
    else if (a === "winsave") { js(win, `winSave(${String(m.t || "null")},${jstr(m.ed || "")})`); k.w.close() }
    else if (a === "winclose") k.w.close();
    else if (a === "url") openUrl(m.u);
    else if (a === "save") saveAs(m.n, m.d, k.w);
    return;
  }
  if (a === "menu") { if (m.l && typeof m.l === "object") { labels = m.l; buildMenu() } }
  else if (a === "ready") onReady();
  else if (a === "tab") { currentTab = m.t; buildMenu() }
  else if (a === "theme") nativeTheme.themeSource = m.v === "dark" ? "dark" : m.v === "light" ? "light" : "system";
  else if (a === "url") openUrl(m.u);
  else if (a === "win") openKid(m);
  else if (a === "winclose") { const k = kids.get(String(m.id)); if (k) k.w.close() }
  else if (a === "save" || a === "airdrop") saveAs(m.n, m.d, win);   // «airdrop» no existe en Windows: se guarda el archivo
  else if (a === "icloud") saveICloud(m.n, m.d);
  else if (a === "syncwrite") { if (syncFolder && m.n && m.d) try { fs.writeFileSync(path.join(syncFolder, safe(m.n)), Buffer.from(m.d, "base64")) } catch (e) { } }
  else if (a === "syncchoose") chooseSync();
  else if (a === "syncstop") stopSync();
});
const safe = n => String(n || "archivo").replace(/[\\/:*?"<>|]/g, "-");
function openUrl(u) { if (typeof u === "string" && (u.startsWith("https://geojson.io/") || u.startsWith("https://www.google.com/maps/"))) shell.openExternal(u) }
async function saveAs(n, d, w) {
  if (!n || !d) return;
  const r = await dialog.showSaveDialog(w || win, { defaultPath: path.join(cfg.lastDir || app.getPath("documents"), safe(n)) });
  if (r.canceled || !r.filePath) return;
  try { fs.writeFileSync(r.filePath, Buffer.from(d, "base64")); cfg.lastDir = path.dirname(r.filePath); saveCfg() } catch (e) { dialog.showErrorBox(".workout designer", String(e.message || e)) }
}
function saveICloud(n, d) {
  const dir = icloudDir(); if (!dir || !n || !d) return saveAs(n, d, win);
  try { const f = path.join(dir, safe(n)); fs.writeFileSync(f, Buffer.from(d, "base64")); js(win, "wdWinSaved(" + jstr(path.basename(f)) + ")") } catch (e) { dialog.showErrorBox(".workout designer", String(e.message || e)) }
}

// ---------- abrir archivos ----------
const FILTERS = { workout: [{ name: ".workout", extensions: ["workout"] }], backup: [{ name: "JSON", extensions: ["json"] }], gpx: [{ name: "GPX, FIT, TCX, ZIP", extensions: ["gpx", "fit", "tcx", "zip"] }], plan: [{ name: "Plan", extensions: ["json", "plan", "txt"] }] };
function feed(kind, file) {
  try { const b = fs.readFileSync(file); js(win, `nativeFile(${jstr(kind)},${jstr(path.basename(file))},${jstr(b.toString("base64"))})`) } catch (e) { }
}
async function openFile(kind) {
  const r = await dialog.showOpenDialog(win, { properties: kind === "gpx" ? ["openFile", "multiSelections"] : ["openFile"], filters: [...(FILTERS[kind] || []), { name: "*", extensions: ["*"] }] });
  if (!r.canceled) for (const f of r.filePaths) feed(kind, f);
}
const workoutArgs = argv => argv.filter(a => /\.workout$/i.test(a) && fs.existsSync(a));

// ---------- sincronización con una carpeta (igual que en el Mac) ----------
function onReady() {
  for (const f of pendingOpen.splice(0)) feed("workout", f);
  if (!syncFolder && cfg.syncFolder && fs.existsSync(cfg.syncFolder)) syncFolder = cfg.syncFolder;
  if (!syncFolder) return;
  js(win, "syncOn(" + jstr(path.basename(syncFolder)) + ")"); startSync(); readAll(true);
}
async function chooseSync() {
  const r = await dialog.showOpenDialog(win, { properties: ["openDirectory", "createDirectory"] });
  if (r.canceled || !r.filePaths[0]) return;
  syncFolder = r.filePaths[0]; seen = {}; cfg.syncFolder = syncFolder; saveCfg();
  js(win, "syncOn(" + jstr(path.basename(syncFolder)) + ")"); startSync(); readAll(true);
}
function stopSync() { clearInterval(syncTimer); syncTimer = null; syncFolder = null; delete cfg.syncFolder; saveCfg(); js(win, "syncOff()") }
function startSync() { clearInterval(syncTimer); syncTimer = setInterval(() => readAll(false), 15000) }
function readAll(force) {
  if (!syncFolder) return; let files; try { files = fs.readdirSync(syncFolder) } catch (e) { return }
  let changed = force; const texts = [];
  for (const n of files) {
    if (!n.startsWith("workout-designer-") || !n.toLowerCase().endsWith(".json")) continue;
    const f = path.join(syncFolder, n); let mt = 0; try { mt = fs.statSync(f).mtimeMs } catch (e) { continue }
    if (seen[n] !== mt) { changed = true; seen[n] = mt }
    try { const t = fs.readFileSync(f, "utf8"); if (t) texts.push(t) } catch (e) { }
  }
  if (changed && texts.length) js(win, "syncIn(" + JSON.stringify(texts) + ")");
}

// ---------- actualizaciones (Releases de GitHub) ----------
async function getJSON(u) { const r = await net.fetch(u, { headers: { Accept: "application/vnd.github+json", "User-Agent": "WorkoutDesigner-Windows" }, cache: "no-store" }); if (r.status !== 200) throw new Error(r.status); return r.json() }
async function checkUpdates(manual) {
  const fail = () => { if (manual) dialog.showMessageBox(win, { message: L("updfail", "No se pudo comprobar si hay actualizaciones."), title: ".workout designer" }) };
  try {
    const j = await getJSON(`https://api.github.com/repos/${REPO}/releases/latest`), latest = String(j.tag_name || "").replace(/^[vV]/, "");
    if (cmp(pageVersion, latest) >= 0) { if (manual) dialog.showMessageBox(win, { message: L("updok", "Ya tienes la última versión."), title: ".workout designer" }); return }
    const a = (j.assets || []).find(x => x.name === "index.html"); if (!a) return fail();
    const r = await net.fetch(a.browser_download_url); if (r.status !== 200) return fail();
    const h = await r.text(); if (cmp(meta("app-version", h) || "0", pageVersion) <= 0) return fail();
    const needShell = cmp(meta("min-shell", h) || "0", BRIDGE) > 0;
    const msg = (needShell ? L("updsh", "La versión %v necesita instalar la app de nuevo.") : L("updm", "La versión %v está lista. ¿Quieres actualizar ahora? La página se recargará y tus datos se conservan.")).replace("%v", latest);
    const b = await dialog.showMessageBox(win, { title: L("updt", "Versión nueva disponible"), message: L("updt", "Versión nueva disponible"), detail: msg, buttons: [L("updb", "Actualizar"), L("updl", "Más tarde")], defaultId: 0, cancelId: 1 });
    if (b.response !== 0) return;
    if (needShell) { shell.openExternal(j.html_url || `https://github.com/${REPO}/releases/latest`); return }
    fs.mkdirSync(path.dirname(overridePath()), { recursive: true }); fs.writeFileSync(overridePath(), h);
    pickPage(); for (const k of [...kids.values()]) try { k.w.close() } catch (e) { } win.reload();
  } catch (e) { fail() }
}

// ---------- menú ----------
function buildMenu() {
  const run = c => () => js(win, c), it = (label, accelerator, click, extra) => ({ label, accelerator, click, ...(extra || {}) });
  const t = [
    { label: L("file", "Archivo"), submenu: [
      it(L("new", "Nuevo"), "CmdOrCtrl+N", run("nuevo()")),
      it(L("open", "Abrir .workout") + "…", "CmdOrCtrl+O", () => openFile("workout")),
      { type: "separator" },
      it(L("save", "Guardar"), "CmdOrCtrl+S", run("guardar()")),
      it(L("dl", "Descargar .workout"), "CmdOrCtrl+Shift+S", run("bajar()")),
      it(L("share", "Enviar al iPhone…"), "", run("enviar()"), { enabled: currentTab === "d" }),
      { type: "separator" },
      it(L("frm", "Registrar entrenamiento completado"), "", run("frmNew()")),
      it(L("bulk", "Carga de .GPX, .FIT o .TCX…"), "", () => openFile("gpx")),
      { type: "separator" },
      it(L("backup", "Hacer copia de seguridad…"), "", run("backup()")),
      it(L("restore", "Cargar copia de seguridad…"), "", () => openFile("backup")),
      { type: "separator" },
      it(L("quit", "Salir"), "Alt+F4", () => app.quit())
    ] },
    { label: L("edit", "Edición"), submenu: [
      it(L("undo", "Deshacer"), "CmdOrCtrl+Z", run("undoApp()")),
      it(L("redo", "Rehacer"), "CmdOrCtrl+Y", run("redoApp()")),
      it(L("redo", "Rehacer"), "CmdOrCtrl+Shift+Z", run("redoApp()"), { visible: false }),
      { type: "separator" },
      { label: L("cut", "Cortar"), role: "cut" }, { label: L("copy", "Copiar"), role: "copy" }, { label: L("paste", "Pegar"), role: "paste" }, { label: L("selall", "Seleccionar todo"), role: "selectAll" },
      { type: "separator" },
      it(L("prefs", "Preferencias…"), "CmdOrCtrl+,", run("prefOpen()"))
    ] },
    { label: L("plans", "Planes de entrenamiento"), submenu: [
      it(L("pnew", "Nuevo plan de entrenamiento"), "CmdOrCtrl+Alt+N", run("planMenu('new')")),
      it(L("pload", "Cargar plan de entrenamiento…"), "CmdOrCtrl+Alt+O", () => openFile("plan")),
      { type: "separator" },
      it(L("psave", "Guardar plan de entrenamiento"), "CmdOrCtrl+Alt+S", run("planMenu('save')")),
      it(L("pdl", "Descargar plan de entrenamiento"), "CmdOrCtrl+Alt+Shift+S", run("planMenu('dl')")),
      { type: "separator" },
      it(L("plib", "Planes de entrenamiento guardados"), "", run("planMenu('lib')"))
    ] },
    { label: L("help", "Ayuda"), submenu: [
      it(L("compat", "Compatibilidad de la app"), "", run("showCompat()")),
      it(L("upd", "Buscar actualizaciones…"), "", () => checkUpdates(true)),
      { type: "separator" },
      it(L("about", "Acerca de .workout designer"), "", () => dialog.showMessageBox(win, { title: ".workout designer", message: ".workout designer " + pageVersion, detail: `Windows · ${L("by", "Creado por")} beltxo84\nbeltxo84@proton.me`, icon: path.join(__dirname, "icon.png") })),
      { type: "separator" },
      { label: "DevTools", accelerator: "F12", click: () => win && win.webContents.toggleDevTools(), visible: false }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(t));
}

// ---------- arranque ----------
app.on("second-instance", (e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); for (const f of workoutArgs(argv)) feed("workout", f) } });
app.whenReady().then(() => {
  app.setAppUserModelId("app.workoutdesigner.win");
  loadCfg(); pickPage(); serve(session.defaultSession);
  pendingOpen = workoutArgs(process.argv);
  buildMenu(); createMain();
  if (!process.env.WD_NO_UPDATE) setTimeout(() => checkUpdates(false), 4000);
  if (process.env.WD_TEST) require(process.env.WD_TEST)({ win, kids, js });
});
app.on("window-all-closed", () => app.quit());
