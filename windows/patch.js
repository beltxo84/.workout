// Retoques de la página SOLO para Windows (se aplican al cargarla; index.html no se toca):
//  · textos de AirDrop → «Enviar al iPhone» (L 3 y 51, PT 13 y 104), solo si el texto original habla de AirDrop;
//  · enviar() abre una ventana que explica cómo pasar el .workout al iPhone y permite guardarlo.
// Si una versión futura de la página cambia esas posiciones, el retoque se salta (no rompe nada).
// Traducciones hechas por Claude: necesitan revisión nativa.
const W = {
  es: ["Enviar al iPhone", "Guardar el entrenamiento para pasarlo al iPhone", "Enviar el entrenamiento al iPhone", "Enviar al iPhone…", "Pasar el entrenamiento al iPhone", "En Windows no hay AirDrop. Guarda el archivo .workout y hazlo llegar al iPhone de una de estas maneras:", "iCloud Drive (app iCloud para Windows): guárdalo en la carpeta iCloud Drive y ábrelo en el iPhone desde la app Archivos.", "Correo o mensajería: envíatelo por email, WhatsApp o Telegram y tócalo en el iPhone.", "Google Drive, OneDrive o Dropbox: súbelo y ábrelo desde la app Archivos del iPhone.", "Al abrirlo en el iPhone, añádelo al Apple Watch igual que cuando llega por AirDrop.", "Guardar en iCloud Drive", "Guardar como…", "Cerrar", "Guardado en iCloud Drive: {n}"],
  en: ["Send to iPhone", "Save the workout to move it to your iPhone", "Send the workout to your iPhone", "Send to iPhone…", "Move the workout to your iPhone", "There is no AirDrop on Windows. Save the .workout file and get it to your iPhone in one of these ways:", "iCloud Drive (iCloud for Windows app): save it in the iCloud Drive folder and open it on the iPhone from the Files app.", "Email or messaging: send it to yourself by email, WhatsApp or Telegram and tap it on the iPhone.", "Google Drive, OneDrive or Dropbox: upload it and open it from the iPhone Files app.", "Once it is open on the iPhone, add it to your Apple Watch just like when it arrives via AirDrop.", "Save to iCloud Drive", "Save as…", "Close", "Saved to iCloud Drive: {n}"],
  fr: ["Envoyer vers l’iPhone", "Enregistrer la séance pour la transférer sur l’iPhone", "Envoyer la séance vers l’iPhone", "Envoyer vers l’iPhone…", "Transférer la séance sur l’iPhone", "Windows n’a pas AirDrop. Enregistrez le fichier .workout et envoyez-le sur l’iPhone de l’une de ces façons :", "iCloud Drive (app iCloud pour Windows) : enregistrez-le dans le dossier iCloud Drive et ouvrez-le sur l’iPhone depuis l’app Fichiers.", "E-mail ou messagerie : envoyez-le-vous par e-mail, WhatsApp ou Telegram et touchez-le sur l’iPhone.", "Google Drive, OneDrive ou Dropbox : téléversez-le et ouvrez-le depuis l’app Fichiers de l’iPhone.", "Une fois ouvert sur l’iPhone, ajoutez-le à l’Apple Watch comme lorsqu’il arrive par AirDrop.", "Enregistrer dans iCloud Drive", "Enregistrer sous…", "Fermer", "Enregistré dans iCloud Drive : {n}"],
  de: ["An iPhone senden", "Training speichern, um es aufs iPhone zu bringen", "Training an das iPhone senden", "An iPhone senden…", "Training aufs iPhone bringen", "Unter Windows gibt es kein AirDrop. Speichere die .workout-Datei und bring sie auf einem dieser Wege aufs iPhone:", "iCloud Drive (App iCloud für Windows): im Ordner iCloud Drive speichern und auf dem iPhone in der App Dateien öffnen.", "E-Mail oder Messenger: per E-Mail, WhatsApp oder Telegram an dich selbst senden und auf dem iPhone antippen.", "Google Drive, OneDrive oder Dropbox: hochladen und in der App Dateien des iPhone öffnen.", "Nach dem Öffnen auf dem iPhone füge es wie bei AirDrop zur Apple Watch hinzu.", "In iCloud Drive speichern", "Speichern unter…", "Schließen", "In iCloud Drive gespeichert: {n}"],
  it: ["Invia all’iPhone", "Salva l’allenamento per passarlo all’iPhone", "Invia l’allenamento all’iPhone", "Invia all’iPhone…", "Passa l’allenamento all’iPhone", "Su Windows non c’è AirDrop. Salva il file .workout e portalo sull’iPhone in uno di questi modi:", "iCloud Drive (app iCloud per Windows): salvalo nella cartella iCloud Drive e aprilo sull’iPhone dall’app File.", "Email o messaggi: invialo a te stesso via email, WhatsApp o Telegram e toccalo sull’iPhone.", "Google Drive, OneDrive o Dropbox: caricalo e aprilo dall’app File dell’iPhone.", "Una volta aperto sull’iPhone, aggiungilo all’Apple Watch come quando arriva via AirDrop.", "Salva su iCloud Drive", "Salva come…", "Chiudi", "Salvato su iCloud Drive: {n}"],
  pt: ["Enviar para o iPhone", "Guardar o treino para o passar para o iPhone", "Enviar o treino para o iPhone", "Enviar para o iPhone…", "Passar o treino para o iPhone", "No Windows não há AirDrop. Guarde o ficheiro .workout e faça-o chegar ao iPhone de uma destas formas:", "iCloud Drive (app iCloud para Windows): guarde-o na pasta iCloud Drive e abra-o no iPhone na app Ficheiros.", "E-mail ou mensagens: envie-o para si por e-mail, WhatsApp ou Telegram e toque nele no iPhone.", "Google Drive, OneDrive ou Dropbox: carregue-o e abra-o na app Ficheiros do iPhone.", "Depois de o abrir no iPhone, adicione-o ao Apple Watch tal como quando chega por AirDrop.", "Guardar no iCloud Drive", "Guardar como…", "Fechar", "Guardado no iCloud Drive: {n}"],
  ca: ["Enviar a l’iPhone", "Desar l’entrenament per passar-lo a l’iPhone", "Enviar l’entrenament a l’iPhone", "Enviar a l’iPhone…", "Passar l’entrenament a l’iPhone", "A Windows no hi ha AirDrop. Desa el fitxer .workout i fes-lo arribar a l’iPhone d’una d’aquestes maneres:", "iCloud Drive (app iCloud per a Windows): desa’l a la carpeta iCloud Drive i obre’l a l’iPhone des de l’app Fitxers.", "Correu o missatgeria: envia-te’l per correu, WhatsApp o Telegram i toca’l a l’iPhone.", "Google Drive, OneDrive o Dropbox: puja’l i obre’l des de l’app Fitxers de l’iPhone.", "Un cop obert a l’iPhone, afegeix-lo a l’Apple Watch igual que quan arriba per AirDrop.", "Desar a iCloud Drive", "Desar com a…", "Tancar", "Desat a iCloud Drive: {n}"],
  gl: ["Enviar ao iPhone", "Gardar o adestramento para pasalo ao iPhone", "Enviar o adestramento ao iPhone", "Enviar ao iPhone…", "Pasar o adestramento ao iPhone", "En Windows non hai AirDrop. Garda o ficheiro .workout e faino chegar ao iPhone dunha destas maneiras:", "iCloud Drive (app iCloud para Windows): gárdao no cartafol iCloud Drive e ábreo no iPhone desde a app Ficheiros.", "Correo ou mensaxería: envíacho por correo, WhatsApp ou Telegram e tócao no iPhone.", "Google Drive, OneDrive ou Dropbox: sóbeo e ábreo desde a app Ficheiros do iPhone.", "Ao abrilo no iPhone, engádeo ao Apple Watch igual que cando chega por AirDrop.", "Gardar en iCloud Drive", "Gardar como…", "Pechar", "Gardado en iCloud Drive: {n}"],
  zh: ["发送到 iPhone", "存储体能训练以传到 iPhone", "将体能训练发送到 iPhone", "发送到 iPhone…", "将体能训练传到 iPhone", "Windows 没有隔空投送。请存储 .workout 文件，并用以下任一方式传到 iPhone：", "iCloud 云盘（Windows 版 iCloud）：存到 iCloud Drive 文件夹，然后在 iPhone 的“文件”App 中打开。", "邮件或聊天：通过邮件、WhatsApp 或 Telegram 发给自己，然后在 iPhone 上轻点它。", "Google Drive、OneDrive 或 Dropbox：上传后在 iPhone 的“文件”App 中打开。", "在 iPhone 上打开后，像通过隔空投送收到时一样将其添加到 Apple Watch。", "存储到 iCloud 云盘", "另存为…", "关闭", "已存储到 iCloud 云盘：{n}"],
  ja: ["iPhoneに送信", "iPhoneに移すためにワークアウトを保存", "ワークアウトをiPhoneに送信", "iPhoneに送信…", "ワークアウトをiPhoneに移す", "WindowsにはAirDropがありません。.workoutファイルを保存し、次のいずれかの方法でiPhoneに送ってください：", "iCloud Drive（Windows用iCloud）：iCloud Driveフォルダに保存し、iPhoneの「ファイル」アプリで開きます。", "メールやメッセージ：メール、WhatsApp、Telegramで自分に送り、iPhoneでタップします。", "Google Drive、OneDrive、Dropbox：アップロードし、iPhoneの「ファイル」アプリで開きます。", "iPhoneで開いたら、AirDropで受け取ったときと同じようにApple Watchに追加します。", "iCloud Driveに保存", "名前を付けて保存…", "閉じる", "iCloud Driveに保存しました：{n}"],
  ko: ["iPhone으로 보내기", "iPhone으로 옮기기 위해 운동 저장", "운동을 iPhone으로 보내기", "iPhone으로 보내기…", "운동을 iPhone으로 옮기기", "Windows에는 AirDrop이 없습니다. .workout 파일을 저장한 뒤 다음 방법 중 하나로 iPhone에 보내세요:", "iCloud Drive(Windows용 iCloud): iCloud Drive 폴더에 저장한 뒤 iPhone의 파일 앱에서 여세요.", "이메일 또는 메신저: 이메일, WhatsApp, Telegram으로 자신에게 보낸 뒤 iPhone에서 탭하세요.", "Google Drive, OneDrive, Dropbox: 업로드한 뒤 iPhone의 파일 앱에서 여세요.", "iPhone에서 연 뒤 AirDrop으로 받았을 때처럼 Apple Watch에 추가하세요.", "iCloud Drive에 저장", "다른 이름으로 저장…", "닫기", "iCloud Drive에 저장됨: {n}"],
  ar: ["إرسال إلى iPhone", "حفظ التمرين لنقله إلى iPhone", "إرسال التمرين إلى iPhone", "إرسال إلى iPhone…", "نقل التمرين إلى iPhone", "لا يوجد AirDrop في Windows. احفظ ملف ‎.workout وانقله إلى iPhone بإحدى الطرق التالية:", "iCloud Drive (تطبيق iCloud لنظام Windows): احفظه في مجلد iCloud Drive وافتحه على iPhone من تطبيق الملفات.", "البريد أو المراسلة: أرسله إلى نفسك بالبريد أو WhatsApp أو Telegram ثم اضغط عليه في iPhone.", "Google Drive أو OneDrive أو Dropbox: ارفعه ثم افتحه من تطبيق الملفات في iPhone.", "بعد فتحه على iPhone، أضفه إلى Apple Watch كما تفعل عندما يصل عبر AirDrop.", "حفظ في iCloud Drive", "حفظ باسم…", "إغلاق", "تم الحفظ في iCloud Drive: {n}"]
};
const AIR = /air ?drop|隔空投送/i;

