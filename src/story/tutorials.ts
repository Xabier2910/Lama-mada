import tutorialsJson from './tutorials.json';

export interface PracticeStep {
  text: string;
  target: string;
  wait: string;
}

export interface HelpBet {
  name: string;
  text: string;
  cards?: string;
  nums?: number[];
  dice?: number[];
  slots?: string[];
}

export interface HelpDef {
  how: string[];
  bets: HelpBet[];
  pays: [string, string][] | 'paytable' | 'ranking';
  tips: string[];
}

export interface TutorialDef {
  title: string;
  intro: string[];
  practice: PracticeStep[];
  help?: HelpDef;
  hints: Record<string, string>;
}

export const TUTORIALS = (tutorialsJson as unknown as { games: Record<string, TutorialDef> }).games;

export function tutorial(id: string): TutorialDef | undefined {
  return TUTORIALS[id];
}

export function tutorialFlag(id: string): string {
  return `tut:${id}`;
}
