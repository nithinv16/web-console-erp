/**
 * Tests for AriaValidator
 */

import { AriaValidator } from '../aria-validator';
import { installLayoutMock } from '@/lib/__tests__/helpers/layout-mock';

// jsdom has no layout (offsetWidth/offsetHeight are always 0), which the
// visibility checks under test rely on.
let restoreLayout: () => void;
beforeAll(() => {
  restoreLayout = installLayoutMock();
});
afterAll(() => restoreLayout());

describe('AriaValidator', () => {
  let validator: AriaValidator;
  let container: HTMLElement;

  beforeEach(() => {
    validator = new AriaValidator();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  describe('validateElement', () => {
    it('should return valid result for accessible element', () => {
      container.innerHTML = '<button aria-label="Click me">Click</button>';
      const result = validator.validateElement(container);
      
      expect(result.isValid).toBe(true);
      expect(result.violations).toHaveLength(0);
    });

    it('should detect focusable elements in aria-hidden containers', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <button>Hidden Button</button>
        </div>
      `;
      
      const result = validator.validateElement(container);
      
      expect(result.isValid).toBe(false);
      expect(result.violations.length).toBeGreaterThan(0);
      expect(result.violations[0].rule).toBe('aria-hidden-focus');
    });

    it('should detect missing labels on interactive elements', () => {
      container.innerHTML = '<button></button>';
      const result = validator.validateElement(container);
      
      expect(result.isValid).toBe(false);
      const missingLabelViolation = result.violations.find(v => v.rule === 'missing-label');
      expect(missingLabelViolation).toBeDefined();
    });
  });

  describe('findFocusableInHidden', () => {
    it('should find buttons in aria-hidden containers', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <button>Button 1</button>
          <a href="#">Link 1</a>
        </div>
      `;
      
      const focusable = validator.findFocusableInHidden(container);
      expect(focusable.length).toBeGreaterThan(0);
    });

    it('should not find disabled elements', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <button disabled>Disabled Button</button>
        </div>
      `;
      
      const focusable = validator.findFocusableInHidden(container);
      expect(focusable).toHaveLength(0);
    });

    it('should handle nested aria-hidden containers', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <div>
            <button>Nested Button</button>
          </div>
        </div>
      `;
      
      const focusable = validator.findFocusableInHidden(container);
      expect(focusable.length).toBeGreaterThan(0);
    });
  });

  describe('fixAriaHidden', () => {
    it('should add tabindex="-1" to focusable elements', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <button id="test-btn">Button</button>
        </div>
      `;
      
      validator.fixAriaHidden(container);
      
      const button = document.getElementById('test-btn');
      expect(button?.getAttribute('tabindex')).toBe('-1');
    });

    it('should add inert attribute', () => {
      container.innerHTML = `
        <div aria-hidden="true">
          <input type="text" id="test-input" />
        </div>
      `;
      
      validator.fixAriaHidden(container);
      
      const input = document.getElementById('test-input');
      expect(input?.hasAttribute('inert')).toBe(true);
    });
  });
});
