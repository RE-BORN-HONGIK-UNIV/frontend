/**
 * 촬영 모드(?demo) 자동 진행 — 화면에 다음 버튼이 뜨면 잠깐(사람이 읽을 만큼, 편집 때 자를 여유까지) 기다렸다가 대신 누른다.
 * 대답("말하기"·"다 말했어요")과 마이크 확인 문장은 각 화면이 직접 처리하고, 여기서는 단계를 넘기는 버튼만 누른다.
 * shortcut: 버튼 글자로 찾는다 — 버튼 문구를 바꾸면 여기도 고쳐야 한다(촬영용이라 이걸로 충분).
 */
type Rule = { find: () => HTMLElement | null | undefined; wait: number };

// 리포트 섹션: 눈으로 읽는 속도(초당 약 9자) + 2초만큼 머문다
const readMs = (el: HTMLElement) => (el.innerText.replace(/\s/g, '').length / 9) * 1000 + 2000;

const visible = (b: HTMLButtonElement) => !b.disabled && b.offsetParent !== null;
const label = (b: HTMLElement) => b.getAttribute('aria-label') || b.textContent || '';
const button = (re: RegExp) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => visible(b) && re.test(label(b).trim()));
const pageHas = (text: string) => document.body.textContent?.includes(text) ?? false;
const unchecked = () =>
  window.location.pathname === '/voice' ? [...document.querySelectorAll<HTMLButtonElement>('button[aria-pressed="false"]')].find(visible) : null;

// 위에서부터 먼저 찾는다(같은 화면에 둘이 있으면 위가 먼저)
const RULES: Rule[] = [
  { find: unchecked, wait: 1200 }, // 1단계 시작 전 체크 카드 3개
  { find: () => (unchecked() ? null : button(/^확인 시작$/)), wait: 1800 },
  { find: () => button(/^대화 시작하기$/), wait: 2500 },
  { find: () => button(/2단계 영상 통화로/), wait: 3500 },
  { find: () => button(/^통화 시작하기$/), wait: 3000 },
  { find: () => button(/^준비됐어요$/), wait: window.location.pathname === '/interview' ? 8000 : 5000 }, // 3단계 대기실 / 2단계 표정 맞추기 안내
  { find: () => button(/^응답$/), wait: 5000 },
  { find: () => (pageHas('하루와 이야기를 마쳤어요') ? button(/^통화 끝내기$/) : null), wait: 2500 },
  { find: () => button(/3단계 실전 면접으로/), wait: 7000 }, // 이해 카드
  { find: () => button(/^리포트 보기/), wait: 11000 }, // 끝인사(약 7초)가 끝까지 나온 뒤에
];

let started = false;

export function startAutopilot() {
  if (started) return;
  started = true;
  // 들리지 않는 소리를 계속 틀어 소리 출력을 깨워 둔다 — 새로 켠 크롬에서 1단계 첫 하루 말이 안 들린 적이 있어서
  const ctx = new AudioContext();
  const gain = ctx.createGain();
  gain.gain.value = 0.0001;
  const osc = ctx.createOscillator();
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  const seen = new WeakMap<HTMLElement, number>();
  const clicked = new WeakSet<HTMLElement>();
  setInterval(() => {
    for (const r of RULES) {
      const el = r.find();
      if (!el || clicked.has(el)) continue;
      const first = seen.get(el) ?? Date.now();
      seen.set(el, first);
      if (Date.now() - first >= r.wait) {
        clicked.add(el);
        press(el);
      }
      return; // 한 번에 하나씩
    }
    const report = document.querySelector<HTMLElement>('.rb-report--reveal');
    if (report && !scrolled) {
      scrolled = true;
      void scrollReport(report);
    }
  }, 300);
}

/** 화면이 스스로 누르는 대답 버튼도 같은 눌림으로 — 버튼이 없으면 false(부른 쪽이 직접 처리) */
export function demoPress(re: RegExp): boolean {
  const el = button(re);
  if (el) press(el);
  return !!el;
}

/** 영상에서 눌린 게 보이게: 살짝 작아지고 진해지며 둘레가 퍼진 뒤 누른다 */
function press(el: HTMLElement) {
  el.animate(
    [
      { transform: 'scale(1)', filter: 'brightness(1)', boxShadow: '0 0 0 0 rgba(59, 107, 76, 0.35)' },
      { transform: 'scale(0.96)', filter: 'brightness(0.85)', boxShadow: '0 0 0 8px rgba(59, 107, 76, 0)', offset: 0.6 },
      { transform: 'scale(1)', filter: 'brightness(1)', boxShadow: '0 0 0 0 rgba(59, 107, 76, 0)' },
    ],
    { duration: 260, easing: 'ease-out' },
  );
  setTimeout(() => el.click(), 200);
}

let scrolled = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 리포트: 섹션마다 천천히 내려가서 읽을 만큼 멈춘다(손 휠보다 고르게 찍히게) */
async function scrollReport(report: HTMLElement) {
  await sleep(3000);
  for (const sec of report.querySelectorAll<HTMLElement>('section')) {
    const from = window.scrollY;
    const to = Math.min(sec.getBoundingClientRect().top + from - 24, document.documentElement.scrollHeight - window.innerHeight);
    const t0 = performance.now();
    const dur = 1400;
    await new Promise<void>((done) => {
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / dur);
        window.scrollTo(0, from + (to - from) * (1 - Math.cos(Math.PI * k)) / 2);
        if (k < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    await sleep(Math.min(readMs(sec), 9000));
  }
}
