import { execFile } from 'node:child_process'
import { join } from 'node:path'

// Desktop starts the plugin Host as a direct child. Never accept a PID,
// window handle or script from the HTTP client. FLASHW_TRAY means taskbar.
export function flashScript(parentPid) {
  if (!Number.isSafeInteger(parentPid) || parentPid <= 0) throw new Error('Invalid parent PID')
  return `
$ErrorActionPreference = 'Stop'
$app = Get-Process -Id ${parentPid}
if ($app.ProcessName -ne 'DeepSeek Harness' -or $app.MainWindowHandle -eq 0) { return }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class TaskbarAttention {
  [StructLayout(LayoutKind.Sequential)]
  struct Info { public uint size; public IntPtr hwnd; public uint flags, count, timeout; }
  [DllImport("user32.dll")] static extern bool FlashWindowEx(ref Info info);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  public static bool Request(IntPtr hwnd, uint target) {
    uint owner, active;
    GetWindowThreadProcessId(hwnd, out owner);
    GetWindowThreadProcessId(GetForegroundWindow(), out active);
    if (owner != target || active == target) return false;
    var info = new Info { size = (uint)Marshal.SizeOf(typeof(Info)), hwnd = hwnd, flags = 2, count = 3 };
    FlashWindowEx(ref info);
    return true;
  }
}
'@
$app.Refresh()
[TaskbarAttention]::Request($app.MainWindowHandle, $app.Id)
`
}

let busy = false
let nextAllowed = 0
/**
 * Flash the Windows Electron parent window taskbar button via PowerShell with debouncing.
 */
export async function flashTaskbar() {
  if (process.platform !== 'win32' || !process.env.SystemRoot || !process.versions.electron) return false
  if (busy || Date.now() < nextAllowed) return false
  busy = true
  nextAllowed = Date.now() + 2500
  try {
    const exe = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const args = ['-NoProfile', '-NonInteractive', '-Command', flashScript(process.ppid)]
    return await new Promise(resolve => {
      execFile(exe, args, { windowsHide: true, timeout: 8000 }, (err, out) => {
        if (err) console.warn('[tweakeroo] Taskbar flash failed:', err.code)
        resolve(!err && out.trim() === 'True')
      })
    })
  } finally { busy = false }
}
