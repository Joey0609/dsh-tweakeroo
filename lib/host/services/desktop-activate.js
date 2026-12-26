import { spawn } from 'node:child_process'
import { win32 } from 'node:path'

// Desktop runs the Host with its own executable in Electron's Node mode.
// A normal launch forwards to the existing owner's focusPrimaryWindow(),
// including when the tray window has no visible MainWindowHandle.
export function createDesktopActivator(runtime = process, launch = spawn) {
  const exe = runtime.execPath
  const supported = runtime.platform === 'win32' && !!runtime.versions.electron &&
    win32.isAbsolute(exe) && win32.basename(exe).toLowerCase() === 'deepseek harness.exe'
  let nextAllowed = 0
  return async () => {
    if (!supported || Date.now() < nextAllowed) return false
    nextAllowed = Date.now() + 1000
    // Never forward Host/IPC configuration, plugin credentials or Node switches.
    const env = Object.fromEntries(Object.entries(runtime.env).filter(([key]) =>
      /^(SystemRoot|windir|SystemDrive|USERPROFILE|LOCALAPPDATA|APPDATA|TEMP|TMP|PATH|ProgramData|ProgramFiles|ComSpec|USERNAME|USERDOMAIN)$/i.test(key)))
    try {
      return await new Promise((resolve, reject) => {
        const child = launch(exe, ['dsh://open'], { cwd: win32.dirname(exe), env, stdio: 'ignore', shell: false })
        child.once('error', reject)
        child.once('spawn', () => { child.unref(); resolve(true) })
      })
    } catch (error) {
      console.warn('[tweakeroo] Desktop activation request failed:', error.code)
      return false
    }
  }
}
