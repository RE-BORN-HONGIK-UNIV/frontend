import type { InterviewSessionSummary, ReportCoachResponse } from '@/lib/api/types';
import { dayKey, localProgress } from '@/features/progress/localProgress';
import { SAMPLE_DETAILS } from '@/features/report/sample';
import type { StageDetails } from '@/features/report/stageDetails';

/**
 * 시연 영상 촬영 모드(주소 끝에 ?demo) — 가상 사용자 "지우"의 대본 대답이 말하는 것처럼 글자로 찍히고,
 * 하루·면접관 말은 미리 녹음한 대본 대사로, 이해 카드·리포트는 미리 만든 값으로 나온다.
 * 마이크·AI 키 없이 매번 같은 화면을 찍을 수 있게 한다. 한 번 켜면 이 탭이 닫힐 때까지 유지된다.
 */
export function isDemo(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('demo')) sessionStorage.setItem('rb.demo', '1');
  return sessionStorage.getItem('rb.demo') === '1';
}

/** 1·2단계: 질문마다 지우의 대답과 하루의 반응(마지막은 마무리 인사) */
export const DEMO_TALK = {
  1: [
    { answer: '지우라고 불러 주세요.', say: '지우님, 반가워요. 요즘은 어떻게 지내세요? 아무 이야기나 편하게 해주세요.' },
    {
      answer: '요즘은 집에서 지내면서, 아침마다 동네를 한 바퀴 산책하고 있어요.',
      say: '지우님, 아침 산책이라니 좋은 습관이네요. 요즘 관심 있는 건 뭐예요? 좋아하는 것도 괜찮아요.',
    },
    { answer: '빵 만드는 거요. 요즘 집에서 식빵이랑 스콘을 자주 구워요.', say: '직접 만든 빵이라니 맛있겠어요. 그걸 좋아하게 된 계기가 있어요?' },
    {
      answer: '산책하다가 동네 빵집에서 갓 구운 빵 냄새를 맡았는데, 그게 너무 좋아서 따라 만들어 보기 시작했어요.',
      say: '빵 냄새에서 시작된 이야기라니 참 좋네요. 오늘 이야기 들려줘서 고마워요, 지우님.',
    },
  ],
  2: [
    {
      answer: '동네 작은 베이커리에서 일해 보고 싶어요.',
      say: '베이커리 일, 생각만 해도 좋네요. 그럼 그동안 해 본 일 중에 기억나는 게 있어요? 학교든 아르바이트든 취미든 다 괜찮아요.',
    },
    {
      answer: '편의점에서 일 년 정도 아르바이트했어요. 물건 정리하고 유통기한 챙기는 일을 주로 했어요.',
      say: '편의점에서 꾸준히 일하면서 꼼꼼하게 챙기셨네요. 그럼 스스로 생각하는 본인의 장점은 뭐예요?',
    },
    {
      answer: '꼼꼼한 편이에요. 재료도 저울로 정확하게 재고, 실수한 건 메모해 뒀다가 다음엔 안 하려고 해요.',
      say: '꼼꼼하게 메모까지 해두는 모습이 좋네요. 그럼 면접을 생각하면 어떤 점이 가장 걱정돼요?',
    },
    {
      answer: '긴장하면 말이 막혀서, 하고 싶은 말을 다 못 할까 봐 걱정돼요.',
      say: '말이 막힐까 걱정되는 마음, 충분히 이해돼요. 오늘 이렇게 차근차근 이야기해 줘서 고마워요.',
    },
  ],
} as const;

