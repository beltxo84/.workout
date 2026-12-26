import Cocoa
import WebKit

// WKWebView sin la opción «Reload» del menú contextual (al usarla la página se quedaba bloqueada)
final class WebView: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        super.willOpenMenu(menu, with: event)
        let quitar = ["WKMenuItemIdentifierReload", "WKMenuItemIdentifierGoBack", "WKMenuItemIdentifierGoForward"]
        for item in menu.items where quitar.contains(item.identifier?.rawValue ?? "") { menu.removeItem(item) }
        while let primero = menu.items.first, primero.isSeparatorItem { menu.removeItem(primero) }
        while let ultimo = menu.items.last, ultimo.isSeparatorItem { menu.removeItem(ultimo) }
    }
}

// Mensajes de una ventana secundaria (p. ej. la de pasos de un tramo) hacia el AppDelegate
final class ChildBridge: NSObject, WKScriptMessageHandler {
    weak var app: AppDelegate?
    let id: String
    init(app: AppDelegate, id: String) { self.app = app; self.id = id }
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let a = body["a"] as? String else { return }
        app?.childMessage(id, a, body)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate, NSMenuItemValidation, NSWindowDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var syncFolder: URL?                    // carpeta de sincronización (Google Drive, iCloud Drive, Dropbox…)
    var syncTimer: Timer?
    var seen: [String: Date] = [:]
    var currentTab = "d"                  // pestaña visible en la página (d = Diseñar, s = Seguimiento, p = Planes)
    var pageHTML: String?                // la página (incluida o descargada) que también cargan las ventanas secundarias
    var kids: [String: (win: NSWindow, web: WebView, bridge: ChildBridge)] = [:]
    var kidInit: [String: String] = [:]  // datos (JSON) que la ventana recibe al estar lista
    var awaitFit = Set<String>()         // ventanas secundarias creadas pero aún sin mostrar (esperan su alto)
    var manualSize = Set<String>()       // ventanas secundarias que el usuario ha redimensionado a mano (no se ajustan solas)
    var labels: [String: String] = [:]   // textos del menú, enviados por la página en el idioma elegido

    func L(_ key: String, _ fallback: String) -> String { labels[key] ?? fallback }

