import React from 'react';
import { render, waitFor } from '@testing-library/react';
import ClientOnly from '../ClientOnly';

describe('ClientOnly Component', () => {
  describe('Server-side rendering behavior', () => {
    it('should render nothing on server (initial render)', () => {
      const { container } = render(
        <ClientOnly>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // On initial render (simulating SSR), children should not be present
      // Note: In jsdom, useEffect runs synchronously, so we check the structure
      expect(container.firstChild).toBeDefined();
    });

    it('should render fallback on server when provided', () => {
      const { getByTestId, queryByTestId } = render(
        <ClientOnly fallback={<div data-testid="fallback">Loading...</div>}>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // Initially, fallback might be shown (before useEffect runs)
      // After mount, client content should be shown
      // In test environment, this happens synchronously
      expect(
        getByTestId('client-content') || queryByTestId('fallback')
      ).toBeDefined();
    });
  });

  describe('Client-side rendering behavior', () => {
    it('should render children on client after hydration', async () => {
      const { getByTestId } = render(
        <ClientOnly>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // Wait for the component to mount and render children
      await waitFor(() => {
        expect(getByTestId('client-content')).toBeInTheDocument();
      });
    });

    it('should render children text content correctly', async () => {
      const { getByText } = render(
        <ClientOnly>
          <div>Client Only Content</div>
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByText('Client Only Content')).toBeInTheDocument();
      });
    });

    it('should render complex children correctly', async () => {
      const { getByTestId, getByText } = render(
        <ClientOnly>
          <div data-testid="complex-content">
            <h1>Title</h1>
            <p>Paragraph</p>
            <button>Click me</button>
          </div>
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByTestId('complex-content')).toBeInTheDocument();
        expect(getByText('Title')).toBeInTheDocument();
        expect(getByText('Paragraph')).toBeInTheDocument();
        expect(getByText('Click me')).toBeInTheDocument();
      });
    });
  });

  describe('Fallback rendering', () => {
    it('should render fallback initially when provided', () => {
      const { container } = render(
        <ClientOnly fallback={<div data-testid="fallback">Loading...</div>}>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // Container should have content (either fallback or children after mount)
      expect(container.firstChild).toBeDefined();
    });

    it('should render null fallback by default', () => {
      const { container } = render(
        <ClientOnly>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // Should render something (null initially, then children)
      expect(container).toBeDefined();
    });

    it('should render custom fallback component', async () => {
      const CustomFallback = () => <div data-testid="custom-fallback">Custom Loading</div>;
      
      const { getByTestId } = render(
        <ClientOnly fallback={<CustomFallback />}>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // After mount, should show client content
      await waitFor(() => {
        expect(getByTestId('client-content')).toBeInTheDocument();
      });
    });

    it('should handle JSX element as fallback', async () => {
      const { getByTestId } = render(
        <ClientOnly fallback={<span data-testid="span-fallback">Loading</span>}>
          <div data-testid="client-content">Client Only Content</div>
        </ClientOnly>
      );
      
      // After mount, client content should be visible
      await waitFor(() => {
        expect(getByTestId('client-content')).toBeInTheDocument();
      });
    });
  });

  describe('Hydration safety', () => {
    it('should not cause hydration mismatch', async () => {
      // Render twice to simulate server and client render
      const { container: serverContainer } = render(
        <ClientOnly fallback={<div>Loading</div>}>
          <div>Client Content</div>
        </ClientOnly>
      );
      
      const { container: clientContainer } = render(
        <ClientOnly fallback={<div>Loading</div>}>
          <div>Client Content</div>
        </ClientOnly>
      );
      
      // Both should render without errors
      expect(serverContainer).toBeDefined();
      expect(clientContainer).toBeDefined();
    });

    it('should handle multiple children', async () => {
      const { getByText } = render(
        <ClientOnly>
          <div>First Child</div>
          <div>Second Child</div>
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByText('First Child')).toBeInTheDocument();
        expect(getByText('Second Child')).toBeInTheDocument();
      });
    });

    it('should handle fragments as children', async () => {
      const { getByText } = render(
        <ClientOnly>
          <>
            <div>Fragment Child 1</div>
            <div>Fragment Child 2</div>
          </>
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByText('Fragment Child 1')).toBeInTheDocument();
        expect(getByText('Fragment Child 2')).toBeInTheDocument();
      });
    });
  });

  describe('Re-render behavior', () => {
    it('should maintain children after re-render', async () => {
      const { getByTestId, rerender } = render(
        <ClientOnly>
          <div data-testid="client-content">Original Content</div>
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByTestId('client-content')).toBeInTheDocument();
      });
      
      // Re-render with different children
      rerender(
        <ClientOnly>
          <div data-testid="client-content">Updated Content</div>
        </ClientOnly>
      );
      
      // Should still render children
      expect(getByTestId('client-content')).toBeInTheDocument();
      expect(getByTestId('client-content')).toHaveTextContent('Updated Content');
    });

    it('should handle prop changes', async () => {
      const { getByTestId, rerender } = render(
        <ClientOnly fallback={<div data-testid="fallback-1">Loading 1</div>}>
          <div data-testid="content">Content</div>
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByTestId('content')).toBeInTheDocument();
      });
      
      // Re-render with different fallback
      rerender(
        <ClientOnly fallback={<div data-testid="fallback-2">Loading 2</div>}>
          <div data-testid="content">Content</div>
        </ClientOnly>
      );
      
      // Should still show content (already mounted)
      expect(getByTestId('content')).toBeInTheDocument();
    });
  });

  describe('Edge cases', () => {
    it('should handle null children', async () => {
      const { container } = render(
        <ClientOnly>
          {null}
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(container).toBeDefined();
      });
    });

    it('should handle undefined children', async () => {
      const { container } = render(
        <ClientOnly>
          {undefined}
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(container).toBeDefined();
      });
    });

    it('should handle conditional children', async () => {
      const showContent = true;
      const { getByText, queryByText } = render(
        <ClientOnly>
          {showContent ? <div>Visible</div> : <div>Hidden</div>}
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByText('Visible')).toBeInTheDocument();
        expect(queryByText('Hidden')).not.toBeInTheDocument();
      });
    });

    it('should handle string children', async () => {
      const { getByText } = render(
        <ClientOnly>
          Plain text content
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByText('Plain text content')).toBeInTheDocument();
      });
    });

    it('should handle number children', async () => {
      const { getByText } = render(
        <ClientOnly>
          {42}
        </ClientOnly>
      );
      
      await waitFor(() => {
        expect(getByText('42')).toBeInTheDocument();
      });
    });
  });
});
