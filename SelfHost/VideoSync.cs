namespace SelfHost;

/// <summary>
/// Makes all screens of a room start a video together: every screen gets MEDIA_HOLD before the video,
/// answers MEDIA_READY when enough of it is loaded, and all of them get MEDIA_START at once.
/// A slow or closed screen delays the others by <see cref="MaxWait"/> at most.
/// </summary>
public sealed class VideoSync(Func<string, Task> broadcast, TimeProvider clock, TimeSpan? maxWait = null)
{
    public static readonly TimeSpan MaxWait = TimeSpan.FromSeconds(20);
    private readonly Lock gate = new();
    private readonly HashSet<string> connected = [];
    private Session? session;
    private int lastId;

    private sealed class Session(int id, string uri, IEnumerable<string> waiting)
    {
        public int Id { get; } = id;
        public string Uri { get; } = uri;
        public HashSet<string> Waiting { get; } = [.. waiting];
        public HashSet<string> Announced { get; } = [];
        public bool Started { get; set; }
        public ITimer? Timer { get; set; }
    }

    public void Join(string connectionId) { lock (gate) connected.Add(connectionId); }

    public Task LeaveAsync(string connectionId)
    {
        lock (gate) connected.Remove(connectionId);
        return MarkReadyAsync(connectionId, null);
    }

    /// <summary>Returns a message to send before this one, or null if the message starts no common video.</summary>
    public string? BeforeDelivery(string connectionId, string text)
    {
        if (FindVideo(text) is not { } uri) return null;
        lock (gate)
        {
            // A second announcement of the same video to the same screen means that it is shown again.
            if (session is null || session.Uri != uri || session.Announced.Contains(connectionId))
            {
                session?.Timer?.Dispose();
                var current = session = new(++lastId, uri, connected);
                current.Timer = clock.CreateTimer(_ => _ = StartAsync(current), null, maxWait ?? MaxWait, Timeout.InfiniteTimeSpan);
            }
            session.Announced.Add(connectionId);
            // Somebody who joined later watches at once.
            if (session.Started) return null;
            session.Waiting.Add(connectionId);
            return $"MEDIA_HOLD\n{session.Id}";
        }
    }

    public Task MarkReadyAsync(string connectionId, string? id)
    {
        Session current;
        lock (gate)
        {
            if (session is null || id is not null && id != session.Id.ToString()) return Task.CompletedTask;
            current = session;
            if (!current.Waiting.Remove(connectionId) || current.Waiting.Count > 0) return Task.CompletedTask;
        }
        return StartAsync(current);
    }

    private Task StartAsync(Session target)
    {
        lock (gate)
        {
            if (target != session || target.Started) return Task.CompletedTask;
            target.Started = true;
            target.Timer?.Dispose();
        }
        return broadcast($"MEDIA_START\n{target.Id}");
    }

    // CONTENT2, placement, layout, label, then (type, effect, value) for every item.
    private static string? FindVideo(string text)
    {
        if (!text.StartsWith("CONTENT2\nscreen\n", StringComparison.Ordinal)) return null;
        var args = text.Split('\n');
        for (var i = 4; i + 2 < args.Length; i += 3)
            if (args[i] == "video") return args[i + 2];
        return null;
    }
}
