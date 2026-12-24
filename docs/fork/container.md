# Container image

`ghcr.io/palgogo/sigame-selfhost`, for x86-64 and arm64, works with Docker and Podman. GitHub builds it, the home server only downloads it.

| Tag | What |
|---|---|
| `latest` | newest build of the branch `media-limits`, rebuilt every Monday with security updates |
| `73ebaa6` | one commit, does not change: use it on a server |
| `0.2.0` | release, from the Git tag `web-v0.2.0` |

## What the image contains
- Only the server, the web client and .NET. No shell, no package manager, no `curl`, the process is not root.
- `SelfHost.dll --health` is the health check, because there is no other program to ask the server.
- The file system can be read-only and no privileges are needed: see `compose.yaml`.
- No game packages and no password. State is only in memory, a restart ends all games.

## What GitHub does
`.github/workflows/image.yml` on every push, and without publishing for a pull request:
1. runs the tests of the client;
2. builds the image and runs the room, upload and video checks;
3. starts the container with the limits of `compose.yaml` and plays through the server API;
4. stops if a known high or critical vulnerability has a fix;
5. publishes with a list of components (SBOM) and a signature of the origin.

Actions are fixed to a commit, and only the publishing job may write packages. Not covered: arm64 is built but not started, and browsers with video are checked by hand.

Check the origin: `gh attestation verify oci://ghcr.io/palgogo/sigame-selfhost:latest -R Palgogo/SIGame.SelfHost`

## Debugging without a shell
`docker logs sigame`, or a second container beside it: `docker run --rm -it --network container:sigame docker.io/library/busybox`.
