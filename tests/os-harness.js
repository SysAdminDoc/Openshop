import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { vi } from 'vitest';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexPath = join(__dirname, '..', 'index.html');
export const indexHtmlPath = indexPath;
const coverageDir = join(__dirname, '..', '.coverage-temp');
const coveragePath = join(coverageDir, 'index.html');

export function loadOpenShop() {
  delete globalThis.OS;
  mkdirSync(coverageDir, { recursive:true });
  const html = readFileSync(indexPath, 'utf8');
  const start = html.indexOf('const OS = {');
  const tail = html.slice(start);
  const endMatch = tail.search(/\r?\n};\r?\n\r?\n(?:document|window)\.addEventListener/);
  if (start === -1 || endMatch === -1) {
    throw new Error('Could not locate OS object in index.html');
  }
  const end = start + endMatch;
  const appSource = html
    .slice(start, end + 3)
    .replace('const OS =', 'globalThis.OS =');
  const sourceStartLine = html.slice(0, start).split(/\r?\n/).length;
  const source = `${'\n'.repeat(sourceStartLine - 1)}${appSource}`;
  writeFileSync(coveragePath, source, 'utf8');
  // Give V8 the shipped filename instead of attributing the evaluated app
  // object to this test harness. The source remains the exact inline block,
  // but coverage can now report executable lines against index.html.
  new Script(source, { filename:coveragePath }).runInThisContext();
  return globalThis.OS;
}

export function installFabricMock() {
  class Brush {
    constructor(canvas) {
      this.canvas = canvas;
      this.color = '#000000';
      this.width = 1;
    }
  }

  globalThis.fabric = {
    util: {
      invertTransform(matrix) {
        const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = matrix || [];
        const det = a * d - b * c || 1;
        return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
      },
      transformPoint(point, matrix) {
        const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = matrix || [];
        return {
          x: point.x * a + point.y * c + e,
          y: point.x * b + point.y * d + f
        };
      }
    },
    PencilBrush: Brush,
    SprayBrush: class extends Brush {},
    Shadow: class {
      constructor(options) {
        Object.assign(this, options);
      }
    },
    ActiveSelection: class {
      constructor(objects, options = {}) {
        this.type = 'activeSelection';
        this._objects = objects;
        Object.assign(this, options);
      }

      forEachObject(callback) {
        this._objects.forEach(callback);
      }
    }
  };
}

export function createCanvasMock(initialObjects = []) {
  const objects = [...initialObjects];
  let activeObject = null;
  const canvas = {
    objects,
    width: 800,
    height: 600,
    isDrawingMode: false,
    selection: false,
    defaultCursor: 'default',
    hoverCursor: 'default',
    viewportTransform: [1, 0, 0, 1, 0, 0],
    add: vi.fn((object) => {
      objects.push(object);
    }),
    remove: vi.fn((object) => {
      const index = objects.indexOf(object);
      if (index >= 0) objects.splice(index, 1);
    }),
    moveObjectTo: vi.fn((object, index) => {
      const current = objects.indexOf(object);
      if (current < 0) return false;
      objects.splice(current, 1);
      objects.splice(Math.max(0, Math.min(index, objects.length)), 0, object);
      return true;
    }),
    renderAll: vi.fn(),
    requestRenderAll: vi.fn(),
    forEachObject: vi.fn((callback) => {
      objects.forEach(callback);
    }),
    getObjects: vi.fn(() => objects),
    getActiveObject: vi.fn(() => activeObject),
    setActiveObject: vi.fn((object) => {
      activeObject = object;
    }),
    discardActiveObject: vi.fn(() => {
      activeObject = null;
    }),
    toJSON: vi.fn(() => ({ objects: objects.map(({ name, type }) => ({ name, type })) })),
    loadFromJSON: vi.fn(async () => canvas),
    toDataURL: vi.fn(({ format = 'png' } = {}) => `data:image/${format};base64,TEST`),
    zoomToPoint: vi.fn(),
    setViewportTransform: vi.fn((transform) => {
      canvas.viewportTransform = transform;
    }),
    getScenePoint: vi.fn(event => ({ x:event?.clientX ?? 0, y:event?.clientY ?? 0 })),
    setDimensions: vi.fn((dimensions = {}) => {
      if (Number.isFinite(dimensions.width)) canvas.width = dimensions.width;
      if (Number.isFinite(dimensions.height)) canvas.height = dimensions.height;
      return canvas;
    })
  };
  return canvas;
}

