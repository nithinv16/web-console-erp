/**
 * Generate PWA Icons using Canvas
 * 
 * This script generates PNG PWA icons for the manifest.json
 * Install dependencies: npm install canvas
 * Run with: node scripts/generate-pwa-icons-canvas.js
 */

const fs = require('fs');
const path = require('path');

// Check if canvas is available
let Canvas;
try {
  Canvas = require('canvas');
} catch (error) {
  console.error('❌ Canvas module not found. Install it with: npm install canvas');
  console.log('📝 Falling back to SVG generation...\n');
  
  // Fallback to SVG generation
  const sizes = [72, 96, 128, 144, 152, 192, 384, 512];
  const iconsDir = path.join(__dirname, '..', 'public', 'icons');
  
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }
  
  function generateSVGIcon(size) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="#1976d2" rx="${size * 0.1}"/>
  <text x="50%" y="50%" font-family="Arial, sans-serif" font-size="${size * 0.6}" font-weight="bold" fill="white" text-anchor="middle" dominant-baseline="central">D</text>
</svg>`;
  }
  
  sizes.forEach(size => {
    const filename = `icon-${size}x${size}.svg`;
    const filepath = path.join(iconsDir, filename);
    fs.writeFileSync(filepath, generateSVGIcon(size));
    console.log(`✅ Generated ${filename}`);
  });
  
  console.log('\n✨ SVG icons generated! For PNG icons, install canvas: npm install canvas');
  process.exit(0);
}

// Icon sizes needed for PWA
const sizes = [72, 96, 128, 144, 152, 192, 384, 512];

// Create icons directory if it doesn't exist
const iconsDir = path.join(__dirname, '..', 'public', 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Generate PNG icon
function generatePNGIcon(size) {
  const canvas = Canvas.createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  
  // Background with rounded corners
  ctx.fillStyle = '#1976d2';
  const radius = size * 0.1;
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();
  
  // Text
  ctx.fillStyle = 'white';
  ctx.font = `bold ${size * 0.6}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D', size / 2, size / 2);
  
  return canvas.toBuffer('image/png');
}

// Generate icons
console.log('🎨 Generating PWA icons...\n');

sizes.forEach(size => {
  const filename = `icon-${size}x${size}.png`;
  const filepath = path.join(iconsDir, filename);
  
  const buffer = generatePNGIcon(size);
  fs.writeFileSync(filepath, buffer);
  
  console.log(`✅ Generated ${filename}`);
});

console.log('\n✨ Done! PNG icons generated in public/icons/');
console.log('📝 For production, consider using a proper logo design.');