    func applyTheme(_ v: String) {
        switch v {
        case "dark": NSApp.appearance = NSAppearance(named: .darkAqua)
        case "light": NSApp.appearance = NSAppearance(named: .aqua)
        default: NSApp.appearance = nil
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        applyTheme(UserDefaults.standard.string(forKey: "theme") ?? "auto")
        buildMenu()

        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "native")
        web = WebView(frame: .zero, configuration: config)
        web.uiDelegate = self

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 980, height: 900),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false)
        window.title = ".workout designer"
        window.contentView = web
        window.delegate = self
        window.setFrameAutosaveName("MainWindow")
        if !window.setFrameUsingName("MainWindow") { window.center() }
        window.makeKeyAndOrderFront(nil)

        loadPage()
        NSApp.activate(ignoringOtherApps: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in self?.checkUpdates(manual: false) }
    }

    // MARK: Ventanas secundarias nativas
    // Cada una es un WKWebView con la misma página pero con almacenamiento NO persistente (no toca los datos reales):
    // la página principal le manda los datos ya calculados y la ventana avisa de sus acciones (editar, borrar).
    func openChild(_ id: String, title: String, w: CGFloat, h: CGFloat, payload: String, onlyUpdate: Bool) {
        if let k = kids[id] {
            kidInit[id] = payload
            k.web.evaluateJavaScript("winInit(\(payload))", completionHandler: nil)
            if !onlyUpdate { k.win.title = title; k.win.makeKeyAndOrderFront(nil) }
            return
        }
        if onlyUpdate { return }
        guard let html = pageHTML else { return }
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = WKWebsiteDataStore.nonPersistent()
        let bridge = ChildBridge(app: self, id: id)
        cfg.userContentController.add(bridge, name: "native")
        cfg.userContentController.addUserScript(WKUserScript(source: "window.__child = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let v = WebView(frame: .zero, configuration: cfg)
        v.uiDelegate = self
        let win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: w, height: h),
                           styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        win.title = title
        win.contentView = v
        win.isReleasedWhenClosed = false
        win.contentMinSize = NSSize(width: 520, height: 180)
        win.delegate = self
        win.acceptsMouseMovedEvents = true     // el seguimiento del cursor sobre las gráficas no debe depender de qué ventana está activa
        // Tamaño y posición DENTRO de la zona visible de la pantalla (si no, la parte baja de la ventana, p. ej. la gráfica de desnivel, queda fuera)
        let vis = (window.screen ?? NSScreen.main)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 800)
        win.setContentSize(NSSize(width: min(w, vis.width - 40), height: min(h, vis.height - 90)))
        let f = window.frame, off = CGFloat(kids.count) * 28
        var x = f.maxX - 80 + off, y = f.maxY - 60 - off          // esquina superior izquierda deseada
        x = max(vis.minX + 10, min(x, vis.maxX - win.frame.width - 10))
        y = max(vis.minY + win.frame.height + 10, min(y, vis.maxY - 10))
        win.setFrameTopLeftPoint(NSPoint(x: x, y: y))
        kids[id] = (win, v, bridge)
        kidInit[id] = payload
        v.loadHTMLString(html, baseURL: URL(string: "https://workout.local/"))
        if fitEnabled && !id.hasPrefix("pg") {   // las ventanas de gráficas ("pgk", "pgt_…") se redimensionan a mano y no se ajustan solas
            // la ventana no se muestra hasta recibir el alto de su contenido (así sale ya a su medida); si tarda, se muestra igualmente
            awaitFit.insert(id)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
                guard let self = self, self.awaitFit.contains(id), let k = self.kids[id] else { return }
                self.awaitFit.remove(id)
                k.win.makeKeyAndOrderFront(nil)
            }
        } else {
            win.makeKeyAndOrderFront(nil)
        }
    }

    // ajuste automático del alto de las ventanas secundarias (se desactiva con «defaults write app.workoutdesigner.mac fitWindows -bool false»)
    var fitEnabled: Bool { (UserDefaults.standard.object(forKey: "fitWindows") as? Bool) ?? true }

    func childMessage(_ id: String, _ a: String, _ body: [String: Any]) {
        switch a {
        case "ready":
            kids[id]?.web.evaluateJavaScript("winInit(\(kidInit[id] ?? "null"))", completionHandler: nil)
        case "winact":
            guard let k = body["k"] as? String, ["edit", "del", "go", "vedit", "route", "reg", "tgo", "rto", "rn"].contains(k) else { return }
            let clean: (String) -> String = { $0.filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" } }
            let safe = clean(id), e = clean((body["e"] as? String) ?? "")
            let i = (body["i"] as? NSNumber)?.intValue ?? -1
            window.makeKeyAndOrderFront(nil)
            web.evaluateJavaScript("winAct('\(k)','\(safe)','\(e)',\(i))", completionHandler: nil)
        case "winsave":
            // el registro de un tramo devuelve el tramo ya calculado; la ventana principal lo guarda
            guard let t = body["t"] as? String else { return }
            let ed = ((body["ed"] as? String) ?? "").filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
            window.makeKeyAndOrderFront(nil)
            web.evaluateJavaScript("winSave(\(t),'\(ed)')", completionHandler: nil)
            kids[id]?.win.close()
        case "winclose":
            kids[id]?.win.close()
        case "winfit":
            // la página manda el alto de su contenido. Al abrirse (o al recibir contenido nuevo, r = 1) TODAS las ventanas se ajustan; después, solo el visor ("view_…")
            // sigue los cambios de contenido (gráficas, tramos, series). Si el usuario redimensiona a mano, esa ventana deja de ajustarse.
            guard fitEnabled, let k = kids[id], let hh = (body["h"] as? NSNumber)?.doubleValue, hh > 0 else { return }
            let awaiting = awaitFit.contains(id)
            let refit = ((body["r"] as? NSNumber)?.intValue ?? 0) == 1
            if !awaiting && (manualSize.contains(id) || !(id.hasPrefix("view_") || refit)) { return }
            let vis = (k.win.screen ?? NSScreen.main)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 800)
            let cur = k.win.contentRect(forFrameRect: k.win.frame)
            let nh = max(180, min(CGFloat(hh), vis.height - 60))
            if abs(nh - cur.height) >= 4 {
                var fr = k.win.frameRect(forContentRect: NSRect(x: 0, y: 0, width: cur.width, height: nh))
                fr.origin.x = k.win.frame.origin.x
                fr.origin.y = k.win.frame.maxY - fr.height               // se mantiene la esquina superior izquierda
                if fr.origin.y < vis.minY { fr.origin.y = vis.minY }
                if fr.maxY > vis.maxY { fr.origin.y = vis.maxY - fr.height }
                k.win.setFrame(fr, display: !awaiting, animate: false)
                // tras cambiar el tamaño se renuevan las zonas de seguimiento del ratón y el foco de la web (si no, la ventana dejaba de responder al ratón)
                DispatchQueue.main.async {
                    k.web.updateTrackingAreas()
                    k.win.invalidateCursorRects(for: k.web)
                    k.win.makeFirstResponder(k.web)
                }
            }
            if awaiting { awaitFit.remove(id); k.win.makeKeyAndOrderFront(nil) }
        default: break   // la ventana secundaria no controla menú, pestaña, tema ni sincronización
        }
    }

    // si el usuario arrastra el borde de una ventana secundaria, se deja de ajustar sola
    func windowWillStartLiveResize(_ n: Notification) {
        guard let w = n.object as? NSWindow, let id = kids.first(where: { $0.value.win === w })?.key else { return }
        manualSize.insert(id)
    }

    func windowWillClose(_ n: Notification) {
        guard let w = n.object as? NSWindow else { return }
        if w === window {
            for (_, k) in kids { k.win.close() }
            return
        }
        if let id = kids.first(where: { $0.value.win === w })?.key {
            kids[id]?.web.configuration.userContentController.removeScriptMessageHandler(forName: "native")
            kids[id] = nil
            manualSize.remove(id)
            kidInit[id] = nil
            if id.hasPrefix("view_") {   // el visor de un entrenamiento se cierra: la página lo olvida (ya no se refresca)
                let eid = String(id.dropFirst(5)).filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
                web.evaluateJavaScript("vwClosed('\(eid)')", completionHandler: nil)
            }
            awaitFit.remove(id)
        }
    }

    // MARK: Actualizaciones (GitHub Releases)
    // «usuario/repositorio» de GitHub (repositorio público).
    let repo = "beltxo84/.workout"
    var pageVersion = "0"
    var shellVersion: String { (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "0" }
    var overrideURL: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("WorkoutDesigner", isDirectory: true).appendingPathComponent("index.html")
    }

    func meta(_ name: String, _ html: String) -> String? {
        guard let r = html.range(of: "<meta name=\"\(name)\" content=\"") else { return nil }
        let rest = html[r.upperBound...]
        guard let e = rest.firstIndex(of: "\"") else { return nil }
        return String(rest[..<e])
    }

    // Compara versiones numéricas: -1 si a<b, 0 si iguales, 1 si a>b (1.10 > 1.9).
    func cmp(_ a: String, _ b: String) -> Int {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) {
            let p = i < x.count ? x[i] : 0, q = i < y.count ? y[i] : 0
            if p != q { return p < q ? -1 : 1 }
        }
        return 0
    }

    // Carga la página incluida en la app o la descargada, la que tenga versión mayor
    // (y solo si esta app cumple su versión mínima).
    func loadPage() {
        var html: String?
        var ver = "0"
        if let url = Bundle.main.url(forResource: "index", withExtension: "html"),
           let h = try? String(contentsOf: url, encoding: .utf8) {
            html = h; ver = meta("app-version", h) ?? "0"
        }
        if let h = try? String(contentsOf: overrideURL, encoding: .utf8) {
            let v = meta("app-version", h) ?? "0", need = meta("min-shell", h) ?? "0"
            if cmp(v, ver) > 0 && cmp(need, shellVersion) <= 0 { html = h; ver = v }
        }
        pageVersion = ver
        pageHTML = html
        // Origen estable (https) para que localStorage persista y crypto.randomUUID funcione.
        if let h = html { web.loadHTMLString(h, baseURL: URL(string: "https://workout.local/")) }
    }

    func say(_ text: String) {
        let a = NSAlert(); a.messageText = ".workout designer"; a.informativeText = text
        a.addButton(withTitle: "OK"); a.runModal()
    }

    @objc func checkNow(_ sender: Any?) { checkUpdates(manual: true) }

    func checkUpdates(manual: Bool) {
        let fail = { if manual { self.say(self.L("updfail", "No se pudo comprobar si hay actualizaciones.")) } }
        guard let url = URL(string: "https://api.github.com/repos/\(repo)/releases/latest") else { return fail() }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.cachePolicy = .reloadIgnoringLocalCacheData
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("WorkoutDesigner", forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            DispatchQueue.main.async {
                guard (resp as? HTTPURLResponse)?.statusCode == 200, let data = data,
                      let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let tag = json["tag_name"] as? String else { return fail() }
                let latest = tag.trimmingCharacters(in: CharacterSet(charactersIn: "vV"))
                if self.cmp(self.pageVersion, latest) >= 0 {
                    if manual { self.say(self.L("updok", "Ya tienes la última versión.")) }
                    return
                }
                let assets = json["assets"] as? [[String: Any]] ?? []
                func asset(_ n: String) -> URL? {
                    (assets.first { ($0["name"] as? String) == n }?["browser_download_url"] as? String).flatMap { URL(string: $0) }
                }
                #if arch(arm64)
                let dmg = asset("WorkoutDesigner-apple-silicon.dmg")
                #else
                let dmg = asset("WorkoutDesigner-intel.dmg")
                #endif
                // El Release puede existir unos minutos antes de que GitHub termine de adjuntar los archivos.
                guard let pageURL = asset("index.html") else { return fail() }
                URLSession.shared.dataTask(with: URLRequest(url: pageURL, timeoutInterval: 30)) { d, r, _ in
                    DispatchQueue.main.async {
                        guard (r as? HTTPURLResponse)?.statusCode == 200, let d = d,
                              let html = String(data: d, encoding: .utf8),
                              self.cmp(self.meta("app-version", html) ?? "0", self.pageVersion) > 0 else { return fail() }
                        let needShell = self.cmp(self.meta("min-shell", html) ?? "0", self.shellVersion) > 0
                        self.askUpdate(latest, html: html, needShell: needShell, dmg: dmg)
                    }
                }.resume()
            }
        }.resume()
    }

    func askUpdate(_ version: String, html: String, needShell: Bool, dmg: URL?) {
        let a = NSAlert()
        a.messageText = L("updt", "Versión nueva disponible")
        let msg = needShell
            ? L("updsh", "La versión %v necesita instalar la app de nuevo: se descargará el instalador y tendrás que arrastrarlo a Aplicaciones.")
            : L("updm", "La versión %v está lista. ¿Quieres actualizar ahora? La página se recargará y tus datos se conservan.")
        a.informativeText = msg.replacingOccurrences(of: "%v", with: version)
        a.addButton(withTitle: L("updb", "Actualizar"))
        a.addButton(withTitle: L("updl", "Más tarde"))
        guard a.runModal() == .alertFirstButtonReturn else { return }
        if needShell {
            if let u = dmg { NSWorkspace.shared.open(u) }
            return
        }
        let dir = overrideURL.deletingLastPathComponent()
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        if (try? html.write(to: overrideURL, atomically: true, encoding: .utf8)) != nil { loadPage() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // MARK: Mensajes desde la página
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let action = body["a"] as? String else { return }

        if action == "menu" {
            if let l = body["l"] as? [String: String] { labels = l; buildMenu() }
            return
        }
        if action == "ready" { onReady(); return }
        if action == "tab" {
            if let t = body["t"] as? String { currentTab = t }
            return
        }
        if action == "theme" {
            if let v = body["v"] as? String { UserDefaults.standard.set(v, forKey: "theme"); applyTheme(v) }
            return
        }
        if action == "win" {
            if let k = body["k"] as? String, let id = body["id"] as? String, let p = body["p"] as? String {
                openChild(id, title: (body["title"] as? String) ?? "", w: CGFloat((body["w"] as? NSNumber)?.doubleValue ?? 780),
                          h: CGFloat((body["h"] as? NSNumber)?.doubleValue ?? 800), payload: p, onlyUpdate: k == "tgu" || k == "viewu")
            }
            return
        }
        if action == "winclose" {
            if let id = body["id"] as? String { kids[id]?.win.close() }
            return
        }
        if action == "syncchoose" { chooseSyncFolder(nil); return }
        if action == "syncstop" { stopSync(nil); return }
        if action == "url" {
            if let u = body["u"] as? String, (u.hasPrefix("https://geojson.io/") || u.hasPrefix("https://www.google.com/maps/")), let url = URL(string: u) {
                NSWorkspace.shared.open(url)
            }
            return
        }
        guard let name = body["n"] as? String,
              let b64 = body["d"] as? String,
              let data = Data(base64Encoded: b64) else { return }
        let safeName = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")

        if action == "airdrop" {
            let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let file = dir.appendingPathComponent(safeName)
            guard (try? data.write(to: file)) != nil else { return }
            if let service = NSSharingService(named: .sendViaAirDrop), service.canPerform(withItems: [file]) {
                service.perform(withItems: [file])
            } else {
                let picker = NSSharingServicePicker(items: [file])
                picker.show(relativeTo: .zero, of: web, preferredEdge: .minY)
            }
        } else if action == "syncwrite" {
            if let dir = syncFolder { try? data.write(to: dir.appendingPathComponent(safeName), options: .atomic) }
        } else if action == "save" {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = safeName
            panel.allowsOtherFileTypes = true
            panel.beginSheetModal(for: window) { response in
                if response == .OK, let url = panel.url { try? data.write(to: url) }
            }
        }
    }

    // Selector de archivos para <input type="file">
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    // MARK: Acciones del menú
    @objc func runJS(_ sender: NSMenuItem) {
        if let js = sender.representedObject as? String { web.evaluateJavaScript(js, completionHandler: nil) }
    }

    @objc func openFile(_ sender: NSMenuItem) {
        guard let kind = sender.representedObject as? String else { return }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = (kind == "gpx")
        panel.beginSheetModal(for: window) { response in
            guard response == .OK else { return }
            for url in panel.urls {
                guard let data = try? Data(contentsOf: url) else { continue }
                let name = url.lastPathComponent.replacingOccurrences(of: "'", with: "").replacingOccurrences(of: "\\", with: "")
                self.web.evaluateJavaScript("nativeFile('\(kind)','\(name)','\(data.base64EncodedString())')", completionHandler: nil)
            }
        }
    }

    @objc func showAbout(_ sender: Any?) {
        let attrs: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 11), .foregroundColor: NSColor.labelColor]
        let credits = NSMutableAttributedString(string: "\(L("by", "Creado por")) beltxo84\n", attributes: attrs)
        credits.append(NSAttributedString(string: "beltxo84@proton.me", attributes: [
            .font: NSFont.systemFont(ofSize: 11),
            .link: URL(string: "mailto:beltxo84@proton.me")!
        ]))
        NSApp.orderFrontStandardAboutPanel(options: [
            NSApplication.AboutPanelOptionKey.applicationName: ".workout designer",
            NSApplication.AboutPanelOptionKey.applicationVersion: pageVersion,
            NSApplication.AboutPanelOptionKey.version: "",
            NSApplication.AboutPanelOptionKey.credits: credits
        ])
    }

    // MARK: Sincronización con una carpeta
    func jsString(_ text: String) -> String {
        if let d = try? JSONSerialization.data(withJSONObject: [text]), let t = String(data: d, encoding: .utf8) { return t + "[0]" }
        return "\"\""
    }

    func onReady() {
        if syncFolder == nil, let path = UserDefaults.standard.string(forKey: "syncFolder"),
           FileManager.default.fileExists(atPath: path) {
            syncFolder = URL(fileURLWithPath: path, isDirectory: true)
        }
        guard let dir = syncFolder else { return }
        web.evaluateJavaScript("syncOn(\(jsString(dir.lastPathComponent)))", completionHandler: nil)
        startSyncTimer()
        readAll(force: true)
    }

    @objc func undoPage(_ sender: Any?) { web.evaluateJavaScript("undoApp()", completionHandler: nil) }
    @objc func redoPage(_ sender: Any?) { web.evaluateJavaScript("redoApp()", completionHandler: nil) }

    @objc func chooseSyncFolder(_ sender: NSMenuItem?) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.canCreateDirectories = true
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { return }
            self.syncFolder = url
            self.seen = [:]
            UserDefaults.standard.set(url.path, forKey: "syncFolder")
            self.web.evaluateJavaScript("syncOn(\(self.jsString(url.lastPathComponent)))", completionHandler: nil)
            self.startSyncTimer()
            self.readAll(force: true)
        }
    }

    @objc func stopSync(_ sender: NSMenuItem?) {
        syncTimer?.invalidate(); syncTimer = nil
        syncFolder = nil
        UserDefaults.standard.removeObject(forKey: "syncFolder")
        web.evaluateJavaScript("syncOff()", completionHandler: nil)
    }

    func startSyncTimer() {
        syncTimer?.invalidate()
        syncTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { [weak self] _ in
            self?.readAll(force: false)
        }
    }

    // Lee los archivos de los demás equipos y se los pasa a la página, que los fusiona.
    func readAll(force: Bool) {
        guard let dir = syncFolder,
              let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey]) else { return }
        var changed = force
        var texts: [String] = []
        for f in files where f.lastPathComponent.hasPrefix("workout-designer-") && f.pathExtension == "json" {
            let mod = (try? f.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? Date.distantPast
            if seen[f.lastPathComponent] != mod { changed = true; seen[f.lastPathComponent] = mod }
            if let text = try? String(contentsOf: f, encoding: .utf8), !text.isEmpty { texts.append(text) }
        }
        guard changed, !texts.isEmpty,
              let data = try? JSONSerialization.data(withJSONObject: texts),
              let js = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("syncIn(\(js))", completionHandler: nil)
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        // «Enviar el entrenamiento por AirDrop» solo cuando la pestaña Diseñar está visible
        if (item.representedObject as? String) == "enviar()" { return currentTab == "d" }
        return true
    }

    // MARK: Menú del sistema
    func buildMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem(); main.addItem(appItem)
        let app = NSMenu(); appItem.submenu = app
        let about = app.addItem(withTitle: L("about", "Acerca de .workout designer"), action: #selector(showAbout(_:)), keyEquivalent: "")
        about.target = self
        let comp = app.addItem(withTitle: L("compat", "Compatibilidad de la app"), action: #selector(runJS(_:)), keyEquivalent: "")
        comp.target = self
        comp.representedObject = "showCompat()"
        let upd = app.addItem(withTitle: L("upd", "Buscar actualizaciones…"), action: #selector(checkNow(_:)), keyEquivalent: "")
        upd.target = self
        app.addItem(.separator())
        let prefs = app.addItem(withTitle: L("prefs", "Preferencias…"), action: #selector(runJS(_:)), keyEquivalent: ",")
        prefs.target = self
        prefs.representedObject = "prefOpen()"
        app.addItem(.separator())
        app.addItem(withTitle: L("hide", "Ocultar .workout designer"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(.separator())
        app.addItem(withTitle: L("quit", "Salir de .workout designer"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let fileItem = NSMenuItem(); main.addItem(fileItem)
        let file = NSMenu(title: L("file", "Archivo")); fileItem.submenu = file
        func add(_ title: String, _ key: String, _ mods: NSEvent.ModifierFlags, _ sel: Selector, _ obj: String) {
            let item = NSMenuItem(title: title, action: sel, keyEquivalent: key)
            item.keyEquivalentModifierMask = mods
            item.target = self
            item.representedObject = obj
            file.addItem(item)
        }
        add(L("new", "Diseñar nuevo entrenamiento"), "n", [.command], #selector(runJS(_:)), "nuevo()")
        add(L("open", "Abrir .workout"), "o", [.command], #selector(openFile(_:)), "workout")
        add(L("save", "Guardar"), "s", [.command], #selector(runJS(_:)), "guardar()")
        file.addItem(.separator())
        add(L("dl", "Descargar .workout"), "s", [.command, .shift], #selector(runJS(_:)), "bajar()")
        add(L("share", "Enviar el entrenamiento por AirDrop"), "", [], #selector(runJS(_:)), "enviar()")
        file.addItem(.separator())
        add(L("frm", "Registrar entrenamiento completado"), "r", [.command], #selector(runJS(_:)), "frmNew()")
        add(L("bulk", "Carga de .GPX, .FIT o .TCX…"), "", [], #selector(openFile(_:)), "gpx")
        file.addItem(.separator())
        add(L("backup", "Hacer copia de seguridad…"), "", [], #selector(runJS(_:)), "backup()")
        add(L("restore", "Cargar copia de seguridad…"), "", [], #selector(openFile(_:)), "backup")

        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: L("edit", "Edición")); editItem.submenu = edit
        let undo = edit.addItem(withTitle: L("undo", "Deshacer"), action: #selector(undoPage(_:)), keyEquivalent: "z"); undo.target = self
        let redo = edit.addItem(withTitle: L("redo", "Rehacer"), action: #selector(redoPage(_:)), keyEquivalent: "z"); redo.target = self
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: L("cut", "Cortar"), action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: L("copy", "Copiar"), action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: L("paste", "Pegar"), action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: L("selall", "Seleccionar todo"), action: #selector(NSResponder.selectAll(_:)), keyEquivalent: "a")
        for it in edit.items { it.tag = 7 }
        edit.delegate = self
        editMenu = edit

        let planItem = NSMenuItem(); main.addItem(planItem)
        let plan = NSMenu(title: L("plans", "Planes de entrenamiento")); planItem.submenu = plan
        func addPlan(_ title: String, _ key: String, _ mods: NSEvent.ModifierFlags, _ sel: Selector, _ obj: String) {
            let item = NSMenuItem(title: title, action: sel, keyEquivalent: key)
            item.keyEquivalentModifierMask = mods
            item.target = self
            item.representedObject = obj
            plan.addItem(item)
        }
        addPlan(L("pnew", "Nuevo plan de entrenamiento"), "n", [.command, .option], #selector(runJS(_:)), "planMenu('new')")
        addPlan(L("pload", "Cargar plan de entrenamiento…"), "o", [.command, .option], #selector(openFile(_:)), "plan")
        plan.addItem(.separator())
        addPlan(L("psave", "Guardar plan de entrenamiento"), "s", [.command, .option], #selector(runJS(_:)), "planMenu('save')")
        addPlan(L("pdl", "Descargar plan de entrenamiento"), "s", [.command, .option, .shift], #selector(runJS(_:)), "planMenu('dl')")
        plan.addItem(.separator())
        addPlan(L("plib", "Planes de entrenamiento guardados"), "", [], #selector(runJS(_:)), "planMenu('lib')")

        // Equipamiento (2.1.0), a la derecha de Planes de entrenamiento
        let eqItem = NSMenuItem(); main.addItem(eqItem)
        let eq = NSMenu(title: L("eq", "Equipamiento")); eqItem.submenu = eq
        let eqNew = NSMenuItem(title: L("eqnew", "Registrar nuevo equipamiento…"), action: #selector(runJS(_:)), keyEquivalent: "e")
        eqNew.keyEquivalentModifierMask = [.command, .option]; eqNew.target = self; eqNew.representedObject = "eqNew()"; eq.addItem(eqNew)
        let eqList = NSMenuItem(title: L("eqlist", "Ver equipamiento registrado"), action: #selector(runJS(_:)), keyEquivalent: "e")
        eqList.keyEquivalentModifierMask = [.command, .shift]; eqList.target = self; eqList.representedObject = "eqList()"; eq.addItem(eqList)

        NSApp.mainMenu = main
        // macOS mete sus opciones en Edición al arrancar o al abrir el menú: se quitan también un poco después
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in self?.cleanEditMenu() }
    }

    var editMenu: NSMenu?
    func cleanEditMenu() {
        guard let m = editMenu else { return }
        for it in m.items.reversed() where it.tag != 7 { m.removeItem(it) }
    }
}

// Edición: solo nuestras opciones (sin Writing Tools, Autorrelleno, Iniciar dictado ni Emojis y símbolos)
extension AppDelegate: NSMenuDelegate {
    func menuNeedsUpdate(_ menu: NSMenu) { if menu === editMenu { cleanEditMenu() } }
    func menuWillOpen(_ menu: NSMenu) { if menu === editMenu { cleanEditMenu() } }
}

UserDefaults.standard.set(true, forKey: "NSDisabledDictationMenuItem")
UserDefaults.standard.set(true, forKey: "NSDisabledCharacterPaletteMenuItem")

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