export function installModalDelegation() {
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-modal-close]');
    if (c) { const o = c.closest('.modal-overlay'); if (o) o.remove(); }
  });
  document.addEventListener('input', e => {
    if (e.target.type === 'range' && e.target.dataset.suffix && e.target.nextElementSibling)
      e.target.nextElementSibling.textContent = e.target.value + e.target.dataset.suffix;
  });
}

export function mountEditorDom() {
  const optionIds = [
    'opt-select',
    'opt-brush',
    'opt-spray',
    'opt-clone',
    'opt-healing',
    'opt-dodge',
    'opt-burn',
    'opt-sponge',
    'opt-smudge',
    'opt-shape',
    'opt-polygon',
    'opt-star',
    'opt-pen',
    'opt-text',
    'opt-gradient',
    'opt-pattern',
    'opt-marquee',
    'opt-wand',
    'opt-lasso',
    'opt-ai-segment',
    'opt-measure',
    'opt-crop'
  ];
  const tools = ['select', 'brush', 'eraser', 'crop', 'marquee-rect', 'magic-wand', 'ai-segment'];

  document.body.innerHTML = `
    <div id="toolbar">
      ${tools.map((tool) => `<button class="tool-btn" data-tool="${tool}"></button>`).join('')}
    </div>
    <div id="tool-options">
      ${optionIds.map((id) => `<div class="opt-group" id="${id}" style="display:none"></div>`).join('')}
    </div>
    <div id="lasso-overlay" style="display:none"><svg><polygon points=""></polygon></svg></div>
    <div id="pen-overlay" style="display:none"></div>
    <div id="measure-overlay" style="display:none"></div>
    <div id="selection-overlay" style="display:none"></div>
    <div id="canvas-area" role="application" aria-describedby="canvas-a11y-summary"></div>
    <div id="guides-container"></div>
    <div id="canvas-dims"></div>
    <section id="canvas-a11y-tree">
      <p id="canvas-a11y-summary"></p>
      <p id="canvas-a11y-tool"></p>
      <p id="canvas-a11y-layer"></p>
      <p id="canvas-a11y-selection"></p>
      <p id="canvas-a11y-objects"></p>
      <ul id="canvas-a11y-layers"></ul>
    </section>
    <div id="canvas-a11y-live"></div>
    <div id="tool-display"></div>
    <div id="layers-list"></div>
    <div id="layers-list-visual"></div>
    <input id="layer-opacity" value="100">
    <span id="layer-opacity-val"></span>
    <select id="layer-blend"><option value="source-over"></option></select>
    <div id="history-list"></div>
    <div id="object-count"></div>
    <span id="persistence-state" data-state="clean"><i></i><span id="persistence-state-label">Clean</span></span>
    <div id="toast-container"></div>
    <div id="recent-files-area"></div>
    <div id="palette-default"></div>
    <div id="palette-saved"></div>
    <div id="cmd-results"></div>
    <div id="context-menu"></div>
    <div id="sticky-container"></div>
    <div id="timeline-frames"></div>
    <div id="macro-list"></div>
    <div id="ai-progress"><div id="ai-title"></div><div id="ai-msg"></div><div id="ai-bar"></div><div id="ai-pct"></div><div id="compute-actions" hidden><button id="compute-cancel"></button></div></div>
    <span id="brush-size-val"></span>
    <span id="zoom-display"></span>
    <button id="offline-state" data-state="limited"><i></i><span id="offline-state-label"></span></button>
    <div id="panels"></div>
  `;
}

export function quietUiMethods(OS) {
  OS.updateInfoPanel = vi.fn();
  OS.updateLayersPanel = vi.fn();
  OS.updateHistoryPanel = vi.fn();
  OS.updateStatus = vi.fn();
  OS.updateMinimap = vi.fn();
  OS.updateHistogram = vi.fn();
  OS.recordMacroStep = vi.fn();
  OS.drawGrid = vi.fn();
  OS.drawRulers = vi.fn();
  OS._drawPixelGrid = vi.fn();
  OS.cancelCrop = vi.fn();
  OS.toast = vi.fn();
}
