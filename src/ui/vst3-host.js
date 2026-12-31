// The native VST3 host is optional and executes in a separate process, not in this renderer.
import { HOST } from '../core/state.js';
import { toast } from '../core/dom.js';
export const isLoopbackToolbox = url => url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
export async function openVst3Host() {
  try {
    let result;
    if (HOST && HOST.openVst3Host) result = await HOST.openVst3Host();
    else if (isLoopbackToolbox(window.location)) {
      const response = await fetch('/vst3/host', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!response.ok) throw new Error('Native VST3 host is not configured on this computer.');
      result = await response.json();
    } else throw new Error('VST3 needs the local desktop host; browser plug-ins cannot load VST3 binaries.');
    if (!result.ok) throw new Error(result.error || 'Native VST3 host could not start.');
    toast('Native VST3 FX host opened. Select a Roland track and effect.');
  } catch (error) { toast(error.message || 'Native VST3 host unavailable'); }
}
