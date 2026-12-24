using System.Net;
using System.Security.Cryptography;
using System.Text;

namespace SelfHost;

/// <summary>One password for the whole site (setting AccessPassword). Without the setting the site is open.</summary>
internal static class AccessGate
{
    private const string CookieName = "sigame_access";
    private const int MaxFailuresPerMinute = 20;

    public static void UseAccessPassword(this WebApplication app, string publicUri)
    {
        var password = app.Configuration["AccessPassword"];
        if (string.IsNullOrEmpty(password)) return;
        if (password.Length < 8) throw new InvalidOperationException("AccessPassword must have at least 8 characters.");

        // The cookie depends only on the password: it survives a restart, and a new password ends all sessions.
        var token = Convert.ToHexString(Rfc2898DeriveBytes.Pbkdf2(password, "sigame-selfhost-access"u8.ToArray(), 200_000, HashAlgorithmName.SHA256, 32));
        var failures = new FailureLimit();

        app.Use(async (context, next) =>
        {
            var request = context.Request;
            if (IsOpen(request.Path) || request.Cookies[CookieName] is { } cookie && Same(cookie, token)) { await next(); return; }

            context.Response.Headers.CacheControl = "no-store";
            if (request.Path == "/login" && HttpMethods.IsPost(request.Method))
            {
                if (!request.HasFormContentType || request.ContentLength is null or > 4096) { context.Response.StatusCode = 400; return; }
                var form = await request.ReadFormAsync();
                var target = LocalPath(form["next"]);
                if (failures.IsReached) { await WritePageAsync(context, 429, target, "Слишком много попыток, подождите минуту · Too many attempts, wait a minute"); return; }
                if (!Same(form["password"].ToString(), password))
                {
                    failures.Add();
                    await WritePageAsync(context, 401, target, "Неверный пароль · Wrong password");
                    return;
                }
                context.Response.Cookies.Append(CookieName, token, new CookieOptions
                {
                    HttpOnly = true, Secure = publicUri.StartsWith("https:", StringComparison.Ordinal),
                    SameSite = SameSiteMode.Lax, MaxAge = TimeSpan.FromDays(30), Path = "/"
                });
                context.Response.StatusCode = 303;
                context.Response.Headers.Location = target;
                return;
            }
            if (HttpMethods.IsGet(request.Method) && request.Headers.Accept.ToString().Contains("text/html"))
            {
                await WritePageAsync(context, 401, LocalPath(request.Path + request.QueryString), "");
                return;
            }
            context.Response.StatusCode = 401;
            await context.Response.WriteAsJsonAsync(new { error = "Password required. Reload the page." });
        });
    }

    // Media and avatars have unguessable addresses, and sandboxed HTML questions cannot send a cookie.
    private static bool IsOpen(PathString path) =>
        path == "/health" || path.StartsWithSegments("/media") || path.StartsWithSegments("/avatars");

    private static bool Same(string left, string right) => CryptographicOperations.FixedTimeEquals(
        SHA256.HashData(Encoding.UTF8.GetBytes(left)), SHA256.HashData(Encoding.UTF8.GetBytes(right)));

    // Only a path on this site: "//host" and "/\\host" would lead to another one.
    private static string LocalPath(string? path) =>
        path is { Length: > 0 and < 1000 } && path[0] == '/' && !path.StartsWith("//") && !path.Contains('\\') &&
        !path.Any(char.IsControl) && !path.StartsWith("/login") && path.All(char.IsAscii) ? path : "/";

    private static Task WritePageAsync(HttpContext context, int status, string next, string error)
    {
        context.Response.StatusCode = status;
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'";
        return context.Response.WriteAsync($$"""
            <!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SIGame</title>
            <style>
              body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0a1a6b; color: #fff; font: 20px system-ui, sans-serif }
              form { display: grid; gap: 14px; width: min(320px, 86vw) } h1 { margin: 0; font-size: 30px }
              input, button { font: inherit; padding: 12px 14px; border: 0; border-radius: 8px; box-sizing: border-box; width: 100% }
              button { background: #ffd34d; color: #111; font-weight: 600; cursor: pointer } p { margin: 0; color: #ffb3b3 }
            </style>
            <form method="post" action="/login"><h1>SIGame</h1>
              <label for="password">Пароль · Password</label>
              <input id="password" name="password" type="password" autocomplete="current-password" autofocus required>
              <input name="next" type="hidden" value="{{WebUtility.HtmlEncode(next)}}">
              <button>Войти · Enter</button><p role="alert">{{error}}</p></form></html>
            """);
    }

    /// <summary>Counts wrong passwords of everybody together: behind a tunnel all visitors have one address.</summary>
    private sealed class FailureLimit
    {
        private readonly Lock gate = new();
        private long minute;
        private int count;
        public bool IsReached { get { lock (gate) { Roll(); return count >= MaxFailuresPerMinute; } } }
        public void Add() { lock (gate) { Roll(); count++; } }
        private void Roll()
        {
            var now = Environment.TickCount64 / 60000;
            if (now != minute) { minute = now; count = 0; }
        }
    }
}
