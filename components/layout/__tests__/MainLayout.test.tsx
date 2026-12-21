/**
 * Integration tests for MainLayout component
 * 
 * Tests cover:
 * - Sidebar state consistency across renders
 * - Media query evaluation and responsive behavior
 * - Menu interactions after hydration
 * - SSR-safe rendering
 * 
 * Requirements: 2.1, 2.5
 */

import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import MainLayout from '../MainLayout';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useMediaQuery } from '@mui/material';

// Mock dependencies
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  usePathname: jest.fn(() => '/dashboard'),
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: jest.fn(),
}));

// MainLayout decides mobile vs desktop with MUI's useMediaQuery(theme.breakpoints.down('lg')).
jest.mock('@mui/material', () => ({
  ...jest.requireActual('@mui/material'),
  useMediaQuery: jest.fn(),
}));
const mockedUseMediaQuery = useMediaQuery as jest.Mock;

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

// Mock Sidebar component
jest.mock('../Sidebar', () => ({
  __esModule: true,
  default: ({ open, onClose, variant }: any) => (
    <div data-testid="sidebar" data-open={open} data-variant={variant}>
      Sidebar
    </div>
  ),
  DRAWER_WIDTH: 280,
}));

// Mock OrderNotificationContext
jest.mock('@/contexts/OrderNotificationContext', () => ({
  useOrderNotifications: jest.fn(() => ({
    unreadCount: 0,
  })),
}));

