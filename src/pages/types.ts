import { DemoData } from '../data';
import { Scenario } from '../scenarios';

export type PageProps = {
  data: DemoData;
  setData: (d: DemoData) => void;
  me: Scenario;
  /** 手順ガイドが指している場所なら光らせるクラス名を返す */
  hl: (target: string) => string;
  toast: (msg: string) => void;
  go: (page: string) => void;
  /** 手順ガイド用：画面で起きた出来事を記録する */
  mark: (event: string) => void;
};