// Código que se añade al final del script de la app (#wdjs): ve las funciones de la página (t, px, LANG, M, msg…).
const ADDON = `
// ===== Windows (añadido por la carcasa al cargar la página) =====
const WTX=${JSON.stringify(W)},wt=i=>(WTX[LANG]||WTX.en)[i];
document.documentElement.classList.add("win");
function wdWinClose(){try{document.getElementById("ovwi").remove()}catch(e){}}
function wdWinSaved(n){wdWinClose();msg(wt(13).replace("{n}",n))}
enviar=function(){let n,d;try{n=fname();d=b64(bytes())}catch(e){msg("Error: "+e.message);return}wdWinClose();
  const ic=!!(globalThis.__wdwin&&__wdwin.icloud),o=document.createElement("div");o.id="ovwi";o.className="ov";o.onclick=e=>{if(e.target===o)wdWinClose()};
  o.innerHTML='<div class="card ovc"><div class="tgh"><h3>'+esc(wt(4))+'</h3><button class="rb" onclick="wdWinClose()" aria-label="'+esc(wt(12))+'">'+XIC+'</button></div>'
   +'<p>'+esc(wt(5))+'</p><ul style="margin:6px 0 10px;padding-inline-start:20px;line-height:1.45"><li>'+esc(wt(6))+'</li><li>'+esc(wt(7))+'</li><li>'+esc(wt(8))+'</li></ul><p class="mu">'+esc(wt(9))+'</p>'
   +'<div class="eact dql"><button class="pill" data-k="c">'+esc(wt(12))+'</button><button class="pill" data-k="s">'+esc(wt(11))+'</button>'+(ic?'<button class="pill" data-k="i">'+esc(wt(10))+'</button>':'')+'</div></div>';
  o.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{const k=b.dataset.k;if(k==="s"){NAT.postMessage({a:"save",n,d});wdWinClose()}else if(k==="i")NAT.postMessage({a:"icloud",n,d});else wdWinClose()});
  o.addEventListener("keydown",e=>{if(e.key==="Escape")wdWinClose()});document.body.appendChild(o);try{o.querySelector(".eact .pill:last-child").focus()}catch(e){}};
`;

