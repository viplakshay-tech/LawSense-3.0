# LawSense local audio-to-viseme runtime

LawSense uses the audio-to-viseme model and streaming/coarticulation implementation from
InterviewFlowAI Talking Avatar (https://github.com/interviewflowai/talking-avatar), pinned to upstream
revision 489c0b820b15498d2a0084ed477d11a5aadb8cd0. The relevant source files and model weights are vendored
under components/voice/viseme-runtime/ and public/models/viseme-model.bin.

## Runtime behavior

- The one-megabyte model is served from the LawSense origin at /models/viseme-model.bin; the browser does not
  request a third-party model or avatar service at runtime.
- Local TTS audio is decoded in the browser, downmixed to mono, analysed in one-second chunks, and scheduled against
  the audio element's playback clock. The avatar receives coarticulated mouth-shape weights; it does not receive
  or store the audio bytes.
- If model loading, decoding, or inference fails, playback continues and the existing local amplitude-driven jaw
  fallback remains available. Browser SpeechSynthesis keeps its separate approximate word-boundary timing path.
- The model is English-trained. Its upstream documentation reports that timing also works across several
  non-English languages, including Hindi, but sounds outside its English training inventory are represented using
  the nearest available English mouth shape. Hindi/Hinglish output is therefore approximate, not phoneme-perfect.
- No phoneme-accuracy or real-time latency claim is made for LawSense until measured on the target Windows laptop
  and representative Android devices.

## Attribution and licence

The upstream implementation and model are distributed under the MIT License. The original notice is retained in
components/voice/viseme-runtime/LICENSE. Upstream: https://github.com/interviewflowai/talking-avatar.
