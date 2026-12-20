import { spawn } from 'node:child_process'
import { join } from 'node:path'

const MAX_BADGE_COUNT = 999
const DEMO_SEQUENCE = Object.freeze([1, 2, 3])
const DEFAULT_DEMO_STEP_MS = 900
const DEFAULT_IDLE_MS = 15000

/**
 * Format an unread count into the taskbar badge glyph ('1'..'9', '9+', or '').
 */
export function formatBadgeLabel(count) {
  const n = Number(count)
  if (!Number.isFinite(n) || n <= 0) return ''
  const int = Math.floor(n)
  return int > 9 ? '9+' : String(int)
}

/**
 * Build the long-lived Windows PowerShell worker script that renders
 * centered badge icons and applies them via ITaskbarList3::SetOverlayIcon.
 * Never accepts a PID, HWND, or script fragment from HTTP clients.
 */
export function badgeWorkerScript(parentPid) {
  if (!Number.isSafeInteger(parentPid) || parentPid <= 0) {
    throw new Error('Invalid parent PID')
  }
  return `
$ErrorActionPreference = 'Stop'
$parentPid = ${parentPid}

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

[ComImport, Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ITaskbarList3 {
  [PreserveSig] int HrInit();
  [PreserveSig] int AddTab(IntPtr hwnd);
  [PreserveSig] int DeleteTab(IntPtr hwnd);
  [PreserveSig] int ActivateTab(IntPtr hwnd);
  [PreserveSig] int SetActiveAlt(IntPtr hwnd);
  [PreserveSig] int MarkFullscreenWindow(IntPtr hwnd, [MarshalAs(UnmanagedType.Bool)] bool fFullscreen);
  [PreserveSig] int SetProgressValue(IntPtr hwnd, ulong ullCompleted, ulong ullTotal);
  [PreserveSig] int SetProgressState(IntPtr hwnd, int tbpFlags);
  [PreserveSig] int RegisterTab(IntPtr hwndTab, IntPtr hwndMDI);
  [PreserveSig] int UnregisterTab(IntPtr hwndTab);
  [PreserveSig] int SetTabOrder(IntPtr hwndTab, IntPtr hwndInsertBefore);
  [PreserveSig] int SetTabActive(IntPtr hwndTab, IntPtr hwndMDI, uint dwReserved);
  [PreserveSig] int ThumbBarAddButtons(IntPtr hwnd, uint cButtons, IntPtr pButtons);
  [PreserveSig] int ThumbBarUpdateButtons(IntPtr hwnd, uint cButtons, IntPtr pButtons);
  [PreserveSig] int ThumbBarSetImageList(IntPtr hwnd, IntPtr himl);
  [PreserveSig] int SetOverlayIcon(IntPtr hwnd, IntPtr hIcon, [MarshalAs(UnmanagedType.LPWStr)] string pszDescription);
}

[ComImport, Guid("56fdf344-fd6d-11d0-958a-006097c9a090")]
public class TaskbarList {}

public sealed class TaskbarBadgeBridge : IDisposable {
  delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr hIcon);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] static extern int GetWindowTextLengthW(IntPtr hwnd);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);

  readonly uint _pid;
  readonly ITaskbarList3 _taskbar;
  readonly Dictionary<string, IntPtr> _cache = new Dictionary<string, IntPtr>(StringComparer.Ordinal);
  IntPtr _lastHwnd = IntPtr.Zero;

  public TaskbarBadgeBridge(uint pid) {
    _pid = pid;
    _taskbar = (ITaskbarList3)new TaskbarList();
    _taskbar.HrInit();
  }

  public IntPtr FindVisibleMainWindow(IntPtr preferred) {
    if (preferred != IntPtr.Zero && IsWindowVisible(preferred)) {
      uint owner;
      GetWindowThreadProcessId(preferred, out owner);
      if (owner == _pid) return preferred;
    }
    IntPtr found = IntPtr.Zero;
    EnumWindows((hwnd, lParam) => {
      uint owner;
      GetWindowThreadProcessId(hwnd, out owner);
      if (owner != _pid) return true;
      if (!IsWindowVisible(hwnd)) return true;
      if (GetWindow(hwnd, 4 /* GW_OWNER */) != IntPtr.Zero) return true;
      if (GetWindowTextLengthW(hwnd) > 0) {
        found = hwnd;
        return false;
      }
      if (found == IntPtr.Zero) found = hwnd;
      return true;
    }, IntPtr.Zero);
    return found;
  }

  public static Bitmap RenderBadgeBitmap(string label) {
    // Supersample at 4x (128x128) then downsample to 32x32 for crisp anti-aliased edges and exact centering.
    const int hi = 128;
    const int size = 32;
    using (var hiBmp = new Bitmap(hi, hi, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
    using (var g = Graphics.FromImage(hiBmp)) {
      g.SmoothingMode = SmoothingMode.HighQuality;
      g.CompositingQuality = CompositingQuality.HighQuality;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.Clear(Color.Transparent);

      float pad = 6.0f;
      float diam = hi - pad * 2.0f;
      float center = hi / 2.0f;

      using (var fill = new SolidBrush(Color.FromArgb(255, 28, 29, 34)))
      using (var ring = new Pen(Color.FromArgb(215, 255, 255, 255), 5.0f)) {
        g.FillEllipse(fill, pad, pad, diam, diam);
        g.DrawEllipse(ring, pad + 2.5f, pad + 2.5f, diam - 5.0f, diam - 5.0f);
      }

      float emSize = label.Length > 1 ? 60.0f : 80.0f;
      using (var family = new FontFamily("Segoe UI"))
      using (var path = new GraphicsPath())
      using (var sf = new StringFormat(StringFormat.GenericTypographic)) {
        sf.FormatFlags |= StringFormatFlags.NoWrap | StringFormatFlags.MeasureTrailingSpaces;
        path.AddString(label, family, (int)FontStyle.Bold, emSize, PointF.Empty, sf);
        var bounds = path.GetBounds();
        if (bounds.Width > 0 && bounds.Height > 0) {
          float maxW = diam * 0.72f;
          float maxH = diam * 0.64f;
          float scale = Math.Min(1.0f, Math.Min(maxW / bounds.Width, maxH / bounds.Height));
          float cx = bounds.Left + bounds.Width * 0.5f;
          float cy = bounds.Top + bounds.Height * 0.5f;
          // Optical correction: '1' has a left serif that shifts raw ink bbox slightly left.
          float opticalX = label == "1" ? -2.2f : 0.0f;
          using (var m = new Matrix()) {
            m.Translate(center + opticalX - cx * scale, center - cy * scale);
            if (scale < 1.0f) m.Scale(scale, scale);
            path.Transform(m);
          }
          g.FillPath(Brushes.White, path);
        }
      }

      var outBmp = new Bitmap(size, size, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
      using (var og = Graphics.FromImage(outBmp)) {
        og.CompositingMode = CompositingMode.SourceCopy;
        og.CompositingQuality = CompositingQuality.HighQuality;
        og.InterpolationMode = InterpolationMode.HighQualityBicubic;
        og.SmoothingMode = SmoothingMode.HighQuality;
        og.PixelOffsetMode = PixelOffsetMode.HighQuality;
        og.DrawImage(hiBmp, 0, 0, size, size);
      }
      return outBmp;
    }
  }

  IntPtr GetOrCreateIcon(string label) {
    IntPtr cached;
    if (_cache.TryGetValue(label, out cached) && cached != IntPtr.Zero) return cached;
    using (var bmp = RenderBadgeBitmap(label)) {
      IntPtr hIcon = bmp.GetHicon();
      _cache[label] = hIcon;
      return hIcon;
    }
  }

  public string SetBadge(IntPtr preferredHwnd, string label) {
    var hwnd = FindVisibleMainWindow(preferredHwnd);
    if (hwnd == IntPtr.Zero) return "SKIP";
    _lastHwnd = hwnd;
    IntPtr hIcon = GetOrCreateIcon(label);
    int hr = _taskbar.SetOverlayIcon(hwnd, hIcon, label + " unread");
    return hr == 0 ? "OK" : ("ERR:0x" + hr.ToString("X8"));
  }

  public string ClearBadge(IntPtr preferredHwnd) {
    var hwnd = FindVisibleMainWindow(preferredHwnd);
    if (hwnd == IntPtr.Zero) hwnd = _lastHwnd;
    if (hwnd == IntPtr.Zero) return "SKIP";
    int hr = _taskbar.SetOverlayIcon(hwnd, IntPtr.Zero, "");
    return hr == 0 ? "OK" : ("ERR:0x" + hr.ToString("X8"));
  }

  public void Dispose() {
    try {
      if (_lastHwnd != IntPtr.Zero) _taskbar.SetOverlayIcon(_lastHwnd, IntPtr.Zero, "");
    } catch {}
    foreach (var kv in _cache) {
      if (kv.Value != IntPtr.Zero) {
        try { DestroyIcon(kv.Value); } catch {}
      }
    }
    _cache.Clear();
  }
}
'@

$app = Get-Process -Id $parentPid -ErrorAction SilentlyContinue
if (-not $app -or $app.ProcessName -ne 'DeepSeek Harness') { exit 0 }

$bridge = New-Object TaskbarBadgeBridge([uint32]$parentPid)
try {
  [Console]::Out.WriteLine('READY')
  [Console]::Out.Flush()
  while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $cmd = $line.Trim()
    if ($cmd -eq '' ) { continue }
    if ($cmd -eq 'EXIT') { break }
    $app.Refresh()
    if ($app.HasExited) { break }
    $hwnd = $app.MainWindowHandle
    if ($cmd -eq 'CLEAR') {
      $res = $bridge.ClearBadge($hwnd)
      [Console]::Out.WriteLine($res)
      [Console]::Out.Flush()
    } elseif ($cmd -match '^SET ([1-9]|9\+)$') {
      $label = $Matches[1]
      $res = $bridge.SetBadge($hwnd, $label)
      [Console]::Out.WriteLine($res)
      [Console]::Out.Flush()
    } else {
      [Console]::Out.WriteLine('ERR:INVALID')
      [Console]::Out.Flush()
    }
  }
} finally {
  $bridge.Dispose()
}
`
}