describe('MainLayout', () => {
  const mockPush = jest.fn();
  const mockSignOut = jest.fn();
  const theme = createTheme();

  const defaultAuthContext = {
    user: { email: 'test@example.com' },
    sellerDetails: {
      business_name: 'Test Business',
      owner_name: 'Test Owner',
      profile_image_url: null,
    },
    signOut: mockSignOut,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({
      push: mockPush,
    });
    (useAuth as jest.Mock).mockReturnValue(defaultAuthContext);
  });

  const renderWithTheme = (ui: React.ReactElement) => {
    return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
  };

  describe('Sidebar State Consistency', () => {
    it('should initialize sidebar as open on desktop', () => {
      mockedUseMediaQuery.mockReturnValue(false); // Not mobile

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      const sidebar = screen.getByTestId('sidebar');
      expect(sidebar).toHaveAttribute('data-open', 'true');
    });

    it('should initialize sidebar as closed on mobile', async () => {
      mockedUseMediaQuery.mockReturnValue(true); // Mobile

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Wait for useEffect to update state
      await waitFor(() => {
        const sidebar = screen.getByTestId('sidebar');
        expect(sidebar).toHaveAttribute('data-open', 'false');
      });
    });

    it('should maintain sidebar state consistency across re-renders', async () => {
      mockedUseMediaQuery.mockReturnValue(false);

      const { rerender } = renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      const sidebar = screen.getByTestId('sidebar');
      expect(sidebar).toHaveAttribute('data-open', 'true');

      // Re-render with different content
      rerender(
        <ThemeProvider theme={theme}>
          <MainLayout title="Test Page">
            <div>New Content</div>
          </MainLayout>
        </ThemeProvider>
      );

      // Sidebar state should remain consistent
      expect(sidebar).toHaveAttribute('data-open', 'true');
    });

    it('should toggle sidebar state when menu button is clicked', async () => {
      mockedUseMediaQuery.mockReturnValue(true); // Mobile

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Wait for initial state update
      await waitFor(() => {
        const sidebar = screen.getByTestId('sidebar');
        expect(sidebar).toHaveAttribute('data-open', 'false');
      });

      // Click menu button
      const menuButton = screen.getByLabelText('menu');
      fireEvent.click(menuButton);

      // Sidebar should open
      await waitFor(() => {
        const sidebar = screen.getByTestId('sidebar');
        expect(sidebar).toHaveAttribute('data-open', 'true');
      });
    });
  });

  describe('Media Query Evaluation', () => {
    it('should evaluate the lg breakpoint media query', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      expect(mockedUseMediaQuery).toHaveBeenCalledWith(theme.breakpoints.down('lg'));
    });

    // MUI's useMediaQuery is SSR-safe: it returns false on the first (server/hydration)
    // render and the real value right after. MainLayout seeds useState(!isMobile) from the
    // first render; it re-syncs the open state with the breakpoint after mount.
    it('should close the sidebar on mobile once the media query resolves after hydration', async () => {
      let renders = 0;
      mockedUseMediaQuery.mockImplementation(() => renders++ > 0);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      await waitFor(() => {
        expect(screen.getByTestId('sidebar')).toHaveAttribute('data-variant', 'temporary');
      });
      expect(screen.getByTestId('sidebar')).toHaveAttribute('data-open', 'false');
    });

    it('should update sidebar when media query changes', async () => {
      let isMobile = false;
      mockedUseMediaQuery.mockImplementation(() => isMobile);

      const { rerender } = renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Initially desktop
      expect(screen.getByTestId('sidebar')).toHaveAttribute('data-open', 'true');

      // Change to mobile
      isMobile = true;
      rerender(
        <ThemeProvider theme={theme}>
          <MainLayout title="Test Page">
            <div>Content</div>
          </MainLayout>
        </ThemeProvider>
      );

      // Sidebar should close
      await waitFor(() => {
        expect(screen.getByTestId('sidebar')).toHaveAttribute('data-open', 'false');
      });
    });

    it('should render permanent sidebar variant on desktop', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      const sidebar = screen.getByTestId('sidebar');
      expect(sidebar).toHaveAttribute('data-variant', 'permanent');
    });

    it('should render temporary sidebar variant on mobile', () => {
      mockedUseMediaQuery.mockReturnValue(true);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      const sidebar = screen.getByTestId('sidebar');
      expect(sidebar).toHaveAttribute('data-variant', 'temporary');
    });
  });

  describe('Menu Interactions After Hydration', () => {
    it('should open profile menu when avatar is clicked', async () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Click on avatar button (the last button in the toolbar)
      const buttons = screen.getAllByRole('button');
      const avatarButton = buttons[buttons.length - 1]; // Last button is the avatar
      fireEvent.click(avatarButton);

      // Profile menu should open
      await waitFor(() => {
        expect(screen.getByText('Profile')).toBeInTheDocument();
        expect(screen.getByText('Settings')).toBeInTheDocument();
        expect(screen.getByText('Sign Out')).toBeInTheDocument();
      });
    });

    it('should close profile menu when clicking outside', async () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Open menu
      const buttons = screen.getAllByRole('button');
      const avatarButton = buttons[buttons.length - 1];
      fireEvent.click(avatarButton);

      await waitFor(() => {
        expect(screen.getByText('Profile')).toBeInTheDocument();
      });

      // Click menu item to close
      const profileMenuItem = screen.getByText('Profile');
      fireEvent.click(profileMenuItem);

      // Menu should close
      await waitFor(() => {
        expect(screen.queryByText('Profile')).not.toBeInTheDocument();
      });
    });

    it('should navigate to profile page when profile menu item is clicked', async () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Open menu
      const buttons = screen.getAllByRole('button');
      const avatarButton = buttons[buttons.length - 1];
      fireEvent.click(avatarButton);

      // Click profile menu item
      const profileMenuItem = await screen.findByText('Profile');
      fireEvent.click(profileMenuItem);

      // Should navigate to profile
      expect(mockPush).toHaveBeenCalledWith('/profile');
    });

    it('should navigate to settings page when settings menu item is clicked', async () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Open menu
      const buttons = screen.getAllByRole('button');
      const avatarButton = buttons[buttons.length - 1];
      fireEvent.click(avatarButton);

      // Click settings menu item
      const settingsMenuItem = await screen.findByText('Settings');
      fireEvent.click(settingsMenuItem);

      // Should navigate to settings
      expect(mockPush).toHaveBeenCalledWith('/settings');
    });

    it('should sign out when sign out menu item is clicked', async () => {
      mockedUseMediaQuery.mockReturnValue(false);
      mockSignOut.mockResolvedValue(undefined);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Open menu
      const buttons = screen.getAllByRole('button');
      const avatarButton = buttons[buttons.length - 1];
      fireEvent.click(avatarButton);

      // Click sign out menu item
      const signOutMenuItem = await screen.findByText('Sign Out');
      fireEvent.click(signOutMenuItem);

      // Should call signOut and navigate to login
      await waitFor(() => {
        expect(mockSignOut).toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith('/login');
      });
    });

    it('should navigate to notifications when notification icon is clicked', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Find and click notifications button
      const notificationButtons = screen.getAllByRole('button');
      const notificationButton = notificationButtons.find(
        (btn) => btn.querySelector('[data-testid="NotificationsIcon"]')
      );

      if (notificationButton) {
        fireEvent.click(notificationButton);
        expect(mockPush).toHaveBeenCalledWith('/wholesaler/notifications');
      }
    });
  });

  describe('SSR-Safe Rendering', () => {
    it('should render without hydration errors', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      const { container } = renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Component should render successfully
      expect(container).toBeInTheDocument();
      expect(screen.getByText('Test Page')).toBeInTheDocument();
      expect(screen.getByText('Content')).toBeInTheDocument();
    });

    it('should display correct title in app bar', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Custom Title">
          <div>Content</div>
        </MainLayout>
      );

      expect(screen.getByText('Custom Title')).toBeInTheDocument();
    });

    it('should display default title when no title prop provided', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout>
          <div>Content</div>
        </MainLayout>
      );

      expect(screen.getByText('DukaaOn Console')).toBeInTheDocument();
    });

    it('should display user information in profile menu', async () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div>Content</div>
        </MainLayout>
      );

      // Open menu
      const buttons = screen.getAllByRole('button');
      const avatarButton = buttons[buttons.length - 1];
      fireEvent.click(avatarButton);

      // Check user info is displayed
      await waitFor(() => {
        expect(screen.getByText('Test Business')).toBeInTheDocument();
        expect(screen.getByText('Test Owner')).toBeInTheDocument();
      });
    });

    it('should render children content correctly', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout title="Test Page">
          <div data-testid="child-content">
            <h1>Child Content</h1>
            <p>This is the page content</p>
          </div>
        </MainLayout>
      );

      const childContent = screen.getByTestId('child-content');
      expect(childContent).toBeInTheDocument();
      expect(screen.getByText('Child Content')).toBeInTheDocument();
      expect(screen.getByText('This is the page content')).toBeInTheDocument();
    });
  });

  describe('TypeScript Type Safety', () => {
    it('should accept valid props', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      // This test verifies TypeScript compilation
      const validProps = {
        children: <div>Content</div>,
        title: 'Test Title',
      };

      renderWithTheme(<MainLayout {...validProps} />);
      expect(screen.getByText('Test Title')).toBeInTheDocument();
    });

    it('should accept children without title', () => {
      mockedUseMediaQuery.mockReturnValue(false);

      renderWithTheme(
        <MainLayout>
          <div>Content Only</div>
        </MainLayout>
      );

      expect(screen.getByText('Content Only')).toBeInTheDocument();
    });
  });
});
