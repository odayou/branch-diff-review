import * as vscode from 'vscode'

export function getMergeResolutionHtml(webview: vscode.Webview, nonce: string): string {
  const labels = {
    title: vscode.l10n.t('Resolve Merge Conflicts'),
    previousFile: vscode.l10n.t('Previous conflicted file'),
    nextFile: vscode.l10n.t('Next conflicted file'),
    changedFiles: vscode.l10n.t('Conflicted files'),
    current: vscode.l10n.t('Current (ours)'),
    incoming: vscode.l10n.t('Incoming (theirs)'),
    base: vscode.l10n.t('Base version'),
    resolvedFile: vscode.l10n.t('Resolved file content'),
    useCurrent: vscode.l10n.t('Use Current'),
    useIncoming: vscode.l10n.t('Use Incoming'),
    useBoth: vscode.l10n.t('Use Both'),
    useBase: vscode.l10n.t('Use Base'),
    conflict: vscode.l10n.t('Conflict {0}', '{0}'),
    unresolvedCount: vscode.l10n.t('{0} unresolved conflict markers or blocks', '{0}'),
    saveDraft: vscode.l10n.t('Save Draft'),
    saveAndStage: vscode.l10n.t('Save and Stage Resolved File'),
    staged: vscode.l10n.t('Resolved and staged'),
    unsupported: vscode.l10n.t('Binary merge conflicts cannot be resolved in this panel.'),
    allResolved: vscode.l10n.t('All merge conflicts have been resolved and staged.'),
    noConflictMarkers: vscode.l10n.t('No conflict markers found in this file. Edit the result if needed, then save and stage.'),
    saveHint: vscode.l10n.t('Save the result as a draft, or explicitly stage it as resolved.'),
    selectFile: vscode.l10n.t('Select a conflicted file to resolve.'),
    actionNotDelivered: vscode.l10n.t('The conflict resolution action could not be sent. Try again.'),
  }
  const htmlText = (text: string): string => text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
  const serializedLabels = JSON.stringify(labels).replace(/</g, '\\u003c')
  const csp = `default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';`
  return `<!DOCTYPE html>
<html lang="${htmlText(vscode.env.language)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <title>${htmlText(labels.title)}</title>
  <style nonce="${nonce}">
    * { box-sizing: border-box; }
    body { margin: 0; color: var(--vscode-foreground); background: var(--vscode-editor-background); font: 13px var(--vscode-font-family, sans-serif); }
    button { border: 1px solid var(--vscode-button-border, transparent); border-radius: 3px; padding: 5px 9px; color: var(--vscode-button-foreground); background: var(--vscode-button-background); cursor: pointer; font: inherit; }
    button:hover { background: var(--vscode-button-hoverBackground); }
    button:disabled { opacity: .5; cursor: default; }
    button:focus-visible, textarea:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 1px; }
    header { min-height: 48px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 14px; border-bottom: 1px solid var(--vscode-panel-border); }
    h1 { margin: 0; font-size: 15px; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 6px; }
    .secondary { color: var(--vscode-foreground); background: var(--vscode-button-secondaryBackground); }
    .secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
    .layout { height: calc(100vh - 49px); display: grid; grid-template-columns: minmax(190px, 260px) minmax(0, 1fr); }
    aside { overflow: auto; border-right: 1px solid var(--vscode-panel-border); padding: 12px 8px; }
    .side-heading { padding: 0 8px 10px; color: var(--vscode-descriptionForeground); font-size: 12px; }
    #files { display: grid; gap: 3px; }
    .file { width: 100%; padding: 7px 8px; text-align: left; color: var(--vscode-foreground); background: transparent; border-color: transparent; overflow-wrap: anywhere; }
    .file:hover { background: var(--vscode-list-hoverBackground); }
    .file.active { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
    .file.resolved { color: var(--vscode-descriptionForeground); }
    main { min-width: 0; overflow: auto; padding: 14px 18px 32px; }
    #file-title { margin: 0 0 8px; font-size: 14px; overflow-wrap: anywhere; }
    #progress, #draft-hint, #notice { color: var(--vscode-descriptionForeground); }
    #draft-hint { margin: 10px 0; }
    #notice { margin: 8px 0; padding: 8px 10px; background: var(--vscode-editorWidget-background); }
    #notice[data-kind="error"] { color: var(--vscode-errorForeground); }
    .conflicts { display: grid; gap: 12px; margin: 14px 0 18px; }
    .conflict { border: 1px solid var(--vscode-panel-border); border-radius: 4px; overflow: hidden; }
    .conflict h2 { margin: 0; padding: 7px 10px; background: var(--vscode-editorWidget-background); font-size: 12px; }
    .sources { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .source { min-width: 0; padding: 8px 10px; }
    .source + .source { border-left: 1px solid var(--vscode-panel-border); }
    .source-title { margin-bottom: 6px; color: var(--vscode-descriptionForeground); font-size: 11px; }
    pre { max-height: 240px; overflow: auto; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 12px/1.5 var(--vscode-editor-font-family, monospace); }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 10px; border-top: 1px solid var(--vscode-panel-border); }
    .editor-heading { margin: 18px 0 7px; font-size: 13px; font-weight: 600; }
    textarea { display: block; width: 100%; min-height: 38vh; resize: vertical; padding: 10px; color: var(--vscode-editor-foreground); background: var(--vscode-editor-background); border: 1px solid var(--vscode-input-border, var(--vscode-panel-border)); font: 12px/1.5 var(--vscode-editor-font-family, monospace); tab-size: 2; }
    #empty-state { padding: 28px 14px; color: var(--vscode-descriptionForeground); text-align: center; }
    @media (max-width: 760px) {
      .layout { grid-template-columns: minmax(135px, 180px) minmax(0, 1fr); }
      main { padding-left: 10px; padding-right: 10px; }
      .sources { grid-template-columns: minmax(0, 1fr); }
      .source + .source { border-left: 0; border-top: 1px solid var(--vscode-panel-border); }
    }
  </style>
</head>
<body>
  <header>
    <h1>${htmlText(labels.title)}</h1>
    <div class="toolbar">
      <button class="secondary" data-action="previous">${htmlText(labels.previousFile)}</button>
      <button class="secondary" data-action="next">${htmlText(labels.nextFile)}</button>
      <button class="secondary" data-action="save-draft">${htmlText(labels.saveDraft)}</button>
      <button data-action="save-stage">${htmlText(labels.saveAndStage)}</button>
    </div>
  </header>
  <div class="layout">
    <aside>
      <div class="side-heading">${htmlText(labels.changedFiles)} <span id="progress"></span></div>
      <div id="files"></div>
    </aside>
    <main>
      <div id="notice" role="status" hidden></div>
      <div id="empty-state" hidden></div>
      <div id="resolution" hidden>
        <h2 id="file-title"></h2>
        <div id="unresolved-count"></div>
        <div id="conflicts" class="conflicts"></div>
        <div id="fallback-sources" class="conflict" hidden></div>
        <div class="editor-heading">${htmlText(labels.resolvedFile)}</div>
        <textarea id="result" spellcheck="false"></textarea>
        <div id="draft-hint"></div>
      </div>
    </main>
  </div>
  <script nonce="${nonce}">
    const labels = ${serializedLabels};
    const vscode = acquireVsCodeApi();
    let state;
    let busy = false;
    let draftTimer;
    const filesNode = document.getElementById('files');
    const conflictsNode = document.getElementById('conflicts');
    const fallbackSourcesNode = document.getElementById('fallback-sources');
    const resultNode = document.getElementById('result');
    const noticeNode = document.getElementById('notice');
    const emptyNode = document.getElementById('empty-state');
    const resolutionNode = document.getElementById('resolution');

    function send(type, extra = {}) {
      if (busy) return;
      busy = true;
      updateButtons();
      void vscode.postMessage({ type, ...extra }).then(delivered => {
        if (!delivered) {
          busy = false;
          showNotice(labels.actionNotDelivered, true);
          updateButtons();
        }
      }, () => {
        busy = false;
        showNotice(labels.actionNotDelivered, true);
        updateButtons();
      });
    }

    function sendDraft() {
      if (!state || state.resolved || state.unsupported || !state.currentPath) return;
      clearTimeout(draftTimer);
      vscode.postMessage({ type: 'draft-changed', content: resultNode.value });
    }

    function showNotice(text, error = false) {
      noticeNode.hidden = !text;
      noticeNode.textContent = text || '';
      noticeNode.dataset.kind = error ? 'error' : 'info';
    }

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function renderFiles() {
      filesNode.replaceChildren();
      if (!state) return;
      state.files.forEach((file, index) => {
        const button = element('button', 'file' + (file.resolved ? ' resolved' : '') + (index === state.currentIndex ? ' active' : ''));
        button.textContent = (file.resolved ? '✓ ' : file.unsupported ? '⚠ ' : '') + file.path;
        button.title = file.path;
        button.addEventListener('click', () => {
          sendDraft();
          send('select-file', { index });
        });
        filesNode.append(button);
      });
    }

    function renderSources(conflict, index) {
      const card = element('section', 'conflict');
      card.append(element('h2', '', labels.conflict.replace('{0}', String(index + 1))));
      const sources = element('div', 'sources');
      const current = element('section', 'source');
      current.append(element('div', 'source-title', labels.current), element('pre', '', conflict.current));
      const incoming = element('section', 'source');
      incoming.append(element('div', 'source-title', labels.incoming), element('pre', '', conflict.incoming));
      sources.append(current, incoming);
      if (conflict.base !== undefined) {
        const base = element('section', 'source');
        base.append(element('div', 'source-title', labels.base), element('pre', '', conflict.base));
        sources.append(base);
      }
      card.append(sources);
      const actions = element('div', 'actions');
      const choices = [
        ['current', labels.useCurrent],
        ['incoming', labels.useIncoming],
        ['both', labels.useBoth],
      ];
      if (conflict.base !== undefined) choices.push(['base', labels.useBase]);
      for (const [choice, label] of choices) {
        const button = element('button', 'secondary', label);
        button.addEventListener('click', () => {
          sendDraft();
          send('resolve-conflict', { index, choice, content: resultNode.value });
        });
        actions.append(button);
      }
      card.append(actions);
      return card;
    }

    function renderFallbackSources() {
      fallbackSourcesNode.replaceChildren();
      if (!state || state.resolved || state.unsupported || state.conflicts.length) {
        fallbackSourcesNode.hidden = true;
        return;
      }
      fallbackSourcesNode.hidden = false;
      const sources = element('div', 'sources');
      const current = element('section', 'source');
      current.append(element('div', 'source-title', labels.current), element('pre', '', state.currentContent));
      const incoming = element('section', 'source');
      incoming.append(element('div', 'source-title', labels.incoming), element('pre', '', state.incomingContent));
      sources.append(current, incoming);
      if (state.baseContent !== undefined) {
        const base = element('section', 'source');
        base.append(element('div', 'source-title', labels.base), element('pre', '', state.baseContent));
        sources.append(base);
      }
      fallbackSourcesNode.append(sources);
    }

    function updateButtons() {
      if (!state) return;
      document.querySelector('[data-action="previous"]').disabled = busy || state.currentIndex <= 0;
      document.querySelector('[data-action="next"]').disabled = busy || state.currentIndex >= state.files.length - 1;
      document.querySelector('[data-action="save-draft"]').disabled =
        busy || !state.currentPath || state.resolved || state.unsupported;
      document.querySelector('[data-action="save-stage"]').disabled =
        busy || !state.currentPath || state.resolved || state.unsupported || state.unresolvedCount !== 0;
      resultNode.disabled = busy || state.resolved || state.unsupported;
      document.querySelectorAll('.actions button').forEach(button => { button.disabled = busy; });
    }

    function render() {
      busy = false;
      renderFiles();
      document.getElementById('progress').textContent =
        state.files.length ? '(' + state.resolvedCount + '/' + state.files.length + ')' : '';
      const hasFile = Boolean(state.currentPath);
      resolutionNode.hidden = !hasFile;
      emptyNode.hidden = hasFile;
      emptyNode.textContent = hasFile ? '' : (state.completed ? labels.allResolved : labels.selectFile);
      showNotice(
        state.unsupported ? labels.unsupported : state.notice || '',
        state.unsupported || state.noticeSeverity === 'error',
      );
      if (hasFile) {
        document.getElementById('file-title').textContent = state.currentPath;
        document.getElementById('unresolved-count').textContent = state.resolved
          ? labels.staged
          : labels.unresolvedCount.replace('{0}', String(state.unresolvedCount));
        conflictsNode.replaceChildren(...state.conflicts.map(renderSources));
        renderFallbackSources();
        resultNode.value = state.draftContent;
        document.getElementById('draft-hint').textContent = state.resolved
          ? labels.staged
          : state.unresolvedCount
            ? labels.unresolvedCount.replace('{0}', String(state.unresolvedCount))
            : labels.noConflictMarkers;
      } else {
        conflictsNode.replaceChildren();
        fallbackSourcesNode.replaceChildren();
        fallbackSourcesNode.hidden = true;
        resultNode.value = '';
      }
      updateButtons();
    }

    document.querySelector('[data-action="previous"]').addEventListener('click', () => {
      sendDraft();
      send('previous-file');
    });
    document.querySelector('[data-action="next"]').addEventListener('click', () => {
      sendDraft();
      send('next-file');
    });
    document.querySelector('[data-action="save-stage"]').addEventListener('click', () => {
      clearTimeout(draftTimer);
      send('save-stage', { content: resultNode.value });
    });
    document.querySelector('[data-action="save-draft"]').addEventListener('click', () => {
      clearTimeout(draftTimer);
      send('save-draft', { content: resultNode.value });
    });
    resultNode.addEventListener('input', () => {
      if (!state || state.resolved) return;
      state.unresolvedCount = -1;
      updateButtons();
      document.getElementById('unresolved-count').textContent = labels.unresolvedCount.replace('{0}', '…');
      clearTimeout(draftTimer);
      draftTimer = setTimeout(sendDraft, 180);
    });

    window.addEventListener('message', event => {
      if (!event.data) return;
      if (event.data.type === 'state') {
        state = event.data;
        render();
      } else if (event.data.type === 'draft-status' && state) {
        state.unresolvedCount = event.data.unresolvedCount;
        state.draftContent = event.data.draftContent;
        state.conflicts = event.data.conflicts;
        conflictsNode.replaceChildren(...state.conflicts.map(renderSources));
        renderFallbackSources();
        document.getElementById('unresolved-count').textContent = state.resolved
          ? labels.staged
          : labels.unresolvedCount.replace('{0}', String(state.unresolvedCount));
        document.getElementById('draft-hint').textContent = state.resolved
          ? labels.staged
          : state.unresolvedCount
            ? labels.unresolvedCount.replace('{0}', String(state.unresolvedCount))
            : labels.noConflictMarkers;
        updateButtons();
      } else if (event.data.type === 'error') {
        busy = false;
        showNotice(event.data.message, true);
        updateButtons();
      }
    });
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`
}
