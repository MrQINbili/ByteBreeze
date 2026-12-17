using System.Runtime.InteropServices;
using static ByteBreezeShield.Program;

namespace ByteBreezeShield;

internal static class LinuxShield
{
    private const int GrabModeAsync = 1;
    private const int KeyPress = 2;
    private const int KeyRelease = 3;

    [StructLayout(LayoutKind.Sequential)]
    private struct XKeyEvent
    {
        public int type;
        public IntPtr serial;
        public int sendEvent;
        public IntPtr display;
        public IntPtr window;
        public IntPtr root;
        public IntPtr subwindow;
        public IntPtr time;
        public int x;
        public int y;
        public int xRoot;
        public int yRoot;
        public uint state;
        public uint keycode;
        public int sameScreen;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct XColor
    {
        public uint pixel;
        public ushort red;
        public ushort green;
        public ushort blue;
        public byte flags;
        public byte pad;
    }

    [DllImport("libX11.so.6")]
    private static extern IntPtr XOpenDisplay(IntPtr name);

    [DllImport("libX11.so.6")]
    private static extern int XInitThreads();

    [DllImport("libX11.so.6")]
    private static extern int XCloseDisplay(IntPtr display);

    [DllImport("libX11.so.6")]
    private static extern IntPtr XDefaultRootWindow(IntPtr display);

    [DllImport("libX11.so.6")]
    private static extern int XGrabKeyboard(IntPtr display, IntPtr window, bool ownerEvents, int pointerMode, int keyboardMode, IntPtr time);

    [DllImport("libX11.so.6")]
    private static extern int XUngrabKeyboard(IntPtr display, IntPtr time);

    [DllImport("libX11.so.6")]
    private static extern int XSync(IntPtr display, bool discard);

    [DllImport("libX11.so.6")]
    private static extern int XPending(IntPtr display);

    [DllImport("libX11.so.6")]
    private static extern int XNextEvent(IntPtr display, IntPtr evt);

    [DllImport("libX11.so.6")]
    private static extern int XPeekEvent(IntPtr display, IntPtr evt);

    [DllImport("libX11.so.6")]
    private static extern bool XkbSetDetectableAutoRepeat(IntPtr display, bool detectable, out bool supported);

    [DllImport("libX11.so.6")]
    private static extern IntPtr XStringToKeysym(string name);

    [DllImport("libX11.so.6")]
    private static extern IntPtr XKeysymToKeycode(IntPtr display, IntPtr keysym);

    [DllImport("libX11.so.6")]
    private static extern IntPtr XCreatePixmap(IntPtr display, IntPtr drawable, uint width, uint height, uint depth);

    [DllImport("libX11.so.6")]
    private static extern IntPtr XCreatePixmapCursor(IntPtr display, IntPtr source, IntPtr mask, ref XColor foreground, ref XColor background, uint xhot, uint yhot);

    [DllImport("libX11.so.6")]
    private static extern int XGrabPointer(IntPtr display, IntPtr grabWindow, bool ownerEvents, uint eventMask, int pointerMode, int keyboardMode, IntPtr confineTo, IntPtr cursor, IntPtr time);

    [DllImport("libX11.so.6")]
    private static extern int XUngrabPointer(IntPtr display, IntPtr time);

    [DllImport("libX11.so.6")]
    private static extern int XFreeCursor(IntPtr display, IntPtr cursor);

    [DllImport("libX11.so.6")]
    private static extern int XFreePixmap(IntPtr display, IntPtr pixmap);

    [DllImport("libX11.so.6")]
    private static extern int XDefineCursor(IntPtr display, IntPtr window, IntPtr cursor);

    [DllImport("libX11.so.6")]
    private static extern int XUndefineCursor(IntPtr display, IntPtr window);

    private static readonly Dictionary<string, string> KeysymNames = new()
    {
        ["ShiftLeft"] = "Shift_L", ["ShiftRight"] = "Shift_R", ["ControlLeft"] = "Control_L", ["ControlRight"] = "Control_R",
        ["AltLeft"] = "Alt_L", ["AltRight"] = "Alt_R", ["MetaLeft"] = "Super_L", ["MetaRight"] = "Super_R",
        ["Space"] = "space", ["Enter"] = "Return", ["Tab"] = "Tab", ["Backspace"] = "BackSpace",
        ["ArrowLeft"] = "Left", ["ArrowRight"] = "Right", ["ArrowUp"] = "Up", ["ArrowDown"] = "Down",
        ["Minus"] = "minus", ["Equal"] = "equal", ["BracketLeft"] = "bracketleft", ["BracketRight"] = "bracketright",
        ["Backslash"] = "backslash", ["Semicolon"] = "semicolon", ["Quote"] = "apostrophe", ["Comma"] = "comma",
        ["Period"] = "period", ["Slash"] = "slash", ["Backquote"] = "grave"
    };

    private static IntPtr display;
    private static HoldTracker? tracker;
    private static bool detectableRepeat;
    private static IntPtr cursorRoot;
    private static IntPtr blankCursor;
    private static IntPtr blankPixmap;
    private static bool pointerGrabbed;
    private static bool rootCursorDefined;