// devuelve el texto entre llaves que empieza en el primer «{» desde pos (respetando comillas)
function braceEnd(s, i) {
  let d = 0, q = null;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === "\\") { i++; continue } if (c === q) q = null; continue }
    if (c === '"' || c === "'" || c === "`") { q = c; continue }
    if (c === "{") d++; else if (c === "}") { d--; if (!d) return i }
  }
  return -1;
}
function patchHTML(h) {
  const out = { h, log: [] };
  try {   // L: líneas «xx:"a|b|c…"» dentro de const L={…}
    const a = h.indexOf("const L={"), b = a < 0 ? -1 : braceEnd(h, h.indexOf("{", a));
    if (b > 0) {
      const blk = h.slice(a, b + 1).replace(/(\n\s*)(\w\w):"((?:[^"\\]|\\.)*)"/g, (all, sp, lg, txt) => {
        const w = W[lg] || W.en, p = txt.split("|");
        if (p.length > 51 && AIR.test(p[3])) p[3] = w[0];
        if (p.length > 51 && AIR.test(p[51])) p[51] = w[1];
        return sp + lg + ':"' + p.join("|") + '"';
      });
      h = h.slice(0, a) + blk + h.slice(b + 1);
    }
  } catch (e) { }
  try {   // PT={"es":[…],…} (JSON)
    const a = h.indexOf('PT={"es"'), s0 = a + 3, b = a < 0 ? -1 : braceEnd(h, s0);
    if (b > 0) {
      const PT = JSON.parse(h.slice(s0, b + 1));
      for (const lg in PT) { const w = W[lg] || W.en, p = PT[lg]; if (AIR.test(p[13] || "")) p[13] = w[2]; if (AIR.test(p[104] || "")) p[104] = w[3] }
      h = h.slice(0, s0) + JSON.stringify(PT) + h.slice(b + 1);
    }
  } catch (e) { }
  try {   // código de Windows al final del script de la app
    const a = h.indexOf('<script id="wdjs"'), e = a < 0 ? -1 : h.indexOf("</script>", a);
    if (e > 0) h = h.slice(0, e) + ADDON + h.slice(e);
  } catch (e) { }
  return h;
}
module.exports = { patchHTML, W };
