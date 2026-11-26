import * as vscode from 'vscode'

export function getReviewHtml(webview: vscode.Webview, nonce: string): string {
  const labels = {
    title: vscode.l10n.t('Branch Diff Review'),
    previousFile: vscode.l10n.t('Previous file'),
    nextFile: vscode.l10n.t('Next file'),
    changedFiles: vscode.l10n.t('Changed files'),
    previousDifference: vscode.l10n.t('Previous difference'),
    nextDifference: vscode.l10n.t('Next difference'),
    openWorkingFile: vscode.l10n.t('Open working file in editor'),
    saveWorkingChanges: vscode.l10n.t('Save working changes'),
    keepWholeWorkingFile: vscode.l10n.t('Keep whole working file'),
    adoptWholeBranchFile: vscode.l10n.t('Adopt whole branch file'),
    noLinesOnThisSide: vscode.l10n.t('(no lines on this side)'),
    difference: vscode.l10n.t('Difference {0}', '{0}'),
    reviewed: vscode.l10n.t('Reviewed'),
    keepWorkingBlock: vscode.l10n.t('Keep working block'),
    applyBranchBlock: vscode.l10n.t('Apply branch block'),
    workingTreeLine: vscode.l10n.t('Working tree · line {0}', '{0}'),
    branchLine: vscode.l10n.t('Branch · line {0}', '{0}'),
    comparingWith: vscode.l10n.t('Comparing with {0}', '{0}'),
    filePosition: vscode.l10n.t('{0} · {1}/{2}', '{0}', '{1}', '{2}'),
    allDifferencesProcessed: vscode.l10n.t(
      'All differences have been processed. This final comparison remains open.',
    ),
    noDifferenceBlocks: vscode.l10n.t('No difference blocks remain in this file.'),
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
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    body { margin: 0; color: var(--vscode-foreground, #cccccc); background: var(--vscode-editor-background, #1e1e1e); font: 13px var(--vscode-font-family, sans-serif); }
    button { border: 1px solid var(--vscode-button-border, transparent); border-radius: 3px; padding: 5px 9px; color: var(--vscode-button-foreground, #ffffff); background: var(--vscode-button-background, #0e639c); cursor: pointer; font: inherit; }
    button:hover { background: var(--vscode-button-hoverBackground, #1177bb); }
    button:disabled { opacity: .5; cursor: default; }
    button:focus-visible { outline: 2px solid var(--vscode-focusBorder, #007fd4); outline-offset: 2px; }
    header { min-height: 52px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 16px; border-bottom: 1px solid var(--vscode-panel-border); }
    h1 { margin: 0; font-size: 15px; font-weight: 600; }
    #branch { color: var(--vscode-descriptionForeground); font-size: 12px; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .toolbar button.secondary, .hunk-actions button.secondary { color: var(--vscode-foreground, #cccccc); background: var(--vscode-button-secondaryBackground, #3a3d41); }
    .toolbar button.secondary:hover, .hunk-actions button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground, #45494e); }
    .layout { height: calc(100vh - 53px); display: grid; grid-template-columns: minmax(190px, 260px) minmax(0, 1fr); }
    aside { overflow: auto; border-right: 1px solid var(--vscode-panel-border); padding: 12px 8px; }
    .side-heading { display: flex; justify-content: space-between; padding: 0 8px 10px; color: var(--vscode-descriptionForeground); font-size: 12px; }
    #files { display: grid; gap: 2px; }
    .file { width: 100%; display: flex; align-items: center; gap: 7px; padding: 7px 8px; text-align: left; color: var(--vscode-foreground); background: transparent; border-color: transparent; overflow-wrap: anywhere; }
    .file:hover { background: var(--vscode-list-hoverBackground); }
    .file.active { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
    .file .mark { width: 14px; flex: 0 0 14px; color: var(--vscode-testing-iconPassed); }
    main { min-width: 0; overflow: auto; padding: 14px 20px 36px; }
    .main-toolbar { position: sticky; top: -14px; z-index: 2; display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 0; background: var(--vscode-editor-background); }
    #file-title { margin: 8px 0 14px; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
    #progress { color: var(--vscode-descriptionForeground); font-size: 12px; }
    #notice { margin: 8px 0; padding: 9px 12px; border-left: 3px solid var(--vscode-testing-iconPassed); background: var(--vscode-editorWidget-background); }
    #notice[hidden] { display: none; }
    .hunks { display: grid; gap: 16px; }
    .hunk { border: 1px solid var(--vscode-panel-border, #454545); border-radius: 4px; overflow: hidden; scroll-margin-top: 55px; }
    .hunk.resolved { opacity: .68; }
    .hunk-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; background: var(--vscode-editorWidget-background); border-bottom: 1px solid var(--vscode-panel-border); }
    .hunk-heading strong { font-size: 12px; }
    .hunk-actions { display: flex; gap: 6px; }
    .hunk-actions button { padding: 3px 7px; font-size: 12px; }
    .columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .side { min-width: 0; }
    .side + .side { border-left: 1px solid var(--vscode-panel-border); }
    .side-title { padding: 6px 10px; color: var(--vscode-descriptionForeground); background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); font-size: 11px; }
    .line { display: flex; min-height: 20px; font: 12px/20px var(--vscode-editor-font-family, monospace); white-space: pre; }
    .line.changed { background: var(--vscode-diffEditor-removedLineBackground, #5a1d1d); }
    .branch .line.changed { background: var(--vscode-diffEditor-insertedLineBackground, #1e4f2a); }
    .line-number { width: 48px; flex: 0 0 48px; padding-right: 8px; color: var(--vscode-editorLineNumber-foreground); text-align: right; user-select: none; }
    .line-content { min-width: 0; overflow-x: auto; padding: 0 8px; }
    .hljs-comment, .hljs-quote, .hljs-doctag { color: var(--vscode-debugTokenExpression-name, #6a9955); }
    .hljs-keyword, .hljs-selector-tag, .hljs-literal { color: var(--vscode-symbolIcon-keywordForeground, #569cd6); }
    .hljs-string, .hljs-regexp, .hljs-template-variable { color: var(--vscode-debugTokenExpression-string, #ce9178); }
    .hljs-number { color: var(--vscode-debugTokenExpression-number, #b5cea8); }
    .hljs-title, .hljs-built_in, .hljs-type { color: var(--vscode-symbolIcon-functionForeground, #dcdcaa); }
    .hljs-attr, .hljs-attribute, .hljs-property, .hljs-variable { color: var(--vscode-symbolIcon-propertyForeground, #9cdcfe); }
    .hljs-operator, .hljs-punctuation { color: var(--vscode-editor-foreground); }
    .empty { padding: 9px 10px; color: var(--vscode-descriptionForeground); font: 12px var(--vscode-font-family); }
    #empty-state { padding: 24px; color: var(--vscode-descriptionForeground); text-align: center; }
    @media (max-width: 760px) {
      .layout { grid-template-columns: minmax(130px, 180px) minmax(0, 1fr); }
      main { padding-left: 10px; padding-right: 10px; }
      .columns { grid-template-columns: minmax(0, 1fr); }
      .side + .side { border-left: 0; border-top: 1px solid var(--vscode-panel-border); }
    }
  </style>
</head>
<body>
  <header>
    <div><h1>${htmlText(labels.title)}</h1><span id="branch"></span></div>
    <div class="toolbar">
      <button class="secondary" data-action="previous-file" title="${htmlText(labels.previousFile)}">← ${htmlText(labels.previousFile)}</button>
      <button class="secondary" data-action="next-file" title="${htmlText(labels.nextFile)}">${htmlText(labels.nextFile)} →</button>
    </div>
  </header>
  <div class="layout">
    <aside>
      <div class="side-heading"><span>${htmlText(labels.changedFiles)}</span><span id="progress"></span></div>
      <div id="files"></div>
    </aside>
    <main>
      <div class="main-toolbar">
        <button class="secondary" data-action="previous-hunk">↑ ${htmlText(labels.previousDifference)}</button>
        <button class="secondary" data-action="next-hunk">↓ ${htmlText(labels.nextDifference)}</button>
        <button class="secondary" data-action="open-working-file">${htmlText(labels.openWorkingFile)}</button>
        <button class="secondary" data-action="save-file">${htmlText(labels.saveWorkingChanges)}</button>
        <button class="secondary" data-action="keep-file">${htmlText(labels.keepWholeWorkingFile)}</button>
        <button data-action="adopt-file">${htmlText(labels.adoptWholeBranchFile)}</button>
      </div>
      <div id="notice" role="status" hidden></div>
      <div id="file-title"></div>
      <div id="hunks" class="hunks"></div>
      <div id="empty-state" hidden></div>
    </main>
  </div>
  <script nonce="${nonce}">
    const labels = ${serializedLabels};
    const vscode = acquireVsCodeApi();
    let state;
    let currentHunk = 0;
    const filesNode = document.getElementById('files');
    const hunksNode = document.getElementById('hunks');
    const noticeNode = document.getElementById('notice');

    function format(message, ...values) {
      return message.replace(/\{(\d+)\}/g, (match, index) => values[Number(index)] ?? match);
    }

    function send(type, extra = {}) {
      vscode.postMessage({ type, ...extra });
    }

    function moveHunk(direction) {
      if (!state || !state.hunks.length) return;
      currentHunk = direction === 'next'
        ? (currentHunk + 1) % state.hunks.length
        : (currentHunk - 1 + state.hunks.length) % state.hunks.length;
      document.getElementById('hunk-' + currentHunk)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function appendHighlightTokens(source, target) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          target.append(document.createTextNode(child.textContent || ''));
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.nodeName === 'SPAN') {
            const span = document.createElement('span');
            span.className = Array.from(child.classList)
              .filter(className => /^[a-z0-9_-]+$/i.test(className))
              .join(' ');
            appendHighlightTokens(child, span);
            target.append(span);
          } else {
            appendHighlightTokens(child, target);
          }
        }
      }
    }

    function setHighlightedText(target, text, highlightedHtml) {
      if (highlightedHtml === undefined) {
        target.textContent = text;
        return;
      }
      const template = document.createElement('template');
      template.innerHTML = highlightedHtml;
      appendHighlightTokens(template.content, target);
    }

    function renderSide(title, sideClass, before, changed, after, lineStart) {
      const side = element('section', 'side ' + sideClass);
      side.append(element('div', 'side-title', title));
      const all = [
        ...before.map((line, index) => ({ ...line, changed: false, number: lineStart + index })),
        ...changed.map((line, index) => ({ ...line, changed: true, number: lineStart + before.length + index })),
        ...after.map((line, index) => ({ ...line, changed: false, number: lineStart + before.length + changed.length + index }))
      ];
      if (!all.length) {
        side.append(element('div', 'empty', labels.noLinesOnThisSide));
        return side;
      }
      for (const line of all) {
        const row = element('div', line.changed ? 'line changed' : 'line');
        row.append(element('span', 'line-number', String(line.number)));
        const content = element('span', 'line-content');
        setHighlightedText(content, line.text, line.highlightedHtml);
        row.append(content);
        side.append(row);
      }
      return side;
    }

    function renderHunk(hunk, index) {
      const card = element('article', hunk.resolved ? 'hunk resolved' : 'hunk');
      card.id = 'hunk-' + index;
      const heading = element('div', 'hunk-heading');
      heading.append(element(
        'strong',
        '',
        format(labels.difference, index + 1) + (hunk.resolved ? ' · ' + labels.reviewed : ''),
      ));
      const actions = element('div', 'hunk-actions');
      if (!hunk.resolved) {
        const keep = element('button', 'secondary', labels.keepWorkingBlock);
        keep.addEventListener('click', () => send('keep-hunk', { signature: hunk.signature }));
        const apply = element('button', '', labels.applyBranchBlock);
        apply.addEventListener('click', () => send('apply-hunk', { signature: hunk.signature }));
        actions.append(keep, apply);
      }
      heading.append(actions);
      card.append(heading);
      const columns = element('div', 'columns');
      const oldLine = hunk.oldCount === 0 ? hunk.oldStart + 1 : hunk.oldStart;
      const newLine = hunk.newCount === 0 ? hunk.newStart + 1 : hunk.newStart;
      columns.append(renderSide(format(labels.workingTreeLine, oldLine), 'working', hunk.workingBefore, hunk.workingLines, hunk.workingAfter, hunk.workingLineStart));
      columns.append(renderSide(format(labels.branchLine, newLine), 'branch', hunk.branchBefore, hunk.branchLines, hunk.branchAfter, hunk.branchLineStart));
      card.append(columns);
      return card;
    }

    function render() {
      if (!state) return;
      document.getElementById('branch').textContent = format(labels.comparingWith, state.branch);
      document.getElementById('progress').textContent = state.handledCount + '/' + state.files.length;
      document.getElementById('file-title').textContent = format(
        labels.filePosition,
        state.currentPath,
        state.currentIndex + 1,
        state.files.length,
      );
      document.querySelector('[data-action="open-working-file"]').disabled = !state.workingExists;
      document.querySelector('[data-action="save-file"]').disabled = !state.workingDirty;
      document.querySelector('[data-action="previous-file"]').disabled = state.currentIndex === 0;
      document.querySelector('[data-action="next-file"]').disabled = state.completed && state.currentIndex === state.files.length - 1;
      document.querySelector('[data-action="previous-hunk"]').disabled = state.hunks.length === 0;
      document.querySelector('[data-action="next-hunk"]').disabled = state.hunks.length === 0;
      noticeNode.hidden = !state.notice;
      noticeNode.textContent = state.notice || '';
      filesNode.replaceChildren();
      state.files.forEach((file, index) => {
        const button = element('button', 'file' + (index === state.currentIndex ? ' active' : ''));
        button.title = file.path;
        button.append(element('span', 'mark', file.handled ? '✓' : ''));
        button.append(element('span', '', file.path));
        button.addEventListener('click', () => send('select-file', { index }));
        filesNode.append(button);
      });
      hunksNode.replaceChildren();
      state.hunks.forEach((hunk, index) => hunksNode.append(renderHunk(hunk, index)));
      const empty = document.getElementById('empty-state');
      empty.hidden = state.hunks.length > 0;
      empty.textContent = state.hunks.length ? '' : (state.completed
        ? labels.allDifferencesProcessed
        : labels.noDifferenceBlocks);
      currentHunk = Math.min(currentHunk, Math.max(state.hunks.length - 1, 0));
    }

    document.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (action === 'previous-file') send('previous-file');
        if (action === 'next-file') send('next-file');
        if (action === 'keep-file') send('keep-file');
        if (action === 'adopt-file') send('adopt-file');
        if (action === 'open-working-file') send('open-working-file');
        if (action === 'save-file') send('save-file');
        if (action === 'previous-hunk' || action === 'next-hunk') {
          moveHunk(action === 'next-hunk' ? 'next' : 'previous');
        }
      });
    });

    window.addEventListener('keydown', event => {
      if (event.key === 'F7') {
        event.preventDefault();
        moveHunk(event.shiftKey ? 'previous' : 'next');
      } else if (event.altKey && event.key === 'ArrowDown') {
        event.preventDefault();
        send('next-file');
      } else if (event.altKey && event.key === 'ArrowUp') {
        event.preventDefault();
        send('previous-file');
      }
    });

    window.addEventListener('message', event => {
      if (event.data && event.data.type === 'state') {
        state = event.data;
        currentHunk = 0;
        render();
      }
    });
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`
}
