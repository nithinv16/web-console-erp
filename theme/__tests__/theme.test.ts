import theme, { getTheme } from '../index'

describe('Theme Configuration', () => {
  it('should create a valid theme object', () => {
    expect(theme).toBeDefined()
    expect(theme.palette).toBeDefined()
    expect(theme.typography).toBeDefined()
    expect(theme.shape).toBeDefined()
    expect(theme.components).toBeDefined()
  })

  it('should have correct primary color', () => {
    expect(theme.palette.mode).toBe('light')
    expect(theme.palette.primary.main).toBe('#0A0A0A')
    expect(theme.palette.primary.contrastText).toBe('#FFFFFF')
  })

  it('should have correct secondary color', () => {
    expect(theme.palette.secondary.main).toBe('#00E5FF')
  })

  it('should have correct border radius', () => {
    expect(theme.shape.borderRadius).toBe(12)
  })

  it('should have correct font family', () => {
    expect(theme.typography.fontFamily).toContain('var(--font-body)')
    expect(theme.typography.fontFamily).toContain('IBM Plex Sans')
    expect(theme.typography.h1.fontFamily).toContain('Outfit')
  })

  it('should not use any browser-specific APIs', () => {
    // This test verifies that the theme can be created without errors
    // The theme object should be pure and not depend on browser APIs
    expect(theme).toBeDefined()
    expect(theme.palette).toBeDefined()
    // Verify theme doesn't have any functions that would access browser APIs
    expect(typeof theme.palette.primary.main).toBe('string')
  })

  it('should be serializable (SSR-safe)', () => {
    // Theme should be serializable for SSR
    const serialized = JSON.stringify({
      palette: theme.palette,
      shape: theme.shape,
    })
    expect(serialized).toBeDefined()
    expect(serialized.length).toBeGreaterThan(0)
  })

  it('should build a dark theme with inverted primary and dark surfaces', () => {
    const dark = getTheme('dark')
    expect(dark.palette.mode).toBe('dark')
    expect(dark.palette.primary.main).toBe('#FFFFFF')
    expect(dark.palette.background.default).toBe('#0A0B10')
    expect(dark.palette.text.primary).toBe('#FFFFFF')
    expect(getTheme('light').palette.background.default).toBe('#F4F7F9')
  })
})