/** 2단계 끝 "하루가 이렇게 이해했어요" */
export const DEMO_PROFILE = [
  { label: '부를 이름', value: '지우' },
  { label: '요즘 지내는 이야기', value: '집에서 지내며 아침마다 동네 산책' },
  { label: '관심 있는 것', value: '빵 만들기, 식빵과 스콘 굽기' },
  { label: '좋아하게 된 계기', value: '동네 빵집에서 갓 구운 빵 냄새를 맡고 시작함' },
  { label: '해 보고 싶은 일', value: '동네 작은 베이커리에서 일해 보고 싶음' },
  { label: '해 본 일', value: '편의점 아르바이트로 물건 정리와 유통기한 관리' },
  { label: '나의 장점', value: '꼼꼼함, 재료를 정확히 재고 실수를 메모함' },
  { label: '면접에서 걱정되는 점', value: '긴장하면 말이 막혀 하고 싶은 말을 다 못 할까 걱정' },
];

/** 3단계(난이도 보통: 기본 3 × 꼬리 1): 첫 질문(자기소개) 뒤에 나오는 질문 차례대로 */
export const DEMO_QUESTIONS = [
  '편의점에서 유통기한 관리를 꼼꼼히 하셨다고 했는데, 혹시 기억에 남는 구체적인 상황이 있다면 어떤 식으로 처리하셨는지 이야기해 주실 수 있을까요?',
  '빵 만들기를 할 때 재료를 정확히 재고 메모하신다고 하셨는데, 그런 꼼꼼함이 베이커리에서 일할 때 어떤 도움이 될 거라고 생각하세요?',
  '말씀하신 메모하는 습관이 실제로 도움이 됐던 경험이 있다면, 구체적으로 어떤 상황이었는지 이야기해 주실 수 있을까요?',
  '지우님이 생각하시기에, 동네 작은 베이커리에서 일하게 된다면 가장 해보고 싶은 역할이나 업무는 어떤 건가요?',
  '말씀하신 스콘을 매장에 올리는 목표가 있다고 하셨는데, 그 목표를 위해 지금 따로 연습하거나 준비하고 계신 부분이 있다면 어떤 건가요?',
];

/** 3단계 대답 — 0번은 자기소개, 그 뒤는 DEMO_QUESTIONS 차례 */
export const DEMO_ANSWERS = [
  '안녕하세요, 저는 지우입니다. 요즘은 집에서 식빵이랑 스콘을 굽는 걸 좋아하고, 동네 작은 베이커리에서 일해 보고 싶어서 면접을 준비하게 됐습니다. 편의점에서 일 년 정도 아르바이트를 하면서 물건 정리랑 유통기한 관리를 꼼꼼하게 해 왔습니다.',
  '네, 한 번은 새벽에 들어온 우유 중에 날짜가 하루밖에 안 남은 게 섞여 있었습니다. 그걸 따로 빼 두고 점장님께 말씀드려서 할인 판매로 돌렸습니다. 그 뒤로는 물건이 들어오면 날짜부터 확인하는 습관이 생겼습니다.',
  '베이커리는 반죽 시간이나 굽는 온도가 조금만 달라져도 맛이 달라진다고 들었습니다. 그래서 정해진 방법을 정확하게 지키는 게 중요할 것 같고, 저는 메모하는 습관이 있어서 처음 배우는 일도 빨리 익힐 수 있을 것 같습니다.',
  '편의점에서 처음 일할 때 택배 접수 방법이 헷갈렸는데, 순서를 수첩에 적어 두고 할 때마다 보면서 했습니다. 일주일쯤 지나니까 수첩 없이도 혼자 할 수 있게 됐습니다.',
  '처음에는 빵을 진열하고 손님을 맞는 일부터 잘하고 싶습니다. 그러면서 반죽이나 굽는 과정을 옆에서 배워서, 나중에는 제가 만든 스콘을 매장에 올려 보는 게 목표입니다.',
  '요즘은 같은 스콘을 일주일에 두 번씩 구우면서, 버터 양이랑 굽는 시간을 조금씩 바꿔 보고 결과를 기록하고 있습니다.',
];

