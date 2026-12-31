// Launch an explicitly configured stand-alone VST3 host. No DLLs, arbitrary renderer paths, or shell commands.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
function createVst3Launcher({ python = '', host = '' } = {}, spawnProcess = spawn) {
  let child = null;
  const configured = () => path.isAbsolute(python) && path.isAbsolute(host) && fs.existsSync(python) && fs.existsSync(host);
  return {
    status() { return { configured: configured(), running: !!child }; },
    open() {
      if (!configured()) return Promise.resolve({ ok: false, error: 'Native VST3 host is not configured on this computer.' });
      if (child) return Promise.resolve({ ok: true, running: true });
      return new Promise(resolve => {
        let proc;
        try { proc = spawnProcess(python, [host], { cwd: path.dirname(host), shell: false, windowsHide: true, stdio: 'ignore' }); }
        catch (_) { resolve({ ok: false, error: 'Native VST3 host could not start.' }); return; }
        child = proc;
        proc.once('spawn', () => resolve({ ok: true, running: true }));
        proc.once('error', () => { if (child === proc) child = null; resolve({ ok: false, error: 'Native VST3 host could not start.' }); });
        proc.once('exit', () => { if (child === proc) child = null; });
      });
    }
  };
}
module.exports = { createVst3Launcher };
