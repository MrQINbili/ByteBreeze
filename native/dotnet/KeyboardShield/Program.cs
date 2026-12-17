using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ByteBreezeShield;

internal static class Program
{
    private static readonly object OutputLock = new();
    public static Action? Cleanup { get; set; }
    private static readonly JsonSerializerOptions JsonOptions = new() { DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

    public static void Emit(object payload)
    {
        var json = JsonSerializer.Serialize(payload, JsonOptions);
        lock (OutputLock)
        {
            Console.Out.WriteLine(json);
            Console.Out.Flush();
        }
    }

    public static void Terminate()
    {
        try { Cleanup?.Invoke(); } catch { }
        Cleanup = null;
        Environment.Exit(0);
    }

    private static string? Argument(string[] args, string name)
    {
        var index = Array.IndexOf(args, name);
        return index >= 0 && index + 1 < args.Length ? args[index + 1] : null;
    }

    public static void WatchStdin(Action<string> onCommand)
    {
        var thread = new Thread(() =>
        {
            try
            {
                string? line;
                while ((line = Console.In.ReadLine()) != null)
                {
                    var command = line.Trim();
                    if (command == "quit") Terminate();
                    if (command.Length > 0) onCommand(command);
                }
            }
            catch
            {
            }
            finally
            {
                Terminate();
            }
        }) { IsBackground = true, Name = "bytebreeze-stdin" };
        thread.Start();
    }

    public static bool RunProcess(string file, string arguments, int timeoutMs = 2500)
    {
        try
        {
            using var process = new Process();
            process.StartInfo = new ProcessStartInfo(file, arguments)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            if (!process.Start()) return false;
            if (!process.WaitForExit(timeoutMs))
            {
                try { process.Kill(true); } catch { }
                return false;
            }
            return process.ExitCode == 0;
        }
        catch
        {
            return false;
        }
    }

    public static (bool Ok, string Output) CaptureProcess(string file, string arguments, int timeoutMs = 2500)
    {
        try
        {
            using var process = new Process();
            process.StartInfo = new ProcessStartInfo(file, arguments)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            process.StartInfo.Environment["LC_ALL"] = "C";
            if (!process.Start()) return (false, string.Empty);
            var output = process.StandardOutput.ReadToEndAsync();
            var error = process.StandardError.ReadToEndAsync();
            if (!process.WaitForExit(timeoutMs))
            {
                try { process.Kill(true); } catch { }
                return (false, string.Empty);
            }
            Task.WaitAll(output, error);
            return (process.ExitCode == 0, output.Result.Trim());
        }
        catch
        {
            return (false, string.Empty);
        }
    }

    private static int Main(string[] args)
    {
        if (args.Contains("--audio-check"))
        {
            Emit(OperatingSystem.IsWindows() ? WindowsAudio.Check() : OperatingSystem.IsLinux() ? LinuxAudio.Check() : new { type = "audio", available = true, muted = false, supported = false });
            return 0;
        }

        if (args.Contains("--audio-unmute"))
        {
            Emit(OperatingSystem.IsWindows() ? WindowsAudio.EnableAndTest() : OperatingSystem.IsLinux() ? LinuxAudio.EnableAndTest() : new { type = "audio-test", ok = false, available = true, muted = false, silent = true, message = "当前系统不支持静默检测" });
            return 0;
        }

        var tokens = (Argument(args, "--keys") ?? "ShiftLeft,ShiftRight")
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct()
            .Take(3)
            .ToArray();
        var holdValue = Argument(args, "--hold-ms");
        var holdMs = int.TryParse(holdValue, out var parsed) ? Math.Clamp(parsed, 100, 15000) : 3000;
        var check = args.Contains("--check") || args.Contains("--request");

        if (OperatingSystem.IsWindows())
        {
            if (check)
            {
                Emit(new { type = "permission", granted = true });
                return 0;
            }
            try
            {
                return WindowsShield.Run(tokens, holdMs);
            }
            catch (Exception error)
            {
                Emit(new { type = "error", message = error.Message });
                return 3;
            }
        }

        if (OperatingSystem.IsLinux())
        {
            if (check)
            {
                try
                {
                    LinuxShield.Check();
                    Emit(new { type = "permission", granted = true });
                }
                catch (Exception error)
                {
                    Emit(new { type = "permission", granted = false, message = error.Message });
                }
                return 0;
            }
            try
            {
                return LinuxShield.Run(tokens, holdMs);
            }
            catch (Exception error)
            {
                Emit(new { type = "error", message = error.Message });
                return 3;
            }
        }

        Emit(new { type = "error", message = "当前系统不受支持" });
        return 2;
    }
}

internal sealed class HoldTracker
{
    private readonly object gate = new();
    private readonly List<string> targetOrder;
    private readonly HashSet<string> targets;
    private readonly HashSet<string> pressed = new();
    private readonly int holdMs;
    private readonly Action<string[], double> onProgress;
    private readonly Action onUnlocked;
    private long? startedAt;
    private string lastPartial = "__initial__";
    private bool unlocked;

