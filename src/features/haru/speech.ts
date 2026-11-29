import { getSpeechAudioUrl } from '@/features/interview/api';
import { prerecordedUrls } from '@/features/interview/prerecorded';

/**
 * 하루 목소리 내기와 대답 받아쓰기 — 경량 웹 voice.ts에서 옮김.
 * - 목소리: 미리 녹음한 mp3(prerecorded.ts) → 서버 Typecast(POST /interview/tts, tier='haru') → 안 되면 브라우저 기본 목소리.
 * - 받아쓰기: 브라우저 내장 음성 인식(Web Speech API). 하루가 반응할 거리를 만드는 용도라 가볍게 쓴다.
 *   크롬/엣지만 지원하고 크롬은 음성을 Google 서버로 보내 인식한다(면접 기기 점검의 useLiveTranscript와 같은 방식).
 *   지원하지 않는 브라우저면 글 없이 진행되고, 서버가 "말이 글로 잡히지 않았다"로 받아서 다음으로 넘어간다.
 *   1단계 음성 분석은 이 글이 아니라 따로 녹음한 소리로 한다.
 */

let audio: HTMLAudioElement | null = null;
let audioUrl: string | null = null;

export function stopSpeak() {
  audio?.pause();
  audio = null;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = null;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** 글을 하루 목소리로 읽고, 다 읽으면(또는 멈추면) 끝나는 Promise */
export async function speak(text: string): Promise<void> {
  stopSpeak();
  // 미리 녹음한 문장이면 그 mp3로("공감 한마디 + 다음 질문"은 두 개를 이어서), 아니면 서버 Typecast
  const pre = prerecordedUrls(text);
  if (pre) {
    for (const url of pre) if (!(await play(url))) return;
    return;
  }
  const url = await getSpeechAudioUrl(text, 'haru');
  if (url) {
    audioUrl = url;
    await play(url);
    return;
  }
  await browserSpeak(text);
}

/** 소리 하나를 끝까지 틀고, 끝까지 들렸으면 true(중간에 멈췄거나 못 틀었으면 false) */
function play(url: string, retry = true): Promise<boolean> {
  const a = (audio = new Audio(url));
  return new Promise<boolean>((resolve) => {
    // 같은 파일을 처음 받는 도중 앞선 재생이 끊기면 받기가 같이 취소돼 못 틀 수 있다(개발 모드에서 첫 하루 말) — 한 번만 다시
    let failed = false;
    const fail = () => {
      if (failed) return;
      failed = true;
      resolve(retry && audio === a ? play(url, false) : false);
    };
    // 끝까지 가면 pause가 ended보다 먼저 와서 둘 다 같게 본다. stopSpeak로 멈췄으면 audio가 바뀌어 있다
    a.onended = a.onpause = () => resolve(audio === a);
    a.onerror = fail;
    a.play().catch((e: DOMException) => (e.name === 'AbortError' ? resolve(false) : fail()));
  });
}

/** 브라우저 기본 목소리로 읽기. 끝까지 읽으면 true, 못 읽으면 false (3단계 면접관도 Typecast가 안 될 때 쓴다) */
export function browserSpeak(text: string) {
  return new Promise<boolean>((resolve) => {
    if (typeof speechSynthesis === 'undefined') return resolve(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('ko')) ?? null;
    u.pitch = 1.1;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.speak(u);
  });
}

// lib.dom에 SpeechRecognition 타입이 없어서 필요한 부분만 정의
type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
};
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const canTranscribe = () => recognitionCtor() !== undefined;

/** 대답 듣기 시작. onText로 지금까지 들은 글을 넘기고, stop()을 부르면 끝난다. */
export function listen(onText: (t: string) => void): { stop(): void } {
  const Ctor = recognitionCtor();
  if (!Ctor) return { stop() {} };
  const r = new Ctor();
  r.lang = 'ko-KR';
  r.continuous = true;
  r.interimResults = true;
  let done = '';
  let on = true;
  r.onresult = (e) => {
    let live = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) done += e.results[i][0].transcript + ' ';
      else live += e.results[i][0].transcript;
    }
    onText((done + live).trim());
  };
  r.onerror = (e) => {
    // 권한 거부 등은 다시 켜도 소용없음 — 글 없이 진행
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') on = false;
  };
  // 크롬은 조용하면 저절로 끝나서, 듣는 중이면 다시 켠다
  r.onend = () => {
    if (!on) return;
    try {
      r.start();
    } catch {
      /* 이미 켜져 있으면 무시 */
    }
  };
  try {
    r.start();
  } catch {
    return { stop() {} };
  }
  return {
    stop() {
      on = false;
      try {
        r.stop();
      } catch {
        /* ignore */
      }
    },
  };
}
