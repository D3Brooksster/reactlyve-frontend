// Preview is permission to show a stream only. Run this short, local check
// during the countdown, after the recipient agrees to record and send.
export function liveInputs(stream: MediaStream) {
  const live = (track: MediaStreamTrack) =>
    track.readyState === 'live' && track.enabled && !track.muted;
  return stream.active && stream.getVideoTracks().some(live) && stream.getAudioTracks().some(live);
}

// A non-empty blob could be audio-only, video-only or just a container header.
// Check the track descriptors and media payload marker used by browser encoders.
// This is a local sanity check, not a guarantee of intelligible sound.
export async function hasBothTracks(sample: Blob) {
  const bytes = new Uint8Array(await sample.arrayBuffer());
  // Preserve byte positions, including the NULs in MP4's handler boxes.
  const data = new TextDecoder('iso-8859-1').decode(bytes);
  if (data.slice(4, 8) === 'ftyp') {
    return /hdlr[\s\S]{8}vide/.test(data) && /hdlr[\s\S]{8}soun/.test(data) &&
      /mdat[\s\S]+/.test(data);
  }
  // WebM header, codec IDs and a Cluster carrying encoded samples.
  const cluster = data.indexOf('\x1f\x43\xb6\x75');
  return data.startsWith('\x1a\x45\xdf\xa3') && data.includes('V_') &&
    data.includes('A_') && cluster >= 0 && data.length > cluster + 4;
}

export function checkRecording(stream: MediaStream, signal: AbortSignal): Promise<MediaRecorderOptions> {
  return new Promise((resolve, reject) => {
    const types = ['video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];
    const mimeType = typeof MediaRecorder.isTypeSupported === 'function'
      ? types.find(type => MediaRecorder.isTypeSupported(type))
      : 'video/mp4';
    if (!mimeType || signal.aborted || document.hidden || !liveInputs(stream)) {
      throw new Error('Recording unavailable');
    }
    const options = { mimeType, audioBitsPerSecond: 128000, videoBitsPerSecond: 2500000 };
    const recorder = new MediaRecorder(stream, options);
    const parts: Blob[] = [];
    let stopping = false;
    let settled = false;
    let stopTimer: number;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(stopTimer);
      window.clearTimeout(timeout);
      signal.removeEventListener('abort', fail);
      recorder.onstart = recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
      parts.length = 0;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* Camera cleanup also stops its tracks. */ }
      }
      if (ok && !signal.aborted && !document.hidden && liveInputs(stream)) resolve(options);
      else reject(new Error('Could not verify camera and microphone recording'));
    };
    const fail = () => finish(false);
    const timeout = window.setTimeout(fail, 5000);
    signal.addEventListener('abort', fail, { once: true });
    recorder.onerror = fail;
    recorder.ondataavailable = event => {
      if (event.data?.size) parts.push(event.data);
    };
    recorder.onstop = () => {
      if (!stopping || !parts.length) return fail();
      void hasBothTracks(new Blob(parts)).then(finish, fail);
    };
    // Slow encoders can spend most of the first second initialising and
    // produce only a header. Measure the sample from native startup.
    recorder.onstart = () => {
      stopTimer = window.setTimeout(() => {
        if (recorder.state !== 'recording' || !liveInputs(stream)) return fail();
        stopping = true;
        try { recorder.stop(); } catch { fail(); }
      }, 1000);
    };
    try {
      recorder.start();
    } catch {
      fail();
    }
  });
}