    private static void EnsureEnvironment()
    {
        if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("WAYLAND_DISPLAY")) ||
            string.Equals(Environment.GetEnvironmentVariable("XDG_SESSION_TYPE"), "wayland", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("当前是 Wayland 会话，请改用 X11 会话");
        if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("DISPLAY")))
            throw new InvalidOperationException("未检测到 X11 显示环境");
        if (!RunProcess("xset", "q"))
            throw new InvalidOperationException("无法控制显示器，请确认已安装 xset 并处于 X11 会话");
    }

    public static void Check()
    {
        EnsureEnvironment();
        XInitThreads();
        var probe = XOpenDisplay(IntPtr.Zero);
        if (probe == IntPtr.Zero) throw new InvalidOperationException("无法连接 X11 显示服务器");
        XCloseDisplay(probe);
    }

    private static string? KeysymName(string token)
    {
        if (KeysymNames.TryGetValue(token, out var special)) return special;
        if (token.StartsWith("Key") && token.Length == 4) return token.Substring(3).ToLowerInvariant();
        if (token.StartsWith("Digit") && token.Length == 6) return token.Substring(5);
        if (token.StartsWith('F') && int.TryParse(token.Substring(1), out var number) && number >= 1 && number <= 12) return token.ToLowerInvariant();
        return null;
    }

    public static int Run(string[] tokens, int holdMs)
    {
        EnsureEnvironment();
        XInitThreads();
        display = XOpenDisplay(IntPtr.Zero);
        if (display == IntPtr.Zero) throw new InvalidOperationException("无法连接 X11 显示服务器");
        var tokenByKeycode = new Dictionary<uint, string>();
        foreach (var token in tokens)
        {
            var name = KeysymName(token);
            if (name == null) continue;
            var sym = XStringToKeysym(name);
            if (sym == IntPtr.Zero) continue;
            var code = unchecked((uint)(ulong)XKeysymToKeycode(display, sym));
            if (code != 0) tokenByKeycode[code] = token;
        }
        if (tokenByKeycode.Count == 0) throw new InvalidOperationException("当前键盘布局无法映射所选快捷键");
        XkbSetDetectableAutoRepeat(display, true, out detectableRepeat);
        var root = XDefaultRootWindow(display);
        var grab = XGrabKeyboard(display, root, false, GrabModeAsync, GrabModeAsync, IntPtr.Zero);
        if (grab != 0)
        {
            XCloseDisplay(display);
            display = IntPtr.Zero;
            throw new InvalidOperationException("无法锁定键盘，其他程序可能正在占用键盘");
        }
        tracker = new HoldTracker(tokenByKeycode.Values, holdMs,
            (pressed, remaining) => Emit(new { type = "progress", pressed, remainingMs = Math.Round(remaining, 1), holdMs }),
            Unlock);
        HideCursor(root);
        Cleanup = RestoreCursor;
        var reader = new Thread(() => ReadEvents(tokenByKeycode)) { IsBackground = true, Name = "bytebreeze-x11" };
        reader.Start();
        tracker.Start();
        WatchStdin(command =>
        {
            if (command == "sleep") ChangeDisplay(false);
            if (command == "wake") ChangeDisplay(true);
        });
        Emit(new { type = "ready" });
        Thread.Sleep(Timeout.Infinite);
        return 0;
    }

    private static void ReadEvents(Dictionary<uint, string> tokenByKeycode)
    {
        var buffer = Marshal.AllocHGlobal(512);
        var peek = Marshal.AllocHGlobal(512);
        try
        {
            while (true)
            {
                XNextEvent(display, buffer);
                var evt = Marshal.PtrToStructure<XKeyEvent>(buffer);
                if (evt.type == KeyPress)
                {
                    if (tokenByKeycode.TryGetValue(evt.keycode, out var token)) tracker?.Press(token);
                }
                else if (evt.type == KeyRelease)
                {
                    var repeat = false;
                    if (!detectableRepeat && XPending(display) > 0)
                    {
                        XPeekEvent(display, peek);
                        var next = Marshal.PtrToStructure<XKeyEvent>(peek);
                        repeat = next.type == KeyPress && next.keycode == evt.keycode && next.time == evt.time;
                    }
                    if (!repeat && tokenByKeycode.TryGetValue(evt.keycode, out var token)) tracker?.Release(token);
                }
            }
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
            Marshal.FreeHGlobal(peek);
        }
    }

    private static void Unlock()
    {
        RestoreCursor();
        Cleanup = null;
        if (display != IntPtr.Zero)
        {
            XUngrabKeyboard(display, IntPtr.Zero);
            XSync(display, false);
        }
        Emit(new { type = "unlocked" });
    }

    private static void HideCursor(IntPtr root)
    {
        cursorRoot = root;
        blankPixmap = XCreatePixmap(display, root, 1, 1, 1);
        var color = new XColor();
        blankCursor = XCreatePixmapCursor(display, blankPixmap, blankPixmap, ref color, ref color, 0, 0);
        if (blankCursor == IntPtr.Zero) return;
        var grab = XGrabPointer(display, root, false, 4u | 8u | 64u, GrabModeAsync, GrabModeAsync, root, blankCursor, IntPtr.Zero);
        if (grab == 0) pointerGrabbed = true;
        else { XDefineCursor(display, root, blankCursor); rootCursorDefined = true; }
        XSync(display, false);
    }

    private static void RestoreCursor()
    {
        if (display == IntPtr.Zero) return;
        if (pointerGrabbed) { XUngrabPointer(display, IntPtr.Zero); pointerGrabbed = false; }
        if (rootCursorDefined) { XUndefineCursor(display, cursorRoot); rootCursorDefined = false; }
        if (blankCursor != IntPtr.Zero) { XFreeCursor(display, blankCursor); blankCursor = IntPtr.Zero; }
        if (blankPixmap != IntPtr.Zero) { XFreePixmap(display, blankPixmap); blankPixmap = IntPtr.Zero; }
        XSync(display, false);
    }

    private static void ChangeDisplay(bool wake)
    {
        var ok = RunProcess("xset", wake ? "dpms force on" : "dpms force off");
        if (!ok) Emit(new { type = "display", ok = false, message = wake ? "无法唤醒显示器" : "无法关闭显示器" });
    }
}
