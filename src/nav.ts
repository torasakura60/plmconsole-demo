// 画面をまたいで「開いてほしいもの」を渡す（例：プロジェクト管理から特定のnoteを開く）
let pendingNote = '';
export const openNoteLater = (id: string) => { pendingNote = id; };
export const peekPendingNote = () => pendingNote;
export const clearPendingNote = () => { pendingNote = ''; };

// プロジェクトの画面とスケジュールの間で、開くプロジェクトを渡す
let pendingProject = '';
let pendingTab = '';
export const openProjectLater = (id: string, tab = '') => { pendingProject = id; pendingTab = tab; };
export const takePendingTab = () => { const v = pendingTab; pendingTab = ''; return v; };
export const peekPendingProject = () => pendingProject;
export const clearPendingProject = () => { pendingProject = ''; };

// ポータルから特定のスクラップを開く
let pendingScrap = '';
export const openScrapLater = (id: string) => { pendingScrap = id; };
export const takePendingScrap = () => { const v = pendingScrap; pendingScrap = ''; return v; };

// プロジェクトの画面から note・スクラップへ移ったとき、元のプロジェクトのタブへ戻れるようにする（迷子にしない）
export type ReturnProject = { id: string; tab: string };
let returnProject: ReturnProject | null = null;
export const setReturnProject = (id: string, tab: string) => { returnProject = { id, tab }; };
export const takeReturnProject = () => { const v = returnProject; returnProject = null; return v; };