/** 리포트 1·2·3단계 분석값 — 예시 리포트 값에, 3단계 대답 표시만 지우의 자기소개로 */
export const DEMO_DETAILS: StageDetails = {
  ...SAMPLE_DETAILS,
  stage3Marks: [
    {
      question: '간단하게 자기소개 부탁드립니다.',
      script:
        '[f:음] 안녕하세요, 저는 지우입니다. 요즘은 [f:음] 집에서 식빵이랑 스콘을 굽는 걸 좋아하고, [p:3초 멈춤] [l:도옹네] 작은 베이커리에서 일해 보고 싶어서 면접을 준비하게 됐습니다. [k:편의점에서 일 년 정도 아르바이트를 하면서 물건 정리랑 유통기한 관리를 꼼꼼하게 해 왔습니다.]',
    },
  ],
};

/** 리포트의 AI 코치 칸(대답 다듬기·다음 연습 방법) — 실제 출력 모양으로 미리 써 둔 값 */
export const DEMO_COACH: ReportCoachResponse = {
  source: 'llm',
  result: {
    picked: ['간단하게 자기소개 부탁드립니다.'],
    rewrites: [
      {
        question: '간단하게 자기소개 부탁드립니다.',
        text: '안녕하세요, 저는 지우입니다. 집에서 식빵과 스콘을 꾸준히 구우면서 동네 작은 베이커리에서 일하고 싶다는 목표가 생겼습니다. 편의점에서 일 년 동안 물건 정리와 유통기한 관리를 맡으며 꼼꼼함을 길렀습니다.',
        changes: ["'음' 같은 말버릇을 뺐어요", '하고 싶은 일 → 해 온 일 순서로 한 문장씩 정리했어요'],
      },
    ],
    plan: [
      { key: 'fluency', how: "질문이 끝나면 숨을 한 번 쉰 뒤 '저는'으로 첫 문장을 시작해 봐요. 빵 이야기처럼 익숙한 주제로 먼저 연습하면 좋아요." },
      { key: 'pause_ctrl', how: '말이 막히면 멈추지 말고 "다시 말씀드리면"으로 이어 가 보세요. 2단계 영상 통화에서 한 번 더 연습해요.' },
    ],
    care: null,
  },
};

/** 말하는 것처럼 대답을 한 글자씩 찍는다(listen()과 같은 모양: stop으로 멈춤) */
export function typeOut(text: string, onText: (t: string) => void) {
  let n = 0;
  const id = setInterval(() => {
    n += 1;
    onText(text.slice(0, n));
    if (n >= text.length) clearInterval(id);
  }, 110);
  return { stop: () => clearInterval(id) };
}

/** 마이페이지: 지우가 일주일째 와서(연습 발자국 = 나무) 세 단계를 마친 기록. 리포트를 다 본 뒤에 채운다 */
export function seedDemoProgress() {
  const day = (back: number) => {
    const d = new Date();
    d.setDate(d.getDate() - back);
    return d;
  };
  localStorage.setItem('rb.visits', JSON.stringify([6, 5, 4, 3, 2, 1, 0].map((b) => dayKey(day(b)))));
  localStorage.setItem('rb.lastVisit', day(1).toDateString());
  localStorage.setItem('rb.streak', '6');
  localProgress.markStage1Done(70);
  localProgress.markStage2Done(70);
  localProgress.markStage3Done('standard');
  // 지난 기록: 일주일 동안 한 단계씩 해 온 것처럼(1단계 6일 전 → 2단계 3일 전 → 3단계 오늘)
  localStorage.setItem('rb.stage1.at', day(6).toISOString());
  localStorage.setItem('rb.stage2.at', day(3).toISOString());
}

/** 마이페이지 지난 기록의 3단계 한 줄(서버 기록 대신) */
export const DEMO_SESSIONS: InterviewSessionSummary[] = [
  { id: 0, tier: 'standard', startedAt: new Date(Date.now() - 600_000).toISOString(), completedAt: new Date().toISOString(), turnCount: DEMO_QUESTIONS.length + 1 },
];
