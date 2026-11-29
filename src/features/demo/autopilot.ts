/**
 * 촬영 모드(?demo) 자동 진행 — 화면에 다음 버튼이 뜨면 잠깐(사람이 읽을 만큼, 편집 때 자를 여유까지) 기다렸다가 대신 누른다.
 * 대답("말하기"·"다 말했어요")과 마이크 확인 문장은 각 화면이 직접 처리하고, 여기서는 단계를 넘기는 버튼만 누른다.
 * shortcut: 버튼 글자로 찾는다 — 버튼 문구를 바꾸면 여기도 고쳐야 한다(촬영용이라 이걸로 충분).
 */
import { seedDemoProgress } from './demo';

type Rule = { find: () => HTMLElement | null | undefined; wait: number; act?: (el: HTMLElement) => void };

// 누르는 순간 커서 끝에 퍼지는 연한 원 — 녹화본에서 거슬리면 false로 끄고 다시 찍는다
const CLICK_RIPPLE = true;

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
  { find: unchecked, wait: 1200, act: (el) => el.click() }, // 1단계 시작 전 체크 카드 3개 — 효과 없이 체크만
  { find: () => (unchecked() ? null : button(/^확인 시작$/)), wait: 1800 },
  { find: () => button(/^대화 시작하기$/), wait: 2500 },
  { find: () => button(/2단계 영상 통화로/), wait: 3500 },
  { find: () => button(/^통화 시작하기$/), wait: 3000 },
  { find: () => button(/^준비됐어요$/), wait: window.location.pathname === '/interview' ? 8000 : 5000 }, // 3단계 대기실 / 2단계 표정 맞추기 안내
  { find: () => button(/^응답$/), wait: 3300 }, // 벨(2.4초마다)이 두 번 울리고 받는다
  { find: () => (pageHas('하루와 이야기를 마쳤어요') ? button(/^통화 끝내기$/) : null), wait: 2500 },
  // 이해 카드: '해 보고 싶은 일' 칸에 한 줄 덧붙여 쓰고(내가 고칠 수 있다는 장면, 3단계 마지막 질문의 스콘 이야기로 이어짐) 넘어간다
  { find: () => (cardEdited ? null : profileField('해 보고 싶은 일')), wait: 3000, act: (el) => void typeInto(el as HTMLTextAreaElement, CARD_ADD) },
  { find: () => (cardEdited ? button(/3단계 실전 면접으로/) : null), wait: 3500 },
  { find: () => button(/^리포트 보기/), wait: 8000 }, // 끝인사(약 7초)가 끝난 뒤에
];

let started = false;

export function startAutopilot() {
  if (started) return;
  started = true;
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
        if (r.act) r.act(el);
        else void clickWithCursor(el);
      }
      return; // 한 번에 하나씩
    }
    if (window.location.pathname === '/' && !landed) {
      landed = true;
      void landing();
    }
    const report = document.querySelector<HTMLElement>('.rb-report--reveal');
    if (report && !scrolled) {
      scrolled = true;
      void scrollReport(report);
    }
  }, 300);
}

/** 대답하기·대답 마치기(자주 반복) — 커서 없이 눌림만. 버튼이 없으면 false(부른 쪽이 직접 처리) */
export function demoPress(re: RegExp): boolean {
  const el = button(re);
  if (el) {
    squeeze(el);
    setTimeout(() => el.click(), 150);
  }
  return !!el;
}

/** 버튼이 실제로 눌린 것처럼 살짝 작아지고 진해졌다 돌아온다 */
function squeeze(el: HTMLElement) {
  el.animate(
    [
      { transform: 'scale(1)', filter: 'brightness(1)' },
      { transform: 'scale(0.95)', filter: 'brightness(0.88)' },
      { transform: 'scale(1)', filter: 'brightness(1)' },
    ],
    { duration: 220, easing: 'ease-out' },
  );
}

let cursor: { arrow: HTMLElement; ring: HTMLElement } | null = null;

/** 녹화에만 보이는 마우스 커서(흰 화살표)와 딸깍 원 — 한 번 만들어 두고 누를 때만 보인다 */
function cursorParts() {
  if (cursor) return cursor;
  const base = 'position:fixed;left:0;top:0;pointer-events:none;z-index:2147483647;opacity:0;';
  const arrow = document.createElement('div');
  arrow.style.cssText = base + 'width:26px;height:26px;transform-origin:4px 3px;';
  arrow.innerHTML =
    '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2.5l15.5 9.2-6.8 1.5-3.4 6.3z" fill="#fff" stroke="#15181c" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const ring = document.createElement('div');
  ring.style.cssText = base + 'width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2.5px solid rgba(59,107,76,.22);';
  document.body.append(ring, arrow);
  return (cursor = { arrow, ring });
}

