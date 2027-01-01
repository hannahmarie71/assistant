#!/data/data/com.termux/files/usr/bin/bash
# Sets up the assistant + a local model inside Termux on Android.
# Run once:  bash setup-phone.sh
set -euo pipefail

MODEL="${MODEL:-qwen3.5:2b}"
ASSISTANT_HOME="$HOME/.assistant"
REPO="$(cd "$(dirname "$0")" && pwd)"

say() { printf '\n==> %s\n' "$*"; }

if [ ! -d /data/data/com.termux ]; then
  echo "This script is for Termux on Android." >&2
  exit 1
fi

say "Installing packages"
pkg update -y
pkg install -y python tzdata git

say "Looking for Ollama"
if ! command -v ollama >/dev/null 2>&1; then
  if ! pkg search ollama 2>/dev/null | grep -q '^ollama'; then
    say "Adding the Termux User Repository (that is where Ollama lives)"
    pkg install -y tur-repo
    pkg update -y
  fi
  if pkg search ollama 2>/dev/null | grep -q '^ollama'; then
    pkg install -y ollama
  else
    cat >&2 <<'MSG'

Ollama still is not available.

The usual cause is Termux from the Play Store, which is years out of date
and has far fewer packages. Uninstall it and install Termux from F-Droid:

    https://f-droid.org/packages/com.termux/

Then run this script again.

MSG
    exit 1
  fi
fi
echo "    ollama $(ollama --version 2>/dev/null | head -1)"

say "Keeping Termux awake (phones kill background processes)"
termux-wake-lock || true

say "Starting Ollama"
pgrep -f "ollama serve" >/dev/null || { nohup ollama serve >"$HOME/ollama.log" 2>&1 & sleep 5; }

say "Downloading the model: $MODEL  (a few GB, once)"
ollama pull "$MODEL"

say "Setting up the assistant"
mkdir -p "$ASSISTANT_HOME"
if [ ! -f "$ASSISTANT_HOME/config.json" ]; then
  cat > "$ASSISTANT_HOME/config.json" <<JSON
{
  "model": "$MODEL",
  "calendar_url": "",
  "calendar_key": "",
  "timezone": "America/Chicago",
  "mail": false,
  "mail_address": ""
}
JSON
  echo "    wrote $ASSISTANT_HOME/config.json"
else
  echo "    keeping your existing config.json"
fi

cat > "$HOME/start-assistant.sh" <<START
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock || true
pgrep -f "ollama serve" >/dev/null || { nohup ollama serve >"\$HOME/ollama.log" 2>&1 & sleep 5; }
export ASSISTANT_HOME="$ASSISTANT_HOME"
cd "$REPO/assistant"
exec python assistant.py
START
chmod +x "$HOME/start-assistant.sh"

say "Done"
cat <<MSG

Every time you want the assistant:

    ~/start-assistant.sh

Leave that running, then open the Assistant app. It points at
http://127.0.0.1:8770 already.

To start it automatically when the phone boots, install Termux:Boot
from F-Droid and run:

    mkdir -p ~/.termux/boot
    cp ~/start-assistant.sh ~/.termux/boot/

Note: mail is off. Reading mail uses Apple Mail and only works on the Mac.

MSG
