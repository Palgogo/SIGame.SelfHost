#!/bin/bash
# Server for a game at home, in a container.
#   home-server.sh            this computer only
#   home-server.sh phones     phones on the same Wi-Fi, works without internet
#   home-server.sh tailscale  devices in your Tailscale network, from anywhere, over HTTPS
#   home-server.sh server     like the first one, but does not open a browser
#   home-server.sh stop       ends the server with all its games
# IMAGE and ENGINE (podman or docker) can be set in the environment.
port=5080; name=sigame-selfhost
image=${IMAGE:-ghcr.io/palgogo/sigame-selfhost:latest}; engine=${ENGINE:-podman}; mode=${1:-local}

# Address that Tailscale already forwards on port 443, empty if none
served() { tailscale serve status --json 2>/dev/null | jq -r '[.Web // {} | to_entries[] | select(.key | endswith(":443")) | .value.Handlers[].Proxy] | first // empty'; }

listen=127.0.0.1; url=http://localhost:$port
case $mode in
  local|server) ;;
  phones)
    listen=$(ip -4 route get 1.1.1.1 2>/dev/null | grep -oP 'src \K[0-9.]+')
    # Without internet there may be no route: take the address of the network card
    case $listen in 192.168.*|10.*|172.*) ;; *) listen=$(ip -br -4 addr show up | awk '$1 ~ /^(wl|en|eth)/ {sub("/.*","",$3); print $3; exit}') ;; esac
    [ -n "$listen" ] || { echo "No network: connect this computer to Wi-Fi."; exit 1; }
    url=http://$listen:$port ;;
  tailscale)
    dns=$(tailscale status --json 2>/dev/null | jq -r 'select(.BackendState == "Running") | .Self.DNSName | rtrimstr(".")')
    [ -n "$dns" ] || { echo "Tailscale is not running."; exit 1; }
    other=$(served)
    [ -z "$other" ] || [ "$other" = "http://127.0.0.1:$port" ] || { echo "Tailscale already serves $other on port 443."; exit 1; }
    url=https://$dns ;;
  stop)
    [ "$(served)" = "http://127.0.0.1:$port" ] && tailscale serve --https=443 off
    exec "$engine" stop -t 5 $name ;;
  *) sed -n '2,8s/^# \{0,1\}//p' "$0"; exit 2 ;;
esac

if running=$("$engine" container inspect -f '{{range .Config.Env}}{{println .}}{{end}}' $name 2>/dev/null); then
  grep -qx "PublicUrl=$url" <<<"$running" || { echo "The server already runs in another mode. First: $0 stop"; exit 1; }
else
  "$engine" run -d --rm --name $name -p $listen:$port:8080 -e PublicUrl="$url" --init --read-only \
    --tmpfs /tmp:rw,noexec,nosuid,size=128m --cap-drop ALL --security-opt no-new-privileges "$image" >/dev/null || exit 1
  for _ in $(seq 40); do curl -sf http://$listen:$port/health >/dev/null && break; sleep 0.5; done
fi

if [ "$mode" = tailscale ]; then tailscale serve --bg --https=443 http://127.0.0.1:$port >/dev/null || exit 1; fi
if [ "$mode" = phones ] || [ "$mode" = tailscale ]; then
  echo "Open on the phone: $url"
  command -v qrencode >/dev/null && qrencode -t ANSIUTF8 "$url"
fi
[ "$mode" = server ] || xdg-open "$url"
