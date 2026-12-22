'use strict';
// The desktop spreadsheet editor exposes the worksheet view to same-origin
// plugins. Keep all version-dependent access here. Never mutate the workbook.
function spreadsheetHost(owner) {
  try {
    if (owner.Asc?.plugin?.info?.editorType !== 'cell' || owner.parent === owner) return null;
    const host = owner.parent;
    const api = host.Asc?.editor;
    const grid = host.document.querySelector('#editor_sdk #ws-canvas');
    const view = api?.wb?.getWorksheet();
    if (!grid || !view?.getCellCoord || !view.model?.getSelection ||
        !api.asc_getActiveWorksheetId || !api.asc_getZoom) return null;
    return {api, grid, view};
  } catch {
    // Web editors can isolate plugin frames. Use the existing panel there.
    return null;
  }
}

function cellName(col, row) {
  let letters = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + (n - 1) % 26) + letters;
  }
  return letters + (row + 1);
}

function createSheetScreen(owner, ui) {
  let anchor, output, ctx, animation, source, controls;
  let previousRect = '', size = 640, enabled = true;

  function remove() {
    owner.cancelAnimationFrame(animation);
    if (output) {
      output.onlostpointercapture = null;
      output.remove();
    }
    output = ctx = anchor = null;
    previousRect = '';
    ui.dock.hidden = true;
    screen.onChange?.();
  }

  function fallback() {
    enabled = false;
    remove();
    ui.warning.hidden = false;
  }

  function focus() {
    if (source) controls.focus();
  }

  function updatePosition() {
    const {api, grid} = anchor.host;
    if (!grid.isConnected || !owner.frameElement?.isConnected) throw Error('Disconnected');
    if (api.asc_getActiveWorksheetId() !== anchor.id || !owner.frameElement.offsetWidth) {
      output.hidden = true;
      return;
    }
    const view = api.wb.getWorksheet();
    const pos = view.getCellCoord(anchor.col, anchor.row);
    const zoom = api.asc_getZoom();
    const x = pos.asc_getX?.() ?? pos._x;
    const y = pos.asc_getY?.() ?? pos._y;
    const left = view.cellsLeft;
    const top = view.cellsTop;
    if (![x,y,left,top,zoom].every(Number.isFinite) || zoom <= 0) throw Error('Unsupported coordinates');
    const width = Math.round(size * zoom);
    const height = Math.round(width * source.height / source.width);
    const maxX = grid.clientWidth, maxY = grid.clientHeight;
    const rect = [x,y,width,height,left,top,maxX,maxY].join(',');
    const hidden = x >= maxX || y >= maxY || x + width <= left || y + height <= top;
    if (output.hidden !== hidden) output.hidden = hidden;
    if (rect === previousRect) return;
    previousRect = rect;
    // Clip to the actual grid, keeping scrollbars and row/column headings usable.
    const inset = [top-y, x+width-maxX, y+height-maxY, left-x]
      .map(value => Math.max(0, value) + 'px').join(' ');
    Object.assign(output.style, {
      left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px',
      clipPath: 'inset(' + inset + ')'
    });
  }

  function tick() {
    try {
      if (source.width && source.height) {
        updatePosition();
        if (!output.hidden) {
          if (output.width !== source.width || output.height !== source.height) {
            output.width = source.width;
            output.height = source.height;
          }
          ctx.drawImage(source, 0, 0);
          controls.hud?.(ctx);
        }
      }
      animation = owner.requestAnimationFrame(tick);
    } catch {fallback()}
  }

  function place() {
    const host = spreadsheetHost(owner);
    if (!host) return fallback();
    try {
      const {api, view, grid} = host;
      const {col, row} = view.model.getSelection().activeCell;
      if (![col,row].every(Number.isInteger)) return fallback();
      remove();
      anchor = {host, col, row, id:api.asc_getActiveWorksheetId()};
      output = grid.ownerDocument.createElement('canvas');
      output.dataset.r7Arcade = 'sheet';
      output.setAttribute('aria-label','R7 Arcade — игровой экран');
      output.style.cssText = 'position:absolute;z-index:6;image-rendering:pixelated;background:#000;cursor:pointer;touch-action:none';
      ctx = output.getContext('2d',{alpha:false});
      output.onmousedown = e => {
        e.preventDefault();
        e.stopPropagation();
        focus();
      };
      output.onclick = e => {e.stopPropagation();focus()};
      output.onpointerdown = e => {
        if (e.button === 0 && controls.fire) {
          output.setPointerCapture(e.pointerId);
          controls.fire(true);
        }
      };
      output.onlostpointercapture = () => controls?.fire?.(false);
      output.onpointermove = e => {
        if (owner.document.hasFocus()) controls.turn?.(e.movementX);
      };
      grid.parentElement.appendChild(output);
      ui.address.textContent = cellName(col,row);
      ui.warning.hidden = true;
      ui.dock.hidden = false;
      screen.onChange?.();
      tick();
      focus();
    } catch {fallback()}
  }

  function stop() {
    source = controls = null;
    remove();
    ui.warning.hidden = true;
  }

  function start(frame, actions) {
    stop();
    if (!frame || !spreadsheetHost(owner)) {
      ui.warning.hidden = owner.Asc?.plugin?.info?.editorType !== 'cell';
      return;
    }
    source = frame;
    controls = actions;

    ui.end.textContent = actions.endLabel;
    if (enabled) place();
  }

  function setEnabled(value) {
    enabled = value;
    if (!source) return;
    if (enabled && !output) return place();
    if (!enabled && output) remove();
    focus();
  }

  ui.move.onclick = place;
  ui.end.onclick = () => controls.end();
  for (const button of ui.sizes) {
    button.onclick = () => {
      size = Number(button.dataset.width);
      for (const item of ui.sizes) item.setAttribute('aria-pressed',String(item===button));
      focus();
    };
  }
  owner.addEventListener('pagehide',stop);
  owner.addEventListener('unload',stop);
  const screen = {start, stop, setEnabled, attached:()=>!!output};
  return screen;
}
