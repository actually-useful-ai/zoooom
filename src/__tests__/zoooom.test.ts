import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Zoooom } from '../core/Zoooom.js';
import { ZoooomJoystick } from '../joystick/joystick.js';

// jsdom doesn't implement matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

function touch(container: HTMLElement, type: string, points: [number, number][]) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', {
    value: points.map(([clientX, clientY]) => ({ clientX, clientY })),
  });
  container.dispatchEvent(event);
}

describe('Zoooom class', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true });
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      width: 800, height: 600,
      top: 0, left: 0, bottom: 600, right: 800,
      x: 0, y: 0, toJSON: () => {},
    });
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('creates an image element inside the container', () => {
    const viewer = new Zoooom(container, { src: '' });
    expect(container.querySelector('img.zoooom-image')).toBeTruthy();
    viewer.destroy();
  });

  it('sets data-zoooom attribute on container', () => {
    const viewer = new Zoooom(container, { src: '' });
    expect(container.hasAttribute('data-zoooom')).toBe(true);
    viewer.destroy();
  });

  it('sets ARIA attributes on container', () => {
    const viewer = new Zoooom(container, { src: '' });
    expect(container.getAttribute('role')).toBe('application');
    expect(container.getAttribute('tabindex')).toBe('0');
    expect(container.getAttribute('aria-label')).toContain('arrow keys');
    viewer.destroy();
  });

  it('throws for missing container', () => {
    expect(() => new Zoooom('#nonexistent', { src: '' })).toThrow('not found');
  });

  it('accepts a CSS selector string', () => {
    container.id = 'test-zoooom';
    const viewer = new Zoooom('#test-zoooom', { src: '' });
    expect(container.hasAttribute('data-zoooom')).toBe(true);
    viewer.destroy();
  });

  describe('state', () => {
    it('starts at scale 1', () => {
      const viewer = new Zoooom(container, { src: '' });
      expect(viewer.scale).toBe(1);
      expect(viewer.translateX).toBe(0);
      expect(viewer.translateY).toBe(0);
      viewer.destroy();
    });
  });

  describe('methods', () => {
    it('reset() returns to scale 1, centered', () => {
      const viewer = new Zoooom(container, { src: '' });
      // Manually change state via panTo
      viewer.panTo(100, -50);
      expect(viewer.translateX).toBe(100);
      viewer.reset();
      expect(viewer.scale).toBe(1);
      expect(viewer.translateX).toBe(0);
      expect(viewer.translateY).toBe(0);
      viewer.destroy();
    });

    it('panTo() sets translate', () => {
      const viewer = new Zoooom(container, { src: '' });
      viewer.panTo(200, -100);
      expect(viewer.translateX).toBe(200);
      expect(viewer.translateY).toBe(-100);
      viewer.destroy();
    });

    it('panBy() adds to translate', () => {
      const viewer = new Zoooom(container, { src: '' });
      viewer.panTo(100, 100);
      viewer.panBy(50, -30);
      expect(viewer.translateX).toBe(150);
      expect(viewer.translateY).toBe(70);
      viewer.destroy();
    });

    it('enhance() is an alias for zoomIn()', () => {
      const viewer = new Zoooom(container, { src: '', maxScale: 20 });
      const scaleBefore = viewer.scale;
      viewer.enhance();
      expect(viewer.scale).toBeGreaterThan(scaleBefore);
      viewer.destroy();
    });
  });

  describe('events', () => {
    it.each(['keyboard', 'wheel', 'gesture', 'pinch'])('emits zoom once for %s input and preserves the callback', input => {
      vi.stubGlobal('ongesturestart', null);
      const onZoom = vi.fn();
      const listener = vi.fn();
      const viewer = new Zoooom(container, { src: '', maxScale: 4, onZoom });
      viewer.on('zoom', listener);

      if (input === 'keyboard') {
        container.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
      } else if (input === 'wheel') {
        container.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      } else if (input === 'gesture') {
        container.dispatchEvent(new Event('gesturestart'));
        const event = new Event('gesturechange');
        Object.defineProperty(event, 'scale', { value: 1.5 });
        container.dispatchEvent(event);
      } else {
        touch(container, 'touchstart', [[100, 100], [200, 100]]);
        touch(container, 'touchmove', [[100, 100], [250, 100]]);
      }

      expect(viewer.scale).toBe(1.5);
      expect(onZoom).toHaveBeenCalledTimes(1);
      expect(onZoom).toHaveBeenCalledWith(1.5);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(1.5);
      viewer.destroy();
    });

    it.each(['mouse', 'touch', 'joystick'])('emits pan for %s input and preserves the callback', input => {
      const onPan = vi.fn();
      const listener = vi.fn();
      const viewer = new Zoooom(container, { src: '', onPan });
      viewer.on('pan', listener);

      if (input === 'mouse') {
        container.dispatchEvent(new MouseEvent('mousedown', { clientX: 100, clientY: 100 }));
        container.dispatchEvent(new MouseEvent('mousemove', { clientX: 120, clientY: 130 }));
        container.dispatchEvent(new MouseEvent('mouseup'));
      } else if (input === 'touch') {
        touch(container, 'touchstart', [[100, 100]]);
        touch(container, 'touchmove', [[120, 130]]);
      } else {
        viewer.applyVelocity(20, 30);
      }

      expect(onPan).toHaveBeenCalledTimes(1);
      expect(onPan).toHaveBeenCalledWith(20, 30);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(20, 30);
      viewer.destroy();
    });

    it('emits reset from the keyboard', () => {
      const viewer = new Zoooom(container, { src: '' });
      const listener = vi.fn();
      viewer.on('reset', listener);
      viewer.panTo(10, 20);
      container.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
      expect(listener).toHaveBeenCalledTimes(1);
      expect(viewer.translateX).toBe(0);
      expect(viewer.translateY).toBe(0);
      viewer.destroy();
    });

    it('notifies destroy listeners before clearing them', () => {
      const viewer = new Zoooom(container, { src: '' });
      const listener = vi.fn();
      viewer.on('destroy', listener);
      viewer.destroy();
      expect(listener).toHaveBeenCalledTimes(1);
      viewer.emit('destroy');
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('emits pan event on panTo', () => {
      const viewer = new Zoooom(container, { src: '' });
      const handler = vi.fn();
      viewer.on('pan', handler);
      viewer.panTo(10, 20);
      expect(handler).toHaveBeenCalledWith(10, 20);
      viewer.destroy();
    });

    it('emits reset event', () => {
      const viewer = new Zoooom(container, { src: '' });
      const handler = vi.fn();
      viewer.on('reset', handler);
      viewer.reset();
      expect(handler).toHaveBeenCalled();
      viewer.destroy();
    });

    it('off() removes handler', () => {
      const viewer = new Zoooom(container, { src: '' });
      const handler = vi.fn();
      viewer.on('pan', handler);
      viewer.off('pan', handler);
      viewer.panTo(10, 20);
      expect(handler).not.toHaveBeenCalled();
      viewer.destroy();
    });
  });

  describe('configuration and keyboard access', () => {
    it.each<[string, number, number]>([
      ['ArrowLeft', 30, 0],
      ['ArrowRight', -30, 0],
      ['ArrowUp', 0, 30],
      ['ArrowDown', 0, -30],
    ])('pans immediately for %s with reduced motion and no animation', (key, x, y) => {
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      vi.spyOn(window, 'matchMedia').mockReturnValue({ ...query, matches: true });
      const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
      const onPan = vi.fn();
      const listener = vi.fn();
      const viewer = new Zoooom(container, { src: '', panStep: 30, onPan });
      viewer.on('pan', listener);
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      container.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(viewer.translateX).toBe(x);
      expect(viewer.translateY).toBe(y);
      expect(onPan).toHaveBeenCalledTimes(1);
      expect(onPan).toHaveBeenCalledWith(x, y);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(x, y);
      expect(viewer.getState().velocityX).toBe(0);
      expect(viewer.getState().velocityY).toBe(0);
      expect(raf).not.toHaveBeenCalled();
      viewer.destroy();
    });

    it('uses configured damping for keyboard momentum and emits pan per frame', () => {
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation(fn => frames.push(fn));
      const viewer = new Zoooom(container, { src: '', panStep: 50, velocityDamping: 0.5 });
      const listener = vi.fn();
      viewer.on('pan', listener);
      container.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      frames.shift()!(0);
      frames.shift()!(16);
      expect(viewer.translateX).toBe(-15);
      expect(listener).toHaveBeenNthCalledWith(1, -10, 0);
      expect(listener).toHaveBeenNthCalledWith(2, -15, 0);
      viewer.destroy();
    });

    it('honors minScale for public, keyboard, and wheel zoom', () => {
      const viewer = new Zoooom(container, { src: '', minScale: 0.25 });
      viewer.zoomTo(0.1);
      expect(viewer.scale).toBe(0.25);
      viewer.zoomTo(0.3);
      container.dispatchEvent(new KeyboardEvent('keydown', { key: '-' }));
      expect(viewer.scale).toBe(0.25);
      viewer.zoomTo(0.3);
      container.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
      expect(viewer.scale).toBe(0.25);
      viewer.destroy();
    });

    it('preserves explicit maxScale and minScale during pinch gestures', () => {
      const viewer = new Zoooom(container, { src: '', minScale: 0.25, maxScale: 2 });
      touch(container, 'touchstart', [[100, 100], [200, 100]]);
      touch(container, 'touchmove', [[100, 100], [500, 100]]);
      expect(viewer.scale).toBe(2);
      expect(viewer.getState().maxScale).toBe(2);
      touch(container, 'touchmove', [[100, 100], [110, 100]]);
      expect(viewer.scale).toBe(0.25);
      viewer.destroy();
    });

    it('still calculates automatic maxScale during pinch gestures', () => {
      const viewer = new Zoooom(container, { src: '', overscaleFactor: 3 });
      const mobile = window.innerWidth <= 768;
      touch(container, 'touchstart', [[100, 100], [200, 100]]);
      touch(container, 'touchmove', [[100, 100], [1100, 100]]);
      expect(viewer.getState().maxScale).toBe(mobile ? 6 : 3);
      expect(viewer.scale).toBe(mobile ? 6 : 3);
      viewer.destroy();
    });

    it('uses native non-submit joystick zoom buttons and restores focus when hidden', () => {
      const viewer = new Zoooom(container, { src: '' });
      const joystick = new ZoooomJoystick(viewer);
      const wrap = container.querySelector<HTMLElement>('.zoooom-joystick-wrap')!;
      const zoomIn = container.querySelector<HTMLButtonElement>('.zoooom-zoom-in')!;
      const zoomOut = container.querySelector<HTMLButtonElement>('.zoooom-zoom-out')!;
      const toggle = container.querySelector<HTMLButtonElement>('.zoooom-joystick-toggle')!;
      expect(wrap.inert).toBe(true);
      joystick.show();
      expect(wrap.inert).toBe(false);
      for (const button of [toggle, zoomIn, zoomOut]) {
        expect(button).toBeInstanceOf(HTMLButtonElement);
        expect(button.type).toBe('button');
        expect(button.getAttribute('aria-label')).toBeTruthy();
      }
      zoomIn.focus();
      zoomIn.click();
      expect(viewer.scale).toBe(1.5);
      zoomOut.click();
      expect(viewer.scale).toBe(1);
      joystick.hide();
      expect(document.activeElement).toBe(toggle);
      expect(wrap.inert).toBe(true);
      joystick.destroy();
      viewer.destroy();
    });
  });

  describe('destroy', () => {
    it('removes image element from container', () => {
      const viewer = new Zoooom(container, { src: '' });
      expect(container.querySelector('img')).toBeTruthy();
      viewer.destroy();
      expect(container.querySelector('img')).toBeNull();
    });

    it('removes data-zoooom attribute', () => {
      const viewer = new Zoooom(container, { src: '' });
      viewer.destroy();
      expect(container.hasAttribute('data-zoooom')).toBe(false);
    });

    it('removes role and aria-label', () => {
      const viewer = new Zoooom(container, { src: '' });
      viewer.destroy();
      expect(container.hasAttribute('role')).toBe(false);
      expect(container.hasAttribute('aria-label')).toBe(false);
    });
  });
});
