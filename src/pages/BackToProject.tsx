// note・スクラップの画面の上に出す「プロジェクトに戻る」。プロジェクトの画面から来たときだけ出す
import { useState } from 'react';
import { DemoData } from '../data';
import { openProjectLater, ReturnProject, takeReturnProject } from '../nav';
import { projectName } from '../store';

export const useReturnProject = () => useState<ReturnProject | null>(takeReturnProject)[0];

export function BackToProject({ ret, data, go }: { ret: ReturnProject | null; data: DemoData; go: (p: string) => void }) {
  if (!ret) return null;
  return (
    <button type="button" className="btn sm back-pj" onClick={() => { openProjectLater(ret.id, ret.tab); go('projects'); }}>
      ← {projectName(data, ret.id) || 'プロジェクト'} に戻る
    </button>
  );
}
