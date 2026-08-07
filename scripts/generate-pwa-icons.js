/**
 * Generate PWA Icons
 * 
 * This script generates placeholder PWA icons for the manifest.json
 * Run with: node scripts/generate-pwa-icons.js
 */

const fs = require('fs');
const path = require('path');

// Icon sizes needed for PWA
const sizes = [72, 96, 128, 144, 152, 192, 384, 512];

// Create icons directory if it doesn't exist
const iconsDir = path.join(__dirname, '..', 'public', 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Generate SVG-based icons (can be converted to PNG if needed)
function generateSVGIcon(size) {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <!-- Background -->
  <rect width="${size}" height="${size}" fill="#1976d2"/>
  
  <!-- Letter D -->
  <text 
    x="50%" 
    y="50%" 
    font-family="Arial, sans-serif" 
    font-size="${size * 0.6}" 
    font-weight="bold" 
    fill="white" 
    text-anchor="middle" 
    dominant-baseline="central">D</text>
</svg>`;
  
  return svg;
}

// Generate icons
console.log('🎨 Generating PWA icons...\n');

sizes.forEach(size => {
  const filename = `icon-${size}x${size}.png`;
  const svgFilename = `icon-${size}x${size}.svg`;
  const filepath = path.join(iconsDir, svgFilename);
  
  const svg = generateSVGIcon(size);
  fs.writeFileSync(filepath, svg);
  
  console.log(`✅ Generated ${svgFilename}`);
});

// Also generate favicon
const faviconPath = path.join(__dirname, '..', 'public', 'favicon.svg');
const faviconSVG = generateSVGIcon(32);
fs.writeFileSync(faviconPath, faviconSVG);
console.log(`✅ Generated favicon.svg`);

console.log('\n📝 Note: SVG icons have been generated. For production, consider:');
console.log('   1. Converting SVG to PNG using a tool like sharp or imagemagick');
console.log('   2. Using a proper logo/icon design');
console.log('   3. Optimizing icons for different purposes (maskable vs any)');
console.log('\n✨ Done! Icons generated in public/icons/');
