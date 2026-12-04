// Captures microphone audio, downsamples to 16 kHz PCM16 and posts 100 ms frames.
class MicCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.pos = 0;
    this.acc = 0;
    this.accCount = 0;
    this.frame = new Int16Array(1600);
    this.fill = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    let peak = 0;
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i];
      if (Math.abs(v) > peak) peak = Math.abs(v);
      // Average the input samples that fall into each 16 kHz output sample.
      this.acc += v;
      this.accCount += 1;
      this.pos += 1;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        const s = Math.max(-1, Math.min(1, this.acc / this.accCount));
        this.acc = 0;
        this.accCount = 0;
        this.frame[this.fill++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.fill === this.frame.length) {
          this.port.postMessage({ pcm: this.frame.buffer, peak }, [this.frame.buffer]);
          this.frame = new Int16Array(1600);
          this.fill = 0;
          peak = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('mic-capture', MicCapture);
