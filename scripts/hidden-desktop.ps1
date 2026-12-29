# Starts a program on a desktop of its own, which nobody sees, and waits until it ends or the time is over.
# With -SaveAs it also answers one save dialog of that program with this file. Used by check-packed.mjs.
param([string]$Exe, [string]$Words, [int]$Seconds = 90, [string]$SaveAs = "")
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Hidden {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r; public string desktop; public string title; public int x, y, w, h, cx, cy, fill, flags; public short show, cb2; public IntPtr r2, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr p, t; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktopW(string name, IntPtr a, IntPtr b, int f, uint access, IntPtr s);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr d);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessW(string app, string line, IntPtr a, IntPtr b, bool inherit, uint flags, IntPtr env, string dir, ref SI si, out PI pi);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  delegate bool Each(IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumDesktopWindows(IntPtr d, Each f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr w, Each f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr w, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr w, System.Text.StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageW(IntPtr w, uint m, IntPtr a, string b);
  [DllImport("user32.dll")] static extern IntPtr SendMessageW(IntPtr w, uint m, IntPtr a, IntPtr b);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageW")] static extern IntPtr ReadMessageW(IntPtr w, uint m, IntPtr a, System.Text.StringBuilder b);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr w, uint m, IntPtr a, IntPtr b);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr w);
  static string Class(IntPtr w) { var s = new System.Text.StringBuilder(200); GetClassNameW(w, s, 200); return s.ToString(); }
  static string Typed(IntPtr w) { var s = new System.Text.StringBuilder(600); ReadMessageW(w, 0x000D, (IntPtr)600, s); return s.ToString(); }
  static string Title(IntPtr w) { var s = new System.Text.StringBuilder(300); GetWindowTextW(w, s, 300); return s.ToString(); }
  // Is the box in the lower part of the dialog, where the file name stands? The address line above has the same kind of box.
  static bool Lower(IntPtr w) { for (; w != IntPtr.Zero; w = GetParent(w)) if (Class(w) == "DUIViewWndClassName") return true; return false; }
  // Types the file name into a save dialog on that desktop and presses Save. Without the right box nothing is saved.
  static bool Answer(IntPtr desktop, string file) {
    IntPtr dialog = IntPtr.Zero, edit = IntPtr.Zero;
    EnumDesktopWindows(desktop, (w, l) => { if (Class(w) == "#32770" && IsWindowVisible(w)) { dialog = w; return false; } return true; }, IntPtr.Zero);
    if (dialog == IntPtr.Zero) return false;
    EnumChildWindows(dialog, (w, l) => { if (Class(w) == "Edit" && Typed(w) != "" && Lower(w)) { edit = w; return false; } return true; }, IntPtr.Zero);
    if (edit == IntPtr.Zero) { Console.WriteLine("dialog: no box for the file name yet"); Console.Out.Flush(); return false; }
    System.Threading.Thread.Sleep(600); SendMessageW(edit, 0x00B1, IntPtr.Zero, (IntPtr)(-1)); SendMessageW(edit, 0x00C2, (IntPtr)1, file); System.Threading.Thread.Sleep(400);
    if (Typed(edit) != file) { Console.WriteLine("dialog: the file name was not taken"); Console.Out.Flush(); return true; }
    Console.WriteLine("dialog: " + Title(dialog)); Console.Out.Flush(); PostMessageW(dialog, 0x0111, (IntPtr)1, IntPtr.Zero); return true;
  }
  public static int Run(string exe, string words, int seconds, string saveAs) {
    var name = "cutroom-test-" + System.Diagnostics.Process.GetCurrentProcess().Id;
    var desktop = CreateDesktopW(name, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero);
    if (desktop == IntPtr.Zero) throw new Exception("no desktop");
    var si = new SI(); si.cb = Marshal.SizeOf(si); si.desktop = name; PI pi;
    if (!CreateProcessW(null, "\"" + exe + "\" " + words, IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref si, out pi)) throw new Exception("not started " + Marshal.GetLastWin32Error());
    Console.WriteLine("pid " + pi.pid); Console.Out.Flush();
    var ended = false; var answered = saveAs == "";
    for (var end = DateTime.Now.AddSeconds(seconds); DateTime.Now < end && !ended;) { ended = WaitForSingleObject(pi.p, 400) == 0; if (!ended && !answered) answered = Answer(desktop, saveAs); }
    if (!ended) { try { var k = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("taskkill", "/pid " + pi.pid + " /t /f") { UseShellExecute = false, CreateNoWindow = true }); k.WaitForExit(); } catch {} }
    CloseDesktop(desktop); Console.WriteLine(ended ? "ended by itself" : "stopped after " + seconds + " s"); return 0;
  }
}
'@
[Hidden]::Run($Exe, $Words, $Seconds, $SaveAs) | Out-Null
