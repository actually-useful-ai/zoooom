import { PAN_STEP, ZOOM_FACTOR } from '../core/constants.js';
import { zoomTowardsPoint, animateMovement, resetView, updateTransform } from '../core/transform.js';
import type { ZoooomState, ZoooomElements, InputCleanup } from '../types.js';

/**
 * Attach keyboard navigation handlers.
 * Arrows pan, +/- zoom, R resets, Escape is reserved for parent contexts.
 */
export function attachKeyboard(
  state: ZoooomState,
  elements: ZoooomElements,
  panStep: number = PAN_STEP,
  zoomFactor: number = ZOOM_FACTOR,
  onPan?: (x: number, y: number) => void,
  onZoom?: (scale: number) => void,
  onReset?: () => void,
): InputCleanup {
  const { container } = elements;

  function pan(dx: number, dy: number) {
    if (state.reducedMotion) {
      state.velocityX = 0;
      state.velocityY = 0;
      state.translateX += dx;
      state.translateY += dy;
      updateTransform(state, elements);
      onPan?.(state.translateX, state.translateY);
    } else {
      if (dx) state.velocityX = dx * 0.2;
      if (dy) state.velocityY = dy * 0.2;
      animateMovement(state, elements, onPan);
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    let handled = true;

    switch (e.key) {
      case 'ArrowLeft':
        pan(panStep, 0);
        break;
      case 'ArrowRight':
        pan(-panStep, 0);
        break;
      case 'ArrowUp':
        pan(0, panStep);
        break;
      case 'ArrowDown':
        pan(0, -panStep);
        break;
      case '+': case '=':
        zoomTowardsPoint(state, elements, zoomFactor, undefined, undefined, onZoom);
        break;
      case '-':
        zoomTowardsPoint(state, elements, 1 / zoomFactor, undefined, undefined, onZoom);
        break;
      case 'r': case 'R':
        resetView(state, elements);
        onReset?.();
        break;
      default:
        handled = false;
    }

    if (handled) e.preventDefault();
  }

  container.addEventListener('keydown', handleKeyDown);

  return () => {
    container.removeEventListener('keydown', handleKeyDown);
  };
}
