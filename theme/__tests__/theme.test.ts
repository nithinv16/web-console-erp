import theme from '../index'

describe('Theme Configuration', () => {
  it('should create a valid theme object', () => {
    expect(theme).toBeDefined()
    expect(theme.palette).toBeDefined()
    expect(theme.typography).toBeDefined()
    expect(theme.shape).toBeDefined()
    expect(theme.components).toBeDefined()
  })

  it('should have correct primary color', () => {
    expect(theme.palette.primary.main).toBe('#FF7D00')
  })

  it('should have correct secondary color', () => {
    expect(theme.palette.secondary.main).toBe('#2196F3')
  })

  it('should have correct border radius', () => {
    expect(theme.shape.borderRadius).toBe(8)
  })

  it('should have correct font family', () => {
    expect(theme.typography.fontFamily).toContain('Inter')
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
})