/** 누르는 순간에만: 커서가 오른쪽 아래에서 다가와 딸깍(버튼 눌림 + 연한 원) 누르고 사라진다 */
async function clickWithCursor(el: HTMLElement, at?: { x: number; y: number }) {
  const { arrow, ring } = cursorParts();
  const b = el.getBoundingClientRect();
  const x = at?.x ?? b.left + b.width * 0.62;
  const y = at?.y ?? b.top + b.height * 0.55;
  arrow.style.left = `${x - 4}px`;
  arrow.style.top = `${y - 3}px`;
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  await arrow.animate(
    [
      { opacity: 0, transform: 'translate(90px, 60px)' },
      { opacity: 1, transform: 'translate(90px, 60px)', offset: 0.2 },
      { opacity: 1, transform: 'translate(0, 0)' },
    ],
    { duration: 650, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
  ).finished;
  await sleep(120);
  arrow.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.86)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
  if (el.tagName !== 'TEXTAREA') squeeze(el); // 입력칸은 눌려 줄어들지 않는다
  // 가짜 커서라 마우스를 올렸을 때 색(:hover)이 안 생긴다 — 첫 화면 시작 버튼은 누르는 순간 진초록으로
  const box = el.querySelector<HTMLElement>('.rb-start-cta__box');
  if (box) Object.assign(box.style, { background: 'var(--rb-primary)', color: '#fff' });
  if (CLICK_RIPPLE) ring.animate([{ opacity: 1, transform: 'scale(0.3)' }, { opacity: 0, transform: 'scale(1.4)' }], { duration: 450, easing: 'ease-out' });
  await sleep(110);
  el.click();
  await sleep(400);
  arrow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
}

let scrolled = false;
let landed = false;
let cardEdited = false;

/** 첫 화면: 리포트·마이페이지처럼 화면 반쯤씩 내려가며 머물다가, 마무리 구역의 "가입 없이 바로 시작하기"를 누른다 */
async function landing() {
  // 녹화용 크롬 창이 뜨는 사이에 로고 쓰는 효과가 지나가 버려서, 화면이 자리 잡은 뒤 한 번 더 처음부터
  while (!document.querySelector('.rb-logo-anim img')) await sleep(200);
  await sleep(1500);
  document.querySelectorAll('.rb-logo-anim img').forEach((img) =>
    img.getAnimations().forEach((a) => {
      a.currentTime = 0;
      a.play();
    }),
  );
  await sleep(3000);
  const start = document.getElementById('start');
  if (!start) return;
  // 화면이 작으면 그 자리까지 못 내려가니 맨 아래(더 못 내려가는 곳)에서 멈춘다
  const end = () =>
    Math.min(start.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.25, document.documentElement.scrollHeight - window.innerHeight);
  while (window.scrollY < end() - 4) {
    await glide(Math.min(window.scrollY + window.innerHeight * 0.8, end()), 1600);
    if (window.scrollY >= end() - 4) break; // 맨 아래에 닿으면 머물지 않고 바로 누른다
    await sleep(2200);
  }
  const cta = start.querySelector<HTMLElement>('a[href="/voice"]');
  if (cta) await clickWithCursor(cta);
}
const CARD_ADD = ', 언젠가 내가 만든 스콘을 매장에 올리기';

/** 이해 카드에서 이름표가 label인 칸 */
const profileField = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('.rb-profile__row')].find((row) => row.querySelector('label')?.textContent === label)?.querySelector('textarea');

/** 사람이 치듯 칸 끝에 글자를 하나씩 덧붙인다(React 입력칸이라 값 설정 + input 이벤트) */
async function typeInto(el: HTMLTextAreaElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  const b = el.getBoundingClientRect();
  await clickWithCursor(el, { x: b.right - 24, y: b.top + b.height / 2 }); // 칸 끝을 눌러서 고치기 시작
  el.focus();
  el.setSelectionRange(el.value.length, el.value.length);
  await sleep(600);
  for (const ch of text) {
    setValue.call(el, el.value + ch);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(ch === ' ' ? 60 : 110);
  }
  await sleep(1200);
  el.blur();
  cardEdited = true;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 지금 자리에서 to까지 천천히(처음과 끝은 느리게) 내려간다 */
function glide(to: number, dur = 1400) {
  const from = window.scrollY;
  const end = Math.min(to, document.documentElement.scrollHeight - window.innerHeight);
  const t0 = performance.now();
  return new Promise<void>((done) => {
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + (end - from) * (1 - Math.cos(Math.PI * k)) / 2);
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

/** 리포트: 섹션마다 천천히 내려가서 읽을 만큼 멈추고, 다 보면 마이페이지로 넘어가 한 번 훑는다 */
async function scrollReport(report: HTMLElement) {
  await sleep(1500);
  const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
  for (const sec of report.querySelectorAll<HTMLElement>('section')) {
    if (atBottom()) break; // 맨 아래에 닿았으면 남은 섹션은 이미 보이니 더 머물지 않고 바로 마이페이지로
    await glide(sec.getBoundingClientRect().top + window.scrollY - 24);
    await sleep(atBottom() ? 1500 : Math.min(readMs(sec) * 0.6, 5000)); // 맨 아래는 짧게 보고 바로 다음 행동
  }
  seedDemoProgress();
  // 맨 위로 올라가 머리줄 "마이페이지"를 눌러 넘어간다
  await glide(0, 1200);
  await sleep(300);
  const my = [...document.querySelectorAll<HTMLElement>('a[href="/dashboard"]')].find((a) => a.textContent?.trim() === '마이페이지');
  if (my) await clickWithCursor(my);
  await sleep(4000);
  window.scrollTo(0, 0);
  // 마이페이지: 화면 반쯤씩 내려가며 머문다(진행 현황 → 훈련 단계 → 지난 기록 → 연습 발자국)
  while (window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 4) {
    await glide(window.scrollY + window.innerHeight * 0.55);
    await sleep(3000);
  }
}
