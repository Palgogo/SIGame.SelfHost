#!/bin/bash
# membench.sh <image> <package.siq> <media path inside it> <viewers>
# Server memory while N slow viewers (3 MB/s) download the same file. Needs podman, curl and jq.
# Example: membench.sh sigame-selfhost:local demo.siq Video/demo.mp4 12
set -u
image=$1; package=$2; media=$3; viewers=$4; name=sigame-bench; url=http://localhost:5095
podman run -d --rm --name $name -p 127.0.0.1:5095:8080 -e PublicUrl=$url --init --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=128m "$image" >/dev/null || exit 1
trap 'podman stop -t 3 $name >/dev/null' EXIT
mem() { podman stats --no-stream --format '{{.MemUsage}}' $name | cut -d/ -f1; }
sleep 4; echo "empty: $(mem)"
id=$(curl -s -X POST -H 'Content-Type: application/octet-stream' --data-binary @"$package" $url/api/local/packages | jq -r .packageId)
sleep 2; echo "after upload: $(mem)"
for _ in $(seq "$viewers"); do curl -s -o /dev/null --limit-rate 3M --max-time 25 "$url/media/$id/$media" & done
for _ in $(seq 8); do sleep 2; echo "with $viewers viewers: $(mem)"; done
wait
