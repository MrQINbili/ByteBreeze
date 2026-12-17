using static ByteBreezeShield.Program;

namespace ByteBreezeShield;

internal static class LinuxAudio
{
    private static object Status(bool available, bool muted, bool supported, string? deviceName, string? message)
    {
        return new { type = "audio", available, muted, supported, deviceName, message };
    }

    private static object Test(bool ok, bool available, bool muted, string? deviceName, string? message)
    {
        return new { type = "audio-test", ok, available, muted, silent = true, deviceName, message };
    }

    private static bool TryPactl(out string sinkName, out bool muted, out bool available)
    {
        sinkName = string.Empty;
        muted = false;
        available = false;
        var sink = CaptureProcess("pactl", "get-default-sink");
        if (!sink.Ok || string.IsNullOrWhiteSpace(sink.Output)) return false;
        sinkName = sink.Output.Split('\n')[0].Trim();
        var state = CaptureProcess("pactl", "get-sink-mute @DEFAULT_SINK@");
        if (!state.Ok) return false;
        available = true;
        muted = state.Output.Contains("yes", StringComparison.OrdinalIgnoreCase) || state.Output.Contains("是");
        return true;
    }

    private static bool TryWpctl(out bool muted, out bool available)
    {
        muted = false;
        available = false;
        var state = CaptureProcess("wpctl", "get-volume @DEFAULT_AUDIO_SINK@");
        if (!state.Ok || !state.Output.Contains("Volume:", StringComparison.OrdinalIgnoreCase)) return false;
        available = true;
        muted = state.Output.Contains("[MUTED]", StringComparison.OrdinalIgnoreCase);
        return true;
    }

    private static bool TryAmixer(out bool muted, out bool available)
    {
        muted = false;
        available = false;
        var state = CaptureProcess("amixer", "get Master");
        if (!state.Ok) return false;
        var hasOn = state.Output.Contains("[on]", StringComparison.OrdinalIgnoreCase);
        var hasOff = state.Output.Contains("[off]", StringComparison.OrdinalIgnoreCase);
        if (!hasOn && !hasOff) return false;
        available = true;
        muted = hasOff && !hasOn;
        return true;
    }

    public static object Check()
    {
        if (TryPactl(out _, out var pactlMuted, out var pactlAvailable))
            return Status(pactlAvailable, pactlMuted, true, null, null);
        if (TryWpctl(out var wpctlMuted, out var wpctlAvailable))
            return Status(wpctlAvailable, wpctlMuted, true, null, null);
        if (TryAmixer(out var amixerMuted, out var amixerAvailable))
            return Status(amixerAvailable, amixerMuted, true, null, null);
        return Status(true, false, false, null, "未检测到可用的系统音量控制工具");
    }

    public static object EnableAndTest()
    {
        if (TryPactl(out _, out var muted, out var available))
        {
            if (!CaptureProcess("pactl", "set-sink-mute @DEFAULT_SINK@ 0").Ok) return Test(false, available, muted, null, "无法开启扬声器，请在系统声音设置中检查输出设备。");
            TryPactl(out _, out muted, out available);
            var ok = available && !muted;
            return Test(ok, available, muted, null, ok ? null : "无法开启扬声器，请在系统声音设置中检查输出设备。");
        }
        if (TryWpctl(out muted, out available))
        {
            if (!CaptureProcess("wpctl", "set-mute @DEFAULT_AUDIO_SINK@ 0").Ok) return Test(false, available, muted, null, "无法开启扬声器，请在系统声音设置中检查输出设备。");
            TryWpctl(out muted, out available);
            var ok = available && !muted;
            return Test(ok, available, muted, null, ok ? null : "无法开启扬声器，请在系统声音设置中检查输出设备。");
        }
        if (TryAmixer(out muted, out available))
        {
            if (!CaptureProcess("amixer", "set Master unmute").Ok) return Test(false, available, muted, null, "无法开启扬声器，请在系统声音设置中检查输出设备。");
            TryAmixer(out muted, out available);
            var ok = available && !muted;
            return Test(ok, available, muted, null, ok ? null : "无法开启扬声器，请在系统声音设置中检查输出设备。");
        }
        return Test(false, true, false, null, "未找到可用的系统音量控制工具，请手动开启扬声器。");
    }
}
