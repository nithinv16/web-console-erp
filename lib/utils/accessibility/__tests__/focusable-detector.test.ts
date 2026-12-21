/**
 * Tests for FocusableDetector
 */

import { FocusableDetector } from '../focusable-detector';
import { installLayoutMock } from '@/lib/__tests__/helpers/layout-mock';

// jsdom has no layout (offsetWidth/offsetHeight are always 0), which the
// visibility checks under test rely on.
let restoreLayout: () => void;
beforeAll(() => {
  restoreLayout = installLayoutMock();
});
afterAll(() => restoreLayout());

describe('FocusableDetector', () => {
  let detector: FocusableDetector;
  let container: HTMLElement;

  beforeEach(() => {
    detector = new FocusableDetector();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  describe('findFocusableElements', () => {
    it('should find all focusable elements', () => {
      container.innerHTML = `
        <button>Button</button>
        <a href="#">Link</a>
        <input type="text" />
        <select><option>Option</option></select>
      `;
      
      const focusable = detector.findFocusableElements(container);
      expect(focusable.length).toBe(4);
    });

    it('should not include disabled elements', () => {
      container.innerHTML = `
        <button disabled>Disabled</button>
        <input type="text" disabled />
      `;
      
      const focusable = detector.findFocusableElements(container);
      expect(focusable).toHaveLength(0);
    });

    it('should not include elements that are not rendered', () => {
      container.innerHTML = `
        <div style="display: none"><button>Inside display:none</button></div>
        <button style="visibility: hidden">Invisible</button>
        <button hidden>Hidden attribute</button>
        <button tabindex="-1">Removed from tab order</button>
      `;

      const focusable = detector.findFocusableElements(container);
      expect(focusable).toHaveLength(0);
    });

    it('should report tab index and aria-hidden state', () => {
      container.innerHTML = `
        <div tabindex="2" id="a">A</div>
        <div aria-hidden="true"><button id="b">B</button></div>
      `;

      const [a, b] = detector.findFocusableElements(container);
      expect(a).toMatchObject({ tabIndex: 2, isVisible: true, ariaHidden: false });
      expect(b).toMatchObject({ tabIndex: 0, isVisible: true, ariaHidden: true });
    });

    it('should not include hidden inputs', () => {
      container.innerHTML = '<input type="hidden" value="test" />';
      
      const focusable = detector.findFocusableElements(container);
      expect(focusable).toHaveLength(0);
    });

    it('should include elements with tabindex', () => {
      container.innerHTML = '<div tabindex="0">Focusable Div</div>';
      
      const focusable = detector.findFocusableElements(container);
      expect(focusable.length).toBe(1);
    });
  });

  describe('isFocusable', () => {
    it('should return true for buttons', () => {
      const button = document.createElement('button');
      container.appendChild(button);
      
      expect(detector.isFocusable(button)).toBe(true);
    });

    it('should return false for disabled buttons', () => {
      const button = document.createElement('button');
      button.disabled = true;
      container.appendChild(button);
      
      expect(detector.isFocusable(button)).toBe(false);
    });

    it('should return true for links with href', () => {
      const link = document.createElement('a');
      link.href = '#';
      container.appendChild(link);
      
      expect(detector.isFocusable(link)).toBe(true);
    });

    it('should return false for links without href', () => {
      const link = document.createElement('a');
      container.appendChild(link);
      
      expect(detector.isFocusable(link)).toBe(false);
    });
  });

  describe('removeFocusability', () => {
    it('should set tabindex to -1', () => {
      const button = document.createElement('button');
      container.appendChild(button);
      
      detector.removeFocusability(button);
      
      expect(button.getAttribute('tabindex')).toBe('-1');
    });

    it('should add inert attribute', () => {
      const button = document.createElement('button');
      container.appendChild(button);
      
      detector.removeFocusability(button);
      
      expect(button.hasAttribute('inert')).toBe(true);
    });

    it('should preserve original tabindex', () => {
      const div = document.createElement('div');
      div.setAttribute('tabindex', '5');
      container.appendChild(div);
      
      detector.removeFocusability(div);
      
      expect(div.getAttribute('data-original-tabindex')).toBe('5');
    });
  });

  describe('restoreFocusability', () => {
    it('should restore original tabindex', () => {
      const div = document.createElement('div');
      div.setAttribute('tabindex', '3');
      container.appendChild(div);
      
      detector.removeFocusability(div);
      detector.restoreFocusability(div);
      
      expect(div.getAttribute('tabindex')).toBe('3');
      expect(div.hasAttribute('data-original-tabindex')).toBe(false);
    });

    it('should remove inert attribute', () => {
      const button = document.createElement('button');
      container.appendChild(button);
      
      detector.removeFocusability(button);
      detector.restoreFocusability(button);
      
      expect(button.hasAttribute('inert')).toBe(false);
    });
  });

  describe('findFocusableInAriaHidden', () => {
    it('should find focusable elements in aria-hidden containers', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <button>Button</button>
          <input type="text" />
        </div>
      `;
      
      const focusable = detector.findFocusableInAriaHidden(container);
      expect(focusable.length).toBeGreaterThan(0);
    });
  });

  describe('getFirstFocusable', () => {
    it('should return first focusable element', () => {
      container.innerHTML = `
        <button id="first">First</button>
        <button id="second">Second</button>
      `;
      
      const first = detector.getFirstFocusable(container);
      expect(first?.id).toBe('first');
    });

    it('should return null if no focusable elements', () => {
      container.innerHTML = '<div>No focusable elements</div>';
      
      const first = detector.getFirstFocusable(container);
      expect(first).toBeNull();
    });
  });

  describe('getLastFocusable', () => {
    it('should return last focusable element', () => {
      container.innerHTML = `
        <button id="first">First</button>
        <button id="second">Second</button>
      `;
      
      const last = detector.getLastFocusable(container);
      expect(last?.id).toBe('second');
    });
  });
});
