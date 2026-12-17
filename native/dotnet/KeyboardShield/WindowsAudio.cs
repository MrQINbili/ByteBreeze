using NAudio.CoreAudioApi;

namespace ByteBreezeShield;

internal static class WindowsAudio
{
    public static object Check()
    {
        try
        {
            using var enumerator = new MMDeviceEnumerator();
            using var device = enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            var available = device.State == DeviceState.Active;
            var muted = available && device.AudioEndpointVolume.Mute;
            var name = string.Empty;
            try { name = device.FriendlyName; } catch { }
            if (!available) return new { type = "audio", available = false, muted = false, supported = true, message = "未检测到可用的默认扬声器" };
            return new { type = "audio", available = true, muted, supported = true, deviceName = string.IsNullOrWhiteSpace(name) ? null : name };
        }
        catch
        {
            return new { type = "audio", available = false, muted = false, supported = true, message = "未检测到可用的默认扬声器" };
        }
    }

    public static object EnableAndTest()
    {
        try
        {
            using var enumerator = new MMDeviceEnumerator();
            using var device = enumerator.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            if (device.State != DeviceState.Active) return Unavailable();
            var volume = device.AudioEndpointVolume;
            if (volume.Mute) volume.Mute = false;
            var muted = volume.Mute;
            var available = device.State == DeviceState.Active;
            var ok = available && !muted;
            var name = string.Empty;
            try { name = device.FriendlyName; } catch { }
            return new
            {
                type = "audio-test",
                ok,
                available,
                muted,
                silent = true,
                deviceName = string.IsNullOrWhiteSpace(name) ? null : name,
                message = ok ? null : "无法开启扬声器，请在系统声音设置中检查输出设备。"
            };
        }
        catch
        {
            return Unavailable();
        }
    }

    private static object Unavailable()
    {
        return new { type = "audio-test", ok = false, available = false, muted = false, silent = true, message = "未检测到可用的默认扬声器" };
    }
}
