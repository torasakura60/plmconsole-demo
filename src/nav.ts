// 画面をまたいで「開いてほしいもの」を渡す（例：プロジェクト管理から特定のnoteを開く）
let pendingNote = '';
export const openNoteLater = (id: string) => { pendingNote = id; };
export const peekPendingNote = () => pendingNote;
export const clearPendingNote = () => { pendingNote = ''; };
