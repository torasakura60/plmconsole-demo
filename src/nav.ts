// 画面をまたいで「開いてほしいもの」を渡す（例：プロジェクト管理から特定のnoteを開く）
let pendingNote = '';
export const openNoteLater = (id: string) => { pendingNote = id; };
export const peekPendingNote = () => pendingNote;
export const clearPendingNote = () => { pendingNote = ''; };

// プロジェクトの画面とスケジュールの間で、開くプロジェクトを渡す
let pendingProject = '';
export const openProjectLater = (id: string) => { pendingProject = id; };
export const peekPendingProject = () => pendingProject;
export const clearPendingProject = () => { pendingProject = ''; };

// ポータルから特定のスクラップを開く
let pendingScrap = '';
export const openScrapLater = (id: string) => { pendingScrap = id; };
export const takePendingScrap = () => { const v = pendingScrap; pendingScrap = ''; return v; };
