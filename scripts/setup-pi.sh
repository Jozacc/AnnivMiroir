#!/bin/bash
set -euo pipefail
if [ "$#" -ne 3 ]; then
  echo "Usage : bash scripts/setup-pi.sh IP NOM.local RESEAU/CIDR" >&2
  exit 1
fi
ip="$1"; host="$2"; network="$3"
command -v node >/dev/null
command -v openssl >/dev/null
node - "$ip" "$host" "$network" <<'EOF'
const net=require("node:net"), [ip,host,cidr]=process.argv.slice(2);
const [addr,bits]=cidr.split("/");
if(net.isIP(ip)!==4 || !/^[a-z0-9][a-z0-9.-]*\.local$/i.test(host) ||
   net.isIP(addr)!==4 || !/^\d+$/.test(bits || "") || +bits>32) process.exit(1);
EOF
root=$(cd "$(dirname "$0")/.." && pwd)
app="$HOME/mirror-birthdays"
data="$HOME/.local/share/mirror-birthdays"
module="$HOME/MagicMirror/modules/MMM-DailyBirthdays"
unit="$HOME/.config/systemd/user/mirror-birthdays.service"
if [ -e "$app" ] || [ -e "$data" ] || [ -e "$module" ] || [ -e "$unit" ] || [ -e "$HOME/MagicMirror/modules/MMM-MicrosoftToDo" ]; then
  echo "Installation existante détectée. Aucune modification effectuée." >&2
  exit 1
fi
test -d "$HOME/MagicMirror/modules"
test -d /dev/shm
umask 077
tmp=$(mktemp -d /dev/shm/anniv-ca.XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$app/public" "$data/tls" "$(dirname "$unit")"
cp "$root/server/"{server,birthdays,init,mirror-settings,ios-webclip,todo-auth,todo-prefs}.cjs "$app/"
cp -R "$root/web/." "$app/public/"
cp -R "$root/magicmirror/MMM-DailyBirthdays" "$module"
cp -R "$root/magicmirror/MMM-MicrosoftToDo" "$HOME/MagicMirror/modules/"
openssl req -x509 -newkey rsa:3072 -nodes -keyout "$tmp/ca.key" -out "$tmp/ca.crt" \
  -days 3650 -sha256 -subj "/CN=AnnivMiroir Local CA" \
  -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
  -addext "keyUsage=critical,keyCertSign,cRLSign" >/dev/null 2>&1
openssl req -new -newkey rsa:2048 -nodes -keyout "$data/tls/server.key" \
  -out "$tmp/server.csr" -subj "/CN=$host" >/dev/null 2>&1
cat > "$tmp/extensions" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:$ip,IP:127.0.0.1,DNS:$host,DNS:localhost
EOF
openssl x509 -req -in "$tmp/server.csr" -CA "$tmp/ca.crt" -CAkey "$tmp/ca.key" \
  -CAcreateserial -out "$data/tls/server.crt" -days 1825 -sha256 -extfile "$tmp/extensions" >/dev/null 2>&1
openssl x509 -in "$tmp/ca.crt" -outform DER -out "$app/root-ca.cer"
node "$app/init.cjs"
nodebin=$(command -v node)
cat > "$unit" <<EOF
[Unit]
Description=AnnivMiroir
After=network.target

[Service]
ExecStart=$nodebin $app/server.cjs
Environment=BIRTHDAY_HOSTS=$host,$ip,localhost,127.0.0.1
Environment=BIRTHDAY_LAN_CIDR=$network
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=default.target
EOF
systemctl --user daemon-reload
systemctl --user enable --now mirror-birthdays.service
echo "Accès initial dans $data/initial-password.txt"
echo "Certificat public dans $app/root-ca.cer"
echo "Ajoute ensuite MMM-DailyBirthdays à la configuration MagicMirror."
