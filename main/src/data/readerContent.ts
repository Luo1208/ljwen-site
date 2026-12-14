import { essays } from './essays';
import { works } from './works';

export type EssayPlateId =
  | 'study-lighting'
  | 'wiki-compound'
  | 'selfhost-http3'
  | 'spring-interrupt'
  | 'slop-vs-world';

export interface Section {
  id: string;
  heading: string;
  paragraphs: readonly string[];
  plate?: EssayPlateId;
}

export interface Essay {
  slug: string;
  short: string;
  title: string;
  subtitle: string;
  excerpt: string;
  tag: string;
  source?: { label: string; url: string };
  sections: readonly Section[];
}

export interface Work {
  slug: string;
  short: string;
  tag: string;
  title: string;
  summary: string;
  why: string;
  sections: readonly Section[];
}

export const FULL_ESSAYS = essays.map(essay => {
  const length = essay.sections.flatMap(section => section.paragraphs).join('').length;
  return { ...essay, readingTime: `${Math.ceil(length / 320)} 分钟` };
});
export const FULL_WORKS = works;

export function getEssayBySlug(slug?: string) {
  return FULL_ESSAYS.find(item => item.slug === slug) ?? FULL_ESSAYS[0];
}

export function getWorkBySlug(slug?: string) {
  return FULL_WORKS.find(item => item.slug === slug) ?? FULL_WORKS[0];
}

export const ORBIT_MANUAL = {
  title: '星轨手记',
  subtitle: 'OrbitManual',
  question: ['给火星发一句「在吗」，', '对方秒回，你要等多久？'],
  entries: [
    { id: 'signal', label: '发给火星', href: (from: string) => `/xinggui/?target=mars-avg&from=${from}#signal` },
    { id: 'atlas', label: '从星图开始', href: (from: string) => `/xinggui/?from=${from}` },
  ],
} as const;
