const GRAPH_VERSION = 'v25.0';
const TTS_MODEL = 'gemini-3.1-flash-tts-preview';
// Candidates are processed sequentially, so a stalled provider call would hold
// up the entire run. Every outbound request is bounded.
const REQUEST_TIMEOUT_MS = 20_000;

export function chooseVoiceMode(mode: string, probability: number, modelRequestedVoice: boolean, random = Math.random): boolean {
  if (mode === 'voice_only') return true;
  if (mode === 'text_only') return false;
  if (mode === 'random') return random() * 100 < Math.min(100, Math.max(0, probability));
  return mode === 'ai_decides' && modelRequestedVoice;
}

export async function sendText(senderId: string, message: string, accessToken: string): Promise<string | null> {
  const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/messages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ recipient: { id: senderId }, message: { text: message }, messaging_type: 'RESPONSE' }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Facebook send ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const body = await response.json();
  return body.message_id ?? null;
}

export async function typing(senderId: string, accessToken: string, enabled: boolean): Promise<void> {
  await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/messages`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ recipient: { id: senderId }, sender_action: enabled ? 'typing_on' : 'typing_off' }),
  }).catch(() => undefined);
}

function pcmToWav(base64: string, sampleRate = 24_000): Uint8Array {
  const binary = atob(base64);
  const pcm = Uint8Array.from(binary, character => character.charCodeAt(0));
  const wav = new Uint8Array(44 + pcm.length);
  const view = new DataView(wav.buffer);
  const write = (offset: number, value: string) => [...value].forEach((character, index) => wav[offset + index] = character.charCodeAt(0));
  write(0, 'RIFF'); view.setUint32(4, 36 + pcm.length, true); write(8, 'WAVE'); write(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, 'data'); view.setUint32(40, pcm.length, true);
  wav.set(pcm, 44);
  return wav;
}

export async function generateVoice(text: string, voice: string, apiKey: string): Promise<Uint8Array> {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Gemini TTS ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const body = await response.json();
  const audio = body.candidates?.[0]?.content?.parts?.find((part: { inlineData?: { data?: string } }) => part.inlineData?.data)?.inlineData?.data;
  if (!audio) throw new Error('Gemini TTS returned no audio');
  return pcmToWav(audio);
}

export async function sendAudio(senderId: string, wav: Uint8Array, accessToken: string): Promise<string | null> {
  const form = new FormData();
  form.append('recipient', new Blob([JSON.stringify({ id: senderId })], { type: 'application/json' }));
  form.append('message', new Blob([JSON.stringify({ attachment: { type: 'audio', payload: { is_reusable: false } } })], { type: 'application/json' }));
  form.append('filedata', new Blob([wav], { type: 'audio/wav' }), 'voice.wav');
  const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Facebook audio send ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const body = await response.json();
  return body.message_id ?? null;
}
