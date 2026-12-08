/** Records each host sound effect with a wall-clock start, including scheduled delays. */
export function installSfxLog() {
  const film = window as Window & {
    __filmCues: { name: string; wall: number }[];
    __filmAudioRunning: boolean;
  };
  film.__filmCues = [];
  film.__filmAudioRunning = false;

  const names = new WeakMap<object, string>();
  const bufferNames = new WeakMap<object, string>();

  const origFetch = window.fetch;
  window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const match = String(url).match(/\/sfx\/([^./]+)\.mp3/);
    const pending = origFetch.call(window, input, init);
    if (!match) return pending;
    const name = match[1];
    return pending.then((res) => {
      const read = res.arrayBuffer.bind(res);
      res.arrayBuffer = () =>
        read().then((data) => {
          names.set(data, name);
          return data;
        });
      return res;
    });
  };

  const OrigContext = window.AudioContext;
  const origDecode = OrigContext.prototype.decodeAudioData;
  OrigContext.prototype.decodeAudioData = function (data: ArrayBuffer) {
    const name = names.get(data);
    const decoded = origDecode.apply(this, arguments as unknown as [ArrayBuffer]);
    return Promise.resolve(decoded).then((buffer) => {
      if (name && buffer) bufferNames.set(buffer as object, name);
      return buffer;
    });
  };

  window.AudioContext = class extends OrigContext {
    constructor(...args: ConstructorParameters<typeof OrigContext>) {
      super(...args);
      this.addEventListener('statechange', () => {
        film.__filmAudioRunning = this.state === 'running';
      });
      void this.resume().then(() => {
        film.__filmAudioRunning = this.state === 'running';
      });
    }
  };

  const origStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when = 0) {
    const name = this.buffer ? bufferNames.get(this.buffer) : undefined;
    if (name) {
      const delaySec = Math.max(0, (typeof when === 'number' ? when : 0) - this.context.currentTime);
      film.__filmCues.push({ name, wall: Date.now() + delaySec * 1000 });
    }
    return origStart.apply(this, arguments as unknown as [number]);
  };
}