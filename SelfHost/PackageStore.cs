using System.Collections.Concurrent;
using System.IO.Compression;
using SIPackages;
using SIPackages.Containers;

namespace SelfHost;

/// <summary>Stores bounded, validated SIQ archives; never fetches arbitrary client URLs.</summary>
public sealed class PackageStore
{
    public const int MaxPackageSizeMb = 1024;
    public const long MaxBytes = MaxPackageSizeMb * 1024L * 1024;
    public const long MaxUnpackedBytes = 4L * 1024 * 1024 * 1024;
    private readonly ConcurrentDictionary<string, byte[]> packages = new();
    private readonly ConcurrentDictionary<(string Id, string Path), Lazy<byte[]?>> media = new();
    private readonly Dictionary<string, long> unusedSince = new();
    private const long StaleUploadMs = 10 * 60 * 1000;
    private readonly Dictionary<string, PartialUpload> uploads = new();

    public async Task<string> UploadAsync(Stream source, CancellationToken cancellation)
    {
        if (packages.Count >= 32) throw new InvalidDataException("Prototype package limit reached; restart the server.");
        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        int length;
        while ((length = await source.ReadAsync(chunk, cancellation)) > 0)
        {
            if (buffer.Length + length > MaxBytes)
                throw new InvalidDataException($"Package exceeds {MaxPackageSizeMb} MiB.");
            await buffer.WriteAsync(chunk.AsMemory(0, length), cancellation);
        }
        return Store(buffer.ToArray());
    }

    private sealed class PartialUpload(int size)
    {
        public byte[] Bytes { get; } = new byte[size];
        public int Received { get; set; }
        public long LastUsed { get; set; } = Environment.TickCount64;
        public SemaphoreSlim Gate { get; } = new(1);
    }

    /// <summary>Starts an upload in parts: proxies such as Cloudflare refuse one request with a large package.</summary>
    public string StartUpload(long size)
    {
        if (size is < 1 or > MaxBytes) throw new InvalidDataException($"Package exceeds {MaxPackageSizeMb} MiB.");
        lock (uploads)
        {
            RemoveStaleUploads();
            if (uploads.Count >= 2) throw new InvalidDataException("Two packages are being uploaded already. Try again later.");
            var id = Guid.NewGuid().ToString("N");
            uploads[id] = new((int)size);
            return id;
        }
    }

    public async Task AppendAsync(string id, long offset, Stream source, CancellationToken cancellation)
    {
        var upload = FindUpload(id);
        await upload.Gate.WaitAsync(cancellation);
        try
        {
            // An earlier offset is a retry of a part that did not arrive completely.
            if (offset < 0 || offset > upload.Received) throw new InvalidDataException("Wrong part offset.");
            var position = (int)offset;
            int length;
            while (position < upload.Bytes.Length && (length = await source.ReadAsync(upload.Bytes.AsMemory(position), cancellation)) > 0)
                position += length;
            if (await source.ReadAsync(new byte[1], cancellation) > 0) throw new InvalidDataException("More data than announced.");
            upload.Received = Math.Max(upload.Received, position);
            upload.LastUsed = Environment.TickCount64;
        }
        finally { upload.Gate.Release(); }
    }

    public string FinishUpload(string id)
    {
        var upload = FindUpload(id);
        if (upload.Received != upload.Bytes.Length) throw new InvalidDataException("The package did not arrive completely.");
        lock (uploads) uploads.Remove(id);
        return Store(upload.Bytes);
    }

    private PartialUpload FindUpload(string id)
    {
        lock (uploads) return uploads.GetValueOrDefault(id) ?? throw new InvalidDataException("Unknown upload. Start again.");
    }

    private void RemoveStaleUploads()
    {
        foreach (var (id, upload) in uploads.ToArray())
            if (Environment.TickCount64 - upload.LastUsed > StaleUploadMs) uploads.Remove(id);
    }

    private string Store(byte[] bytes)
    {
        if (packages.Count >= 32) throw new InvalidDataException("Prototype package limit reached; restart the server.");
        using (var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read))
        {
            if (zip.Entries.Count > 10000 || zip.Entries.Sum(e => e.Length) > MaxUnpackedBytes)
                throw new InvalidDataException("Too much unpacked package content.");
            if (zip.GetEntry("content.xml") is null) throw new InvalidDataException("Missing content.xml.");
            foreach (var entry in zip.Entries)
                if (entry.FullName.Contains('\\') || entry.FullName.StartsWith('/') || entry.FullName.Split('/').Contains(".."))
                    throw new InvalidDataException("Invalid archive entry path.");
        }
        using (var document = SIDocument.Load(new MemoryStream(bytes)))
            if (document.Package.Rounds.Count == 0) throw new InvalidDataException("Package has no rounds.");
        var id = Guid.NewGuid().ToString("N");
        packages[id] = bytes;
        return id;
    }

    public SIDocument Open(string id, string publicUri)
    {
        if (!packages.TryGetValue(id, out var bytes)) throw new InvalidDataException("Unknown package ID. Upload a .siq first.");
        var container = new WebPackageContainer(PackageContainerFactory.GetPackageContainer(new MemoryStream(bytes)),
            $"{publicUri.TrimEnd('/')}/media/{id}/");
        try { return SIDocument.Load(container); }
        catch { container.Dispose(); throw; }
    }

    /// <summary>Forgets packages that no room has used for the given time. Not thread-safe: called under the room creation lock.</summary>
    public int RemoveUnused(IReadOnlySet<string> inUse, TimeSpan timeout, TimeProvider clock)
    {
        lock (uploads) RemoveStaleUploads();
        var removed = 0;
        foreach (var id in packages.Keys)
        {
            if (inUse.Contains(id)) { unusedSince.Remove(id); continue; }
            if (unusedSince.TryAdd(id, clock.GetTimestamp()) || clock.GetElapsedTime(unusedSince[id]) < timeout) continue;
            packages.TryRemove(id, out _);
            unusedSince.Remove(id);
            foreach (var key in media.Keys.Where(key => key.Id == id)) media.TryRemove(key, out _);
            removed++;
        }
        return removed;
    }

    public byte[]? ReadMedia(string id, string path)
    {
        // Do not expose content.xml: it contains all correct answers.
        if (!packages.TryGetValue(id, out var bytes) ||
            !(path.StartsWith("Images/", StringComparison.Ordinal) ||
              path.StartsWith("Audio/", StringComparison.Ordinal) ||
              path.StartsWith("Video/", StringComparison.Ordinal) ||
              path.StartsWith("Html/", StringComparison.Ordinal))) return null;
        // Unpack each file once: players and range requests ask for the same media many times.
        return media.GetOrAdd((id, path), _ => new Lazy<byte[]?>(() => Unpack(bytes, path))).Value;
    }

    private static byte[]? Unpack(byte[] bytes, string path)
    {
        using var zip = new ZipArchive(new MemoryStream(bytes), ZipArchiveMode.Read);
        var entry = zip.GetEntry(path) ?? zip.Entries.FirstOrDefault(e => Uri.UnescapeDataString(e.FullName) == path);
        if (entry is null) return null;
        using var output = new MemoryStream((int)entry.Length);
        using var input = entry.Open();
        input.CopyTo(output);
        return output.Length == output.Capacity ? output.GetBuffer() : output.ToArray();
    }
}
