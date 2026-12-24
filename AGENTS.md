# Project rules

Fork of ReyRom/SIGame.SelfHost for a game at home: a computer shows the board, the host uses a phone, no internet needed.

- `SelfHost/` server (C#), `SIOnline/` web client (TypeScript, own `AGENTS.md`), `SI/` game engine from VladimirKhil/SI.
- Keep changes in `SI/` and `SIOnline/` small: they are copies of other projects and get updated.
- Before a commit read `docs/fork/commits.md`. The `commit-msg` hook checks the format.
- Check interface changes on a phone (360x640 and 412x839), on its side and on a 1920x1080 board, with 10 players.
- Server changes that touch media: run `docs/fork/membench.sh` with 1 and 12 viewers.
- State what was not checked. Never commit game packages (`.siq`).
