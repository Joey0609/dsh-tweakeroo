import { execFile, spawn } from 'node:child_process'
import { join, win32 } from 'node:path'

/**
 * Build the Windows PowerShell script that locates the Electron parent's visible
 * main window and brings it to the foreground past Windows ForegroundLockTimeout.
 * Never accepts a PID, HWND, or script fragment from HTTP clients.
 */
export function activationScript(parentPid, waitMs = 0) {
  if (!Number.isSafeInteger(parentPid) || parentPid <= 0) throw new Error('Invalid parent PID')
  const boundedWait = Number.isFinite(waitMs) ? Math.max(0, Math.min(3000, Math.floor(waitMs))) : 0
  return `
$ErrorActionPreference = 'Stop'
$parentPid = ${parentPid}
$waitMs = ${boundedWait}
$app = Get-Process -Id $parentPid -ErrorAction SilentlyContinue
if (-not $app -or $app.ProcessName -ne 'DeepSeek Harness') { Write-Output 'MISSING'; exit 0 }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class WindowActivator {
  delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int nCmdShow);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
  [DllImport("user32.dll")] static extern int GetWindowTextLengthW(IntPtr hwnd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr hwnd, int nIndex);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd, IntPtr insertAfter, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
  const uint SWP_NOSIZE = 0x0001, SWP_NOMOVE = 0x0002, SWP_SHOWWINDOW = 0x0040;
  const int GWL_EXSTYLE = -20, WS_EX_TOPMOST = 0x00000008;
  const int SW_SHOW = 5, SW_RESTORE = 9;

  public static IntPtr FindVisibleWindow(uint pid, IntPtr preferred) {
    if (preferred != IntPtr.Zero && IsWindowVisible(preferred)) {
      uint owner;
      GetWindowThreadProcessId(preferred, out owner);
      if (owner == pid) return preferred;
    }
    IntPtr found = IntPtr.Zero;
    EnumWindows((hwnd, lParam) => {
      uint owner;
      GetWindowThreadProcessId(hwnd, out owner);
      if (owner != pid || !IsWindowVisible(hwnd)) return true;
      if (GetWindow(hwnd, 4 /* GW_OWNER */) != IntPtr.Zero) return true;
      if (GetWindowTextLengthW(hwnd) > 0) { found = hwnd; return false; }
      if (found == IntPtr.Zero) found = hwnd;
      return true;
    }, IntPtr.Zero);
    return found;
  }

  public static bool Raise(IntPtr hwnd) {
    if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
    else ShowWindow(hwnd, SW_SHOW);
    if (SetForegroundWindow(hwnd) && GetForegroundWindow() == hwnd) return true;

    bool wasTopMost = (GetWindowLongW(hwnd, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0;
    uint ignored;
    IntPtr fg = GetForegroundWindow();
    uint fgTid = fg != IntPtr.Zero ? GetWindowThreadProcessId(fg, out ignored) : 0;
    uint targetTid = GetWindowThreadProcessId(hwnd, out ignored);
    uint curTid = GetCurrentThreadId();
    bool attachedFg = false, attachedTarget = false;
    try {
      if (fgTid != 0 && fgTid != curTid) attachedFg = AttachThreadInput(curTid, fgTid, true);
      if (targetTid != 0 && targetTid != curTid && targetTid != fgTid) attachedTarget = AttachThreadInput(curTid, targetTid, true);
      BringWindowToTop(hwnd);
      SetForegroundWindow(hwnd);
      if (GetForegroundWindow() != hwnd) {
        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        BringWindowToTop(hwnd);
        SetForegroundWindow(hwnd);
        if (!wasTopMost) {
          SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        }
      }
      return GetForegroundWindow() == hwnd;
    } finally {
      if (attachedTarget) AttachThreadInput(curTid, targetTid, false);
      if (attachedFg) AttachThreadInput(curTid, fgTid, false);
    }
  }
}
'@
$deadline = [DateTime]::UtcNow.AddMilliseconds($waitMs)
$hwnd = [IntPtr]::Zero
while ($true) {
  $app.Refresh()
  if ($app.HasExited) { Write-Output 'MISSING'; exit 0 }
  $hwnd = [WindowActivator]::FindVisibleWindow([uint32]$parentPid, $app.MainWindowHandle)
  if ($hwnd -ne [IntPtr]::Zero -or [DateTime]::UtcNow -ge $deadline) { break }
  Start-Sleep -Milliseconds 50
}
if ($hwnd -eq [IntPtr]::Zero) { Write-Output 'HIDDEN'; exit 0 }
if ([WindowActivator]::Raise($hwnd)) { Write-Output 'FOCUSED' } else { Write-Output 'UNFOCUSED' }
`
}

function createWindowRaiser(runtime = process) {
  return (waitMs = 0) => new Promise((resolve) => {
    const sysRoot = runtime.env?.SystemRoot
    if (!sysRoot || !Number.isSafeInteger(runtime.ppid) || runtime.ppid <= 0) {
      resolve('FAILED')
      return
    }
    const exe = join(sysRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const encoded = Buffer.from(activationScript(runtime.ppid, waitMs), 'utf16le').toString('base64')
    const timeout = 6000 + (Number.isFinite(waitMs) ? Math.max(0, Math.min(3000, waitMs)) : 0)
    execFile(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true, timeout }, (err, out) => {
      if (err) {
        console.warn('[tweakeroo] Desktop window raise failed:', err.code || err.message)
        resolve('FAILED')
        return
      }
      const lines = String(out).trim().split(/\r?\n/)
      resolve(lines[lines.length - 1]?.trim() || 'FAILED')
    })
  })
}

// Desktop runs the Host with its own executable in Electron's Node mode.
// Raising a visible/minimized window directly via Win32 bypasses Windows'
// ForegroundLockTimeout when DSH is occluded behind another window.
// When hidden to the tray (no visible HWND), relaunching with dsh://open
// asks the existing Electron owner to call window.show() first, then raises it.
export function createDesktopActivator(runtime = process, launch = spawn, raiseWindow) {
  const exe = runtime.execPath
  const supported = runtime.platform === 'win32' && !!runtime.versions.electron &&
    win32.isAbsolute(exe) && win32.basename(exe).toLowerCase() === 'deepseek harness.exe'
  const raiser = raiseWindow === undefined
    ? (launch === spawn ? createWindowRaiser(runtime) : null)
    : raiseWindow
  let nextAllowed = 0
  let busy = false

  async function launchProtocol() {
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

  return async () => {
    if (!supported || busy || Date.now() < nextAllowed) return false
    busy = true
    nextAllowed = Date.now() + 1000
    try {
      if (raiser) {
        const status = await raiser(0)
        if (status === 'FOCUSED') return true
        if (status === 'UNFOCUSED') {
          await launchProtocol()
          return true
        }
        if (status === 'HIDDEN') {
          const launched = await launchProtocol()
          if (!launched) return false
          await raiser(1500)
          return true
        }
      }
      return await launchProtocol()
    } finally {
      busy = false
    }
  }
}
