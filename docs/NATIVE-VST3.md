# Optional native VST3 effects host

Toolbox's browser renderer cannot load VST3 binaries. Settings → Native VST3 Effects opens an independently configured native process. The application does not ship third-party VST3 plug-ins, an audio engine, a Python runtime, or plugin licenses. No Weeklane assets or project files belong in this repository.

## Local integration

The desktop app and `scripts/serve-vst3-local.mjs` use two explicit environment variables:

- `TOOLBOX_VST3_PYTHON`: absolute path to the executable of a separately installed host runtime (for example `pythonw.exe` on Windows).
- `TOOLBOX_VST3_HOST`: absolute path to the local stand-alone host script, trusted by the operator.

Run `node scripts/serve-vst3-local.mjs` to use the local browser: it binds only to `127.0.0.1:5307`, serves the normal built Toolbox, and accepts only an argument-free POST from the exact same HTTP origin. The desktop Electron command is restricted to the main Toolbox window. Neither method accepts a plug-in filename, script path, shell command, or audio data from the web renderer. No server is automatically installed or exposed. A missing host displays an error without launching anything. The browser's public hosted version cannot launch a native FX host.

## Verification and limits

The optional local bridge must be validated independently. On Windows, the prototype was verified using the Spotify Pedalboard test CHOW Tape Model VST3, a synthetic stereo input, native state restore, exact-length 32-bit float wet WAV writing, and unchanged dry source. The local host keeps one independent insert profile per Roland stereo track or master; it can audition a single selected insert via an explicitly selected non-Roland output and render a selected dry stem. It excludes general microphone input and Roland USB return outputs to avoid feedback. Reported VST3 latency must be reviewed before combining stems; the current prototype does not certify DAW-style automatic delay compensation, concurrent eight-track live processing, Atmos output, automation, plug-in crash recovery, or Helix Stadium Native authorization. These are separate acceptance gates. The 64-bit Line 6 VST3 installer and license are user-managed, and their files are never committed. See [Line 6 Helix Stadium Native](https://line6.com/helix-stadium-native/) for the vendor software.

## Tests

`node --test tests/native-vst3-launcher.test.mjs tests/local-vst3-launch.test.mjs tests/audio-exact-input.test.mjs tests/audio-route.test.mjs`.