    public HoldTracker(IEnumerable<string> tokens, int holdMs, Action<string[], double> onProgress, Action onUnlocked)
    {
        targetOrder = tokens.Distinct().ToList();
        targets = targetOrder.ToHashSet();
        this.holdMs = holdMs;
        this.onProgress = onProgress;
        this.onUnlocked = onUnlocked;
    }

    public bool IsUnlocked
    {
        get { lock (gate) return unlocked; }
    }

    public void Start()
    {
        var thread = new Thread(() =>
        {
            while (true)
            {
                Thread.Sleep(33);
                Tick();
                if (IsUnlocked) return;
            }
        }) { IsBackground = true, Name = "bytebreeze-hold" };
        thread.Start();
        EmitProgress(targetOrder.ToArray(), holdMs);
    }

    public void Press(string? token)
    {
        if (token == null) return;
        lock (gate)
        {
            if (unlocked || !targets.Contains(token)) return;
            pressed.Add(token);
            if (!targets.IsSubsetOf(pressed)) startedAt = null;
        }
    }

    public void Release(string? token)
    {
        if (token == null) return;
        lock (gate)
        {
            if (unlocked) return;
            pressed.Remove(token);
            startedAt = null;
        }
    }

    private void EmitProgress(string[] tokens, double remainingMs)
    {
        onProgress(tokens, remainingMs);
    }

    private void Tick()
    {
        string[]? progressTokens = null;
        double progressRemaining = 0;
        var fireUnlock = false;
        lock (gate)
        {
            if (unlocked) return;
            if (pressed.Count == 0)
            {
                startedAt = null;
                if (lastPartial != "")
                {
                    lastPartial = "";
                    progressTokens = Array.Empty<string>();
                    progressRemaining = holdMs;
                }
            }
            else if (pressed.Count == targets.Count)
            {
                startedAt ??= Stopwatch.GetTimestamp();
                var elapsed = (Stopwatch.GetTimestamp() - startedAt.Value) * 1000.0 / Stopwatch.Frequency;
                var remaining = Math.Max(0, holdMs - elapsed);
                if (remaining <= 0.5)
                {
                    unlocked = true;
                    fireUnlock = true;
                }
                else
                {
                    lastPartial = "__holding__";
                    progressTokens = targetOrder.Where(pressed.Contains).ToArray();
                    progressRemaining = remaining;
                }
            }
            else
            {
                startedAt = null;
                var held = targetOrder.Where(pressed.Contains).ToArray();
                var signature = string.Join(",", held);
                if (signature != lastPartial)
                {
                    lastPartial = signature;
                    progressTokens = held;
                    progressRemaining = holdMs;
                }
            }
        }
        if (progressTokens != null) EmitProgress(progressTokens, progressRemaining);
        if (fireUnlock) onUnlocked();
    }
}
