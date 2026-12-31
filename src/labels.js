const labels = {
  en: {
    toolbar: 'Workspace display', main: 'Visible', hidden: 'Hidden', undo: 'Undo',
    locate: 'Reveal current session', session: 'session',
    collapse: 'Collapse all', expand: 'Expand all',
    hide: 'Hide branch', restore: 'Restore branch', restoreParent: 'Restore parent branch',
    pin: 'Pin among siblings', unpin: 'Unpin', pinned: 'Pinned',
    locked: 'Preferences unavailable. Original data preserved.', failed: 'Could not save. Check local storage.',
    stale: 'Settings have changed. Try again.', moved: 'Branch hidden', restored: 'Branch restored',
    updated: 'Display updated', undone: 'Change undone', dropHide: 'Drop to hide', dropRestore: 'Drop to restore',
    unread: 'Unread completion', running: 'Running', waiting: 'Needs input', sessions: 'sessions',
    empty: 'No visible workspaces', show: 'View hidden', failure: 'Unread failure',
    hiddenArchives: 'All archived sessions are in hidden workspaces.', hiddenSessions: 'All matching sessions are in hidden workspaces.',
  },
  zh: {
    toolbar: '工作区显示', main: '在用', hidden: '已隐藏', undo: '撤销',
    locate: '定位当前会话', session: '个会话',
    collapse: '全部收起', expand: '全部展开',
    hide: '隐藏此分支', restore: '恢复此分支', restoreParent: '恢复上级分支',
    pin: '同级置顶', unpin: '取消置顶', pinned: '已置顶',
    locked: '偏好暂不可用，已保留原数据', failed: '保存失败，请检查本地存储',
    stale: '显示设置已变化，请重试', moved: '分支已隐藏', restored: '分支已恢复',
    updated: '显示设置已更新', undone: '已撤销', dropHide: '松开以隐藏', dropRestore: '松开以恢复',
    unread: '完成未读', running: '运行中', waiting: '等待处理', sessions: '个会话',
    empty: '没有在用的工作区', show: '查看已隐藏', failure: '失败未读',
    hiddenArchives: '归档会话都在已隐藏的工作区里', hiddenSessions: '符合筛选条件的会话都在已隐藏的工作区里',
  },
}

export function language(lang) {
  return /^zh|[\u3400-\u9fff]/i.test(lang) ? labels.zh : labels.en
}
