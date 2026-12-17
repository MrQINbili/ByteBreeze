using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using static ByteBreezeShield.Program;

namespace ByteBreezeShield;

internal static class WindowsShield
{
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_SYSKEYUP = 0x0105;
    private const uint WM_SYSCOMMAND = 0x0112;
    private static readonly IntPtr HWND_BROADCAST = new(0xFFFF);
    private static readonly IntPtr SC_MONITORPOWER = new(0xF170);
    private const uint SMTO_ABORTIFHUNG = 0x0002;
    private const uint MOUSEEVENTF_MOVE = 0x0001;

    private delegate IntPtr HookProc(int code, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct Msg
    {
        public IntPtr hwnd;
        public uint message;
        public UIntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, HookProc callback, IntPtr module, uint threadId);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UnhookWindowsHookEx(IntPtr hook);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr GetModuleHandle(string? name);

    [DllImport("user32.dll")]
    private static extern int GetMessage(out Msg msg, IntPtr hwnd, uint min, uint max);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref Msg msg);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref Msg msg);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam, uint flags, uint timeout, out IntPtr result);

    [DllImport("user32.dll")]
    private static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extraInfo);

    [DllImport("user32.dll")]
    private static extern int ShowCursor(bool show);

    [DllImport("user32.dll")]
    private static extern IntPtr SetCursor(IntPtr cursor);

    private static HoldTracker? tracker;
    private static IntPtr hook = IntPtr.Zero;
    private static HookProc? hookCallback;
    private static int cursorHideCalls;

    private static readonly Dictionary<int, string> VkTokens = new()
    {
        [0xA0] = "ShiftLeft", [0xA1] = "ShiftRight", [0xA2] = "ControlLeft", [0xA3] = "ControlRight",
        [0xA4] = "AltLeft", [0xA5] = "AltRight", [0x5B] = "MetaLeft", [0x5C] = "MetaRight",
        [0x30] = "Digit0", [0x31] = "Digit1", [0x32] = "Digit2", [0x33] = "Digit3", [0x34] = "Digit4",
        [0x35] = "Digit5", [0x36] = "Digit6", [0x37] = "Digit7", [0x38] = "Digit8", [0x39] = "Digit9",
        [0x20] = "Space", [0x0D] = "Enter", [0x09] = "Tab", [0x08] = "Backspace",
        [0x25] = "ArrowLeft", [0x27] = "ArrowRight", [0x26] = "ArrowUp", [0x28] = "ArrowDown",
        [0xBD] = "Minus", [0xBB] = "Equal", [0xDB] = "BracketLeft", [0xDD] = "BracketRight",
        [0xDC] = "Backslash", [0xBA] = "Semicolon", [0xDE] = "Quote", [0xBC] = "Comma",
        [0xBE] = "Period", [0xBF] = "Slash", [0xC0] = "Backquote",
        [0x70] = "F1", [0x71] = "F2", [0x72] = "F3", [0x73] = "F4", [0x74] = "F5", [0x75] = "F6",
        [0x76] = "F7", [0x77] = "F8", [0x78] = "F9", [0x79] = "F10", [0x7A] = "F11", [0x7B] = "F12"
    };

    public static int Run(string[] tokens, int holdMs)
    {
        if (tokens.Length == 0) throw new InvalidOperationException("未提供可用的退出快捷键");
        tracker = new HoldTracker(tokens, holdMs,
            (pressed, remaining) => Emit(new { type = "progress", pressed, remainingMs = Math.Round(remaining, 1), holdMs }),
            Unlock);
        hookCallback = Callback;
        hook = SetWindowsHookEx(WH_KEYBOARD_LL, hookCallback, GetModuleHandle(null), 0);
        if (hook == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), "无法安装键盘拦截");
        HideCursor();
        Cleanup = RestoreCursor;
        tracker.Start();
        WatchStdin(command =>
        {
            if (command == "sleep") SleepDisplay();
            if (command == "wake") WakeDisplay();
        });
        Emit(new { type = "ready" });
        while (GetMessage(out var message, IntPtr.Zero, 0, 0) > 0)
        {
            TranslateMessage(ref message);
            DispatchMessage(ref message);
        }
        return 0;
    }

    private static string? TokenFrom(int vk, int scanCode)
    {
        if (vk >= 0x41 && vk <= 0x5A) return "Key" + (char)vk;
        if (vk == 0x10) return (scanCode & 0xFF) == 0x36 ? "ShiftRight" : "ShiftLeft";
        if (VkTokens.TryGetValue(vk, out var token)) return token;
        return null;
    }

    private static IntPtr Callback(int code, IntPtr wParam, IntPtr lParam)
    {
        if (code >= 0 && tracker != null && !tracker.IsUnlocked)
        {
            var vk = Marshal.ReadInt32(lParam);
            var scan = Marshal.ReadInt32(lParam, 4);
            var token = TokenFrom(vk, scan);
            var message = wParam.ToInt64();
            if (message == WM_KEYDOWN || message == WM_SYSKEYDOWN) tracker.Press(token);
            else if (message == WM_KEYUP || message == WM_SYSKEYUP) tracker.Release(token);
        }
        if (tracker != null && tracker.IsUnlocked) return CallNextHookEx(hook, code, wParam, lParam);
        return new IntPtr(1);
    }

    private static void Unlock()
    {
        RestoreCursor();
        Cleanup = null;
        if (hook != IntPtr.Zero)
        {
            UnhookWindowsHookEx(hook);
            hook = IntPtr.Zero;
        }
        Emit(new { type = "unlocked" });
    }

    private static void HideCursor()
    {
        if (cursorHideCalls > 0) return;
        var calls = 0;
        while (ShowCursor(false) >= 0 && calls < 32) calls++;
        cursorHideCalls = calls + 1;
        SetCursor(IntPtr.Zero);
    }

    private static void RestoreCursor()
    {
        if (cursorHideCalls <= 0) return;
        while (cursorHideCalls > 0)
        {
            ShowCursor(true);
            cursorHideCalls--;
        }
        cursorHideCalls = 0;
    }

    private static void SleepDisplay()
    {
        var result = SendMessageTimeout(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER, new IntPtr(2), SMTO_ABORTIFHUNG, 1000, out _);
        if (result == IntPtr.Zero) Emit(new { type = "display", ok = false, message = "无法关闭显示器" });
    }

    private static void WakeDisplay()
    {
        var result = SendMessageTimeout(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER, new IntPtr(-1), SMTO_ABORTIFHUNG, 1000, out _);
        mouse_event(MOUSEEVENTF_MOVE, 1, 0, 0, UIntPtr.Zero);
        mouse_event(MOUSEEVENTF_MOVE, -1, 0, 0, UIntPtr.Zero);
        if (result == IntPtr.Zero) Emit(new { type = "display", ok = false, message = "无法唤醒显示器" });
    }
}
