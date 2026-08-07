/**
 * Integration tests for component accessibility
 */

import React from 'react';
import { render } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations);

describe('Component Accessibility Integration', () => {
  describe('Button Components', () => {
    it('should have no accessibility violations for basic button', async () => {
      const { container } = render(<button>Click me</button>);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations for button with aria-label', async () => {
      const { container } = render(<button aria-label="Close dialog">×</button>);
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Form Components', () => {
    it('should have no violations for labeled input', async () => {
      const { container } = render(
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" />
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations for input with aria-label', async () => {
      const { container } = render(
        <input type="text" aria-label="Search" placeholder="Search..." />
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Dialog Components', () => {
    it('should have no violations for accessible dialog', async () => {
      const { container } = render(
        <div role="dialog" aria-labelledby="dialog-title" aria-modal="true">
          <h2 id="dialog-title">Dialog Title</h2>
          <p>Dialog content</p>
          <button>Close</button>
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should detect violations when focusable elements in aria-hidden', async () => {
      const { container } = render(
        <div>
          <div aria-hidden="true">
            <button>Hidden but focusable</button>
          </div>
        </div>
      );
      const results = await axe(container);
      // This should have violations
      expect(results.violations.length).toBeGreaterThan(0);
    });
  });

  describe('Navigation Components', () => {
    it('should have no violations for nav with links', async () => {
      const { container } = render(
        <nav aria-label="Main navigation">
          <ul>
            <li><a href="/">Home</a></li>
            <li><a href="/about">About</a></li>
          </ul>
        </nav>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Image Components', () => {
    it('should have no violations for image with alt text', async () => {
      const { container } = render(
        <img src="/test.jpg" alt="Test image description" />
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no violations for decorative image', async () => {
      const { container } = render(
        <img src="/decorative.jpg" alt="" role="presentation" />
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Heading Structure', () => {
    it('should have no violations for proper heading hierarchy', async () => {
      const { container } = render(
        <div>
          <h1>Main Title</h1>
          <h2>Section Title</h2>
          <h3>Subsection Title</h3>
        </div>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('List Components', () => {
    it('should have no violations for unordered list', async () => {
      const { container } = render(
        <ul>
          <li>Item 1</li>
          <li>Item 2</li>
          <li>Item 3</li>
        </ul>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });

  describe('Table Components', () => {
    it('should have no violations for accessible table', async () => {
      const { container } = render(
        <table>
          <caption>User Data</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>John Doe</td>
              <td>john@example.com</td>
            </tr>
          </tbody>
        </table>
      );
      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });
  });
});
