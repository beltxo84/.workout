// Puente igual que el del Mac: la página habla con «webkit.messageHandlers.native.postMessage(...)».
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("webkit", { messageHandlers: { native: { postMessage: m => ipcRenderer.send("native", m) } } });
if (process.argv.includes("--wd-child")) contextBridge.exposeInMainWorld("__child", true);
contextBridge.exposeInMainWorld("__wdwin", { icloud: process.argv.includes("--wd-icloud") });
