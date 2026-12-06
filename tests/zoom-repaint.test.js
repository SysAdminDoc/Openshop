import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadOpenShop, mountEditorDom } from './os-harness.js';

describe('OpenShop zoom and pan repaint', () => {
  beforeEach(() => {
    localStorage.clear();
    mountEditorDom();
  });

  function fakeCanvas() {
    const canvas = {
      width: 800,
      height: 600,
      viewportTransform: [1, 0, 0, 1, 0, 0],
      imageSmoothingEnabled: true,
      zoomToPoint: vi.fn(),
      setViewportTransform: vi.fn((vpt) => { canvas.viewportTransform = vpt; }),
      requestRenderAll: vi.fn(),
      renderAll: vi.fn(),
      getScenePoint: vi.fn(() => ({ x: 50, y: 60 })),
    };
    return canvas;
  }

  function mountZoomStubs(OS) {
    // Overlay painting / session sync are not under test here; the assertions
    // below only cover the repaint that must follow a viewport change.
    OS._syncSessionWorkspace = vi.fn();
    OS.drawGrid = vi.fn();
    OS.drawRulers = vi.fn();
    OS._drawPixelGrid = vi.fn();
    OS._updateMinimapViewport = vi.fn();
    OS._updatePressureBrush = vi.fn();
  }

  it('repaints the canvas after _zoomToPoint (wheel, buttons, keyboard zoom)', () => {
    const OS = loadOpenShop();
    const canvas = fakeCanvas();
    OS.canvas = canvas;
    OS.zoom = 1;
    mountZoomStubs(OS);

    const next = OS._zoomToPoint(2, { x: 100, y: 100 }, { snap: false });

    expect(next).toBe(2);
    expect(canvas.zoomToPoint).toHaveBeenCalledWith({ x: 100, y: 100 }, 2);
    // The canvas is created with renderOnAddRemove: false, so Fabric does not
    // auto-render after zoomToPoint — the funnel must request it explicitly.
    expect(canvas.requestRenderAll).toHaveBeenCalledTimes(1);
  });

  it('repaints the canvas after zoomFit and zoomReset', () => {
    const OS = loadOpenShop();
    const canvas = fakeCanvas();
    OS.canvas = canvas;
    OS.canvasW = 1920;
    OS.canvasH = 1080;
    mountZoomStubs(OS);
    const area = document.getElementById('canvas-area');
    Object.defineProperty(area, 'clientWidth', { value: 1200, configurable: true });
    Object.defineProperty(area, 'clientHeight', { value: 900, configurable: true });

    OS.zoomFit();
    expect(canvas.requestRenderAll).toHaveBeenCalled();

    canvas.requestRenderAll.mockClear();
    OS.zoomReset();
    expect(canvas.requestRenderAll).toHaveBeenCalled();
  });

  it('repaints the canvas while panning', () => {
    const OS = loadOpenShop();
    const canvas = fakeCanvas();
    OS.canvas = canvas;
    mountZoomStubs(OS);
    OS.state.tool = 'select';
    OS.state.isPanning = true;
    OS.state.panStart = { x: 100, y: 100 };
    const cursorPos = document.createElement('div');
    cursorPos.id = 'cursor-pos';
    document.body.appendChild(cursorPos);

    OS.onMouseMove({ e: { clientX: 120, clientY: 110, offsetX: 50, offsetY: 60 } });

    expect(canvas.setViewportTransform).toHaveBeenCalled();
    expect(canvas.viewportTransform[4]).toBe(20);
    expect(canvas.viewportTransform[5]).toBe(10);
    expect(canvas.requestRenderAll).toHaveBeenCalledTimes(1);
  });
});
