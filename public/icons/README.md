# PWA Icons

This directory contains the Progressive Web App (PWA) icons for the DukaaOn ERP System.

## Current Implementation

The app currently uses SVG icons which are scalable and work across all devices:

- `icon.svg` - Standard icon with rounded corners
- `icon-maskable.svg` - Maskable icon with safe zone for adaptive icons

## Why SVG Icons?

SVG icons provide several advantages:
- **Scalable**: Works at any size without quality loss
- **Small file size**: Much smaller than multiple PNG files
- **Easy to update**: Simple text-based format
- **Browser support**: Excellent support in modern browsers

## Upgrading to PNG Icons (Optional)

For production, you may want to provide PNG icons for better compatibility:

### Option 1: Using Canvas (Node.js)
```bash
npm install canvas
node scripts/generate-pwa-icons-canvas.js
```

### Option 2: Using Online Tools
1. **PWA Asset Generator**: https://github.com/elegantapp/pwa-asset-generator
   ```bash
   npx pwa-asset-generator source-icon.png public/icons
   ```

2. **RealFaviconGenerator**: https://realfavicongenerator.net/

### Option 3: Manual Conversion
Use ImageMagick or similar tools:
```bash
# Convert SVG to PNG at different sizes
convert icon.svg -resize 192x192 icon-192x192.png
convert icon.svg -resize 512x512 icon-512x512.png
```

## Icon Sizes (if using PNG)

Standard PWA icon sizes:
- 72x72, 96x96, 128x128, 144x144, 152x152, 192x192, 384x384, 512x512

## Maskable Icons

Maskable icons need a safe zone where important content stays within 80% of the canvas center. The current `icon-maskable.svg` follows this guideline.

## Customization

To customize the icon:
1. Edit `icon.svg` and `icon-maskable.svg` with your logo
2. Keep the "D" letter or replace with your brand
3. Adjust colors (current: #1976d2 - Material Blue)
4. Ensure maskable icon has proper safe zone