function isSupportedPlatform(env = process.env, versions = process.versions, platform = process.platform) {
  return platform === 'win32' && Boolean(env?.SystemRoot) && Boolean(versions?.electron)
}

/**
 * Create the Host-side Windows taskbar unread badge service.
 * Keeps zero background processes when idle/cleared, and spawns a lightweight
 * PowerShell worker on demand when displaying a badge or running a demo.
 */
export function createTaskbarBadgeService(options = {}) {
  const spawnFn = typeof options.spawn === 'function' ? options.spawn : spawn
  const parentPid = options.parentPid ?? process.ppid
  const demoStepMs = Number.isFinite(options.demoStepMs) ? Math.max(50, options.demoStepMs) : DEFAULT_DEMO_STEP_MS
  const idleMs = Number.isFinite(options.idleMs) ? Math.max(0, options.idleMs) : DEFAULT_IDLE_MS
  const supported = typeof options.supported === 'boolean' ? options.supported : isSupportedPlatform()

  let disposed = false
  let worker = null
  let lastCount = 0
  let appliedLabel = ''
  let demoTimers = []
  let demoActive = false
  let idleTimer = null

  function clearIdleTimer() {
    if (idleTimer !== null) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
  }

  function scheduleIdleShutdown() {
    clearIdleTimer()
    if (disposed || !worker || appliedLabel !== '' || demoActive) return
    if (idleMs === 0) {
      stopWorker()
      return
    }
    idleTimer = setTimeout(() => {
      idleTimer = null
      if (!disposed && appliedLabel === '' && !demoActive) stopWorker()
    }, idleMs)
    idleTimer.unref?.()
  }

  function clearDemoTimers() {
    for (const id of demoTimers) clearTimeout(id)
    demoTimers = []
    demoActive = false
  }

  function ensureWorker() {
    if (!supported || disposed) return null
    if (worker && !worker.killed && worker.exitCode === null) return worker
    const exe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const encoded = Buffer.from(badgeWorkerScript(parentPid), 'utf16le').toString('base64')
    const child = spawnFn(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })
    worker = child
    child.stdout?.on?.('data', (chunk) => {
      for (const rawLine of String(chunk).split(/\r?\n/)) {
        const line = rawLine.trim()
        if (line.startsWith('ERR:')) console.warn('[tweakeroo] Taskbar badge:', line)
      }
    })
    child.stderr?.resume?.()
    child.on?.('error', (err) => {
      if (worker === child) worker = null
      console.warn('[tweakeroo] Taskbar badge worker error:', err?.code || err?.message)
    })
    child.on?.('exit', () => {
      if (worker === child) {
        worker = null
        clearIdleTimer()
      }
    })
    return child
  }

  function writeCommand(cmd) {
    if (!supported || disposed) return false
    const child = ensureWorker()
    if (!child || !child.stdin || child.stdin.destroyed) return false
    try {
      child.stdin.write(`${cmd}\n`)
      return true
    } catch {
      return false
    }
  }

  function stopWorker() {
    clearIdleTimer()
    const child = worker
    worker = null
    if (!child) return
    try {
      if (child.stdin && !child.stdin.destroyed) {
        child.stdin.write('CLEAR\nEXIT\n')
        child.stdin.end()
      } else {
        child.kill?.()
      }
    } catch {
      try { child.kill?.() } catch { /* ignore */ }
    }
  }

  function applyLabel(label) {
    if (!supported || disposed) return false
    if (!label) {
      const hadBadge = appliedLabel !== ''
      appliedLabel = ''
      if (!worker) return true
      const ok = writeCommand('CLEAR')
      scheduleIdleShutdown()
      return hadBadge ? ok : true
    }
    clearIdleTimer()
    if (label === appliedLabel && worker && !worker.killed && worker.exitCode === null) {
      return true
    }
    appliedLabel = label
    return writeCommand(`SET ${label}`)
  }

  function normalizeCount(raw) {
    const n = Number(raw)
    if (!Number.isInteger(n) || n < 0 || n > MAX_BADGE_COUNT) {
      throw new Error('Invalid badge count')
    }
    return n
  }

  function setCount(rawCount, { cancelDemo = false } = {}) {
    const count = normalizeCount(rawCount)
    lastCount = count
    if (!supported || disposed) return { supported: false, count, label: formatBadgeLabel(count) }
    if (demoActive) {
      if (cancelDemo) clearDemoTimers()
      else return { supported: true, count, label: formatBadgeLabel(count), deferred: true }
    }
    const label = formatBadgeLabel(count)
    applyLabel(label)
    return { supported: true, count, label }
  }

  function runDemo() {
    if (!supported || disposed) {
      return { supported: false, demoing: false, durationMs: 0 }
    }
    clearDemoTimers()
    demoActive = true
    const durationMs = DEMO_SEQUENCE.length * demoStepMs
    DEMO_SEQUENCE.forEach((stepCount, index) => {
      const delay = index * demoStepMs
      if (delay === 0) {
        applyLabel(formatBadgeLabel(stepCount))
      } else {
        const t = setTimeout(() => {
          if (disposed || !demoActive) return
          applyLabel(formatBadgeLabel(stepCount))
        }, delay)
        t.unref?.()
        demoTimers.push(t)
      }
    })
    const finish = setTimeout(() => {
      clearDemoTimers()
      if (disposed) return
      applyLabel(formatBadgeLabel(lastCount))
    }, durationMs)
    finish.unref?.()
    demoTimers.push(finish)
    return { supported: true, demoing: true, durationMs }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    clearDemoTimers()
    appliedLabel = ''
    lastCount = 0
    stopWorker()
  }

  return {
    supported,
    setCount,
    runDemo,
    dispose,
    getState() {
      return {
        supported,
        lastCount,
        appliedLabel,
        demoActive,
        workerActive: Boolean(worker && !worker.killed && worker.exitCode === null),
      }
    },
  }
}
