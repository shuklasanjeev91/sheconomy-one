const { app, BrowserWindow, desktopCapturer, session, shell } = require('electron')
const path = require('path')

const PRODUCTION_URL = 'https://sheconomy.in'
const isDev = !app.isPackaged
const APP_URL = isDev ? (process.env.SHECONOMY_DESKTOP_URL || 'http://localhost:8081') : PRODUCTION_URL
if (isDev && ['sheconomy.in', 'www.sheconomy.in', 'sheconomy.com', 'www.sheconomy.com', 'sheconomy-one-eight.vercel.app'].includes(new URL(APP_URL).hostname)) {
  throw new Error('Desktop development must not target production')
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'SHEconomy',
    backgroundColor: '#fef5f9',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  const loadApp = () => win.loadURL(APP_URL).catch(() => showRecovery())
  const showRecovery = () => {
    if (!win.isDestroyed()) win.loadFile(path.join(__dirname, 'recovery.html')).catch(() => {})
  }
  win.webContents.on('render-process-gone', showRecovery)
  win.webContents.on('did-fail-load', (_event, code, _message, url, mainFrame) => {
    if (mainFrame && code !== -3 && url === APP_URL) showRecovery()
  })
  loadApp()

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    try {
      const target = new URL(url)
      if (win.webContents.getURL().startsWith('file:') && target.href === new URL(APP_URL).href) return
      const allowed = new URL(APP_URL)
      if (target.origin !== allowed.origin) {
        event.preventDefault()
        shell.openExternal(url)
      }
    } catch {
      event.preventDefault()
    }
  })


}

/**
 * Without a handler Electron rejects every getDisplayMedia call with
 * NotSupportedError, so meeting screen share never starts.
 */
function enableScreenShare() {
  session.defaultSession.setDisplayMediaRequestHandler(
    (request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          const screen = sources[0]
          if (!screen) {
            callback({})
            return
          }
          callback({
            video: screen,
            ...(request.audioRequested && process.platform === 'win32' ? { audio: 'loopback' } : {}),
          })
        })
        .catch(() => callback({}))
    },
    { useSystemPicker: true },
  )
}

app.whenReady().then(() => {
  enableScreenShare()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
