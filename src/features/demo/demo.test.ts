import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { prerecordedUrls } from '@/features/interview/prerecorded';
import { buildFaceReport, buildVoiceReport, planCandidates } from '@/features/report/buildReport';
import { DEMO_COACH, DEMO_DETAILS, DEMO_QUESTIONS, DEMO_TALK } from './demo';

describe('촬영 모드 대본', () => {
  it('하루·면접관 대본 대사는 모두 녹음 파일이 있다', () => {
    const lines: string[] = [...DEMO_TALK[1], ...DEMO_TALK[2]].map((t) => t.say as string).concat(DEMO_QUESTIONS);
    for (const l of lines) {
      const urls = prerecordedUrls(l);
      expect(urls?.length, l).toBe(1);
      expect(existsSync(`public${urls![0]}`), l).toBe(true);
    }
  });

  it('리포트 다음 연습 계획은 리포트가 고를 수 있는 습관 안에서 고른다', () => {
    const voice = buildVoiceReport(DEMO_DETAILS.stage1!, {});
    const face = buildFaceReport(DEMO_DETAILS.stage2!);
    const keys = planCandidates(voice, face).map((c) => c.key);
    expect(DEMO_COACH.result.plan.map((p) => p.key).filter((k) => !keys.includes(k)), keys.join()).toEqual([]);
  });
});
