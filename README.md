# Assistant

A private assistant that runs a local model through Ollama. Nothing leaves the
device it runs on.

This repository holds two things:

- **`app/`** — an Android app. It is a window onto the assistant, with its own
  icon and no browser bar.
- **`assistant/`** — the assistant itself: a small Python server that talks to
  Ollama, keeps a memory, and saves your chats. Standard library only, no
  `pip install`.

The app does **not** contain the model. A model is several gigabytes and Android
will not let an app ship or run one. The model lives in Termux alongside the
assistant, and the app opens it.

## Install the app

Add this repository to [Obtainium](https://github.com/ImranR98/Obtainium). It
will find the APK attached to the latest release and keep it updated.

## Run the assistant on the phone

Install [Termux](https://f-droid.org/packages/com.termux/) **from F-Droid**, not
the Play Store, then:

```sh
pkg install -y git
git clone https://github.com/hannahmarie71/assistant.git
cd assistant
bash setup-phone.sh
```

It installs Python and Ollama, downloads a model, and writes a
`~/start-assistant.sh` you run each time. Then open the app.

The default model is `qwen3.5:2b` — about 3 GB, which suits a phone with 8 GB of
memory. For a different one:

```sh
MODEL=qwen3.5:4b bash setup-phone.sh
```

## Point it at a different machine

The app defaults to `http://127.0.0.1:8770`, the phone's own assistant. To use a
Mac or a server instead, long-press the app icon and choose **Server address**,
or use the button on the error screen. A Tailscale address works from anywhere.

## Build the APK yourself

Needs a JDK and the Android SDK. No Gradle, no downloads.

```sh
./build.sh
```

The first run creates a signing key at `~/.assistant-release.keystore`. **Keep
that file.** Updates must be signed with the same key or Android will refuse to
install them over the existing app.

## What works where

| | Mac | Phone |
|---|---|---|
| Chat with a local model | yes | yes |
| Saved chats and memory | yes | yes |
| Calendar | yes | yes, with `calendar_url` set |
| Reading mail | yes | no — it goes through Apple Mail |

## Configuration

`config.json` lives in `~/.assistant/` on the phone and in
`~/Library/Application Support/Private Assistant/` on the Mac. It is not in this
repository and should not be — it holds your calendar key.

```json
{
  "model": "qwen3.5:2b",
  "calendar_url": "",
  "calendar_key": "",
  "timezone": "America/Chicago",
  "mail": false,
  "mail_address": ""
}
```
